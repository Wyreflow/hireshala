import env from "../config/env.config.js";
import logger from "../config/logger.config.js";
import User from "../modules/auth/models/user.model.js";
import Recruiter from "../modules/recruiter/models/recruiter.model.js";
import Job from "../modules/job/models/job.model.js";
import Internship from "../modules/internship/models/internship.model.js";
import Payment from "../modules/payment/models/payment.model.js";
import { findRecruiterCompany } from "../modules/admin/recruiter-management/repositories/recruiter-overview.repository.js";
import {
  getPostingEligibility,
  resolveVisibleCompanyForRecruiter,
} from "../modules/recruiter/helper/profileCompletion.helper.js";
import { isManagedHiringRecruiter } from "../modules/recruiter/services/managedHiringLimits.service.js";
import recruiterUpdateTemplate from "../templates/emails/recruiter-update.template.js";
import * as emailService from "./email.service.js";

/*
 * Emails sent to a recruiter as their account and posts move forward.
 * Every function here is safe to call without awaiting: a mail problem is logged
 * and never fails the action that triggered it.
 */

export const EMAIL_RESULT = Object.freeze({ SENT: "sent", SKIPPED: "skipped", FAILED: "failed" });

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const REPEAT_CLICK_WINDOW_MS = 60 * 1000;
// Bookkeeping for emails must not make a record look edited.
const QUIET = { timestamps: false };

const siteUrl = (path) =>
  `${String(env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "")}/${path}`;

const isHrRecruiter = (recruiter) =>
  isManagedHiringRecruiter(recruiter, recruiter?.personalEmail || recruiter?.companyEmail || "");

const portalUrl = (recruiter, page) =>
  siteUrl(`${isHrRecruiter(recruiter) ? "premium-hr-recruiter" : "recruiter"}/${page}`);

const notJustSent = (event) => ({
  $or: [
    { "lastEmailEvent.event": { $ne: event } },
    { "lastEmailEvent.at": { $lt: new Date(Date.now() - REPEAT_CLICK_WINDOW_MS) } },
  ],
});

const wasUpdated = async (update) => (await update).modifiedCount === 1;

/** Marks `event` on a record in one step. Only one of several simultaneous clicks succeeds. */
const claimEvent = async (Model, id, event, extraFilter = {}) => {
  if (!id) throw new Error("Cannot claim an email without a record id");
  return wasUpdated(
    Model.updateOne(
      { _id: id, ...extraFilter, ...notJustSent(event) },
      { $set: { lastEmailEvent: { event, at: new Date() } } },
      QUIET,
    ),
  );
};

/**
 * Finds the recruiter's address, claims the email, then sends it.
 * `claim` must return true for exactly one caller; `release` undoes it when sending fails.
 */
const attempt = async (event, { recruiterId, userId, to }, buildEmail, { claim, release } = {}) => {
  if (!recruiterId && !userId) return EMAIL_RESULT.SKIPPED;
  let claimed = false;
  try {
    const recruiter = await Recruiter.findOne(recruiterId ? { _id: recruiterId } : { userId })
      .select(
        "userId firstName lastName companyName personalEmail companyEmail isManagedHiringHr isAdminManaged managedHiringHrId",
      )
      .lean();
    if (!recruiter) return EMAIL_RESULT.SKIPPED;

    const email =
      to || (await User.findById(recruiter.userId).select("email").lean())?.email;
    // Deleted accounts are parked on an address ending in ".invalid".
    if (!email || email.trim().toLowerCase().endsWith(".invalid")) return EMAIL_RESULT.SKIPPED;

    const name = [recruiter.firstName, recruiter.lastName].filter(Boolean).join(" ").trim();
    const content = recruiterUpdateTemplate({ name, ...(await buildEmail(recruiter)) });

    claimed = await (claim ? claim(recruiter) : claimEvent(Recruiter, recruiter._id, event));
    if (!claimed) return EMAIL_RESULT.SKIPPED;

    await emailService.sendMail({ to: email, ...content });
    return EMAIL_RESULT.SENT;
  } catch (error) {
    logger.error("Failed to send recruiter email", {
      event,
      message: error instanceof Error ? error.message : String(error),
    });
    if (claimed && release) {
      try {
        await release();
      } catch (releaseError) {
        logger.error("Failed to release recruiter email claim", {
          event,
          message: releaseError.message,
        });
      }
    }
    return EMAIL_RESULT.FAILED;
  }
};

const deliver = async (...args) => (await attempt(...args)) === EMAIL_RESULT.SENT;

const formatIst = (date, options) =>
  new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options }).format(new Date(date));

const formatIstDate = (date) => formatIst(date, { day: "numeric", month: "long", year: "numeric" });

const formatIstDateTime = (date) =>
  `${formatIst(date, { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })} (India time)`;

const istDayNumber = (date) => Math.floor((new Date(date).getTime() + IST_OFFSET_MS) / DAY_MS);

/** Calendar days between two moments, counted in India time. */
export const istDaysBetween = (from, to) => istDayNumber(to) - istDayNumber(from);

const postModel = (label) => (label === "internship" ? Internship : Job);

const postLabel = (opportunityType) =>
  String(opportunityType).toUpperCase() === "INTERNSHIP" ? "internship" : "job";

const postTitle = (title, label) =>
  String(title || `Untitled ${label}`).replace(/\s+/g, " ").trim().slice(0, 100);

const capitalize = (value) => value.charAt(0).toUpperCase() + value.slice(1);

// Wording approved by the HireShala team. It spells the name "Hireshala"; keep it as it is.
const APPROVED_LAYOUT = {
  greeting: "Dear Recruiter,",
  signOff: ["Warm regards,", "Team Hireshala"],
};

/** The approved post emails are written for jobs; internships only swap the post name. */
const forPostType = (text, label) =>
  label === "internship"
    ? text.replaceAll("Job Post", "Internship Post").replaceAll("job post", "internship post")
    : text;

/* ------------------------- Post details shown in emails ------------------------- */

const WORK_MODE_TEXT = {
  REMOTE: "Remote",
  HYBRID: "Hybrid",
  WORK_FROM_OFFICE: "Work from office",
  ONSITE: "On-site",
};

const JOB_TYPE_TEXT = {
  FULL_TIME: "Full time",
  PART_TIME: "Part time",
  CONTRACT: "Contract",
};

const cleanText = (value) => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return /^(undefined|null|nan)$/i.test(text) ? "" : text;
};

const workModeText = ({ workModes, workMode }) => {
  const modes =
    Array.isArray(workModes) && workModes.length ? workModes : String(workMode ?? "").split(",");
  const texts = modes.map(cleanText).filter(Boolean).map((mode) => WORK_MODE_TEXT[mode] || mode);
  return [...new Set(texts)].join(", ");
};

/** "₹6,00,000 - ₹8,00,000 per year", or "" when neither amount is above zero. */
const rupeeRange = (min, max, period) => {
  const amounts = [min, max].map(Number).filter((amount) => Number.isFinite(amount) && amount > 0);
  const texts = [...new Set(amounts)].map((amount) => `₹${amount.toLocaleString("en-IN")}`);
  return texts.length ? `${texts.join(" - ")} ${period}` : "";
};

const salaryText = ({ package: pay }) =>
  (!pay?.isNotDisclosed && rupeeRange(pay?.minCTC, pay?.maxCTC, "per year")) || "Not disclosed";

const stipendText = ({ internshipType, stipend }) => {
  const isUnpaid =
    cleanText(internshipType).toLowerCase() === "unpaid" ||
    (stipend?.min === 0 && stipend?.max === 0);
  return isUnpaid ? "Unpaid" : rupeeRange(stipend?.min, stipend?.max, "per month");
};

const locationText = ({ location }) =>
  typeof location === "string"
    ? cleanText(location)
    : [location?.city, location?.state].map(cleanText).filter(Boolean).join(", ");

const openingsText = ({ numberOfOpenings }) =>
  Number(numberOfOpenings) > 0 ? String(numberOfOpenings) : "";

/**
 * Reads a saved post, including a soft-deleted one, and returns the rows that describe it.
 * Returns no rows when the post cannot be read, so the email is still sent.
 */
const loadPostRows = async (label, opportunityId) => {
  try {
    const post = await postModel(label)
      .findById(opportunityId)
      .select(
        "location workMode workModes package internshipType stipend employmentType internshipDuration experience numberOfOpenings",
      )
      .lean();
    if (!post) return [];

    const location = { label: "Location", value: locationText(post) };
    const workMode = { label: "Work mode", value: workModeText(post) };
    const openings = { label: "Openings", value: openingsText(post) };
    const rows =
      label === "internship"
        ? [
            location,
            workMode,
            { label: "Stipend", value: stipendText(post) },
            { label: "Duration", value: cleanText(post.internshipDuration) },
            openings,
          ]
        : [
            location,
            workMode,
            { label: "Salary", value: salaryText(post) },
            {
              label: "Job type",
              value: JOB_TYPE_TEXT[post.employmentType] || cleanText(post.employmentType),
            },
            openings,
            { label: "Experience", value: cleanText(post.experience) },
          ];
    return rows.filter(({ value }) => value);
  } catch (error) {
    logger.warn("Recruiter email sent without post details", { message: error.message });
    return [];
  }
};

/** The titled group of post rows, starting with the post's own title. */
const postDetails = async (label, title, opportunityId) => ({
  title: `${capitalize(label)} Information`,
  icon: "\u{1F4BC}",
  rows: [{ label: "Designation", value: title }, ...(await loadPostRows(label, opportunityId))],
});

/** After the sign-up OTP is verified. */
export const sendRecruiterWelcomeEmail = ({ userId }) =>
  deliver("welcome", { userId }, (recruiter) => ({
    ...APPROVED_LAYOUT,
    subject: "Welcome to Hireshala, complete your profile to get started",
    heading: "Your email is verified",
    paragraphs: [
      "Welcome to Hireshala!",
      "We're glad to have you onboard.",
      "To get started, please complete your recruiter profile by providing the required details. A complete profile is essential for verification and approval by the Hireshala team.",
      "Once your profile is approved, you can start connecting with potential candidates through job and internship opportunities.",
      "We're excited to have you as part of the Hireshala community!",
      "Keep choosing Hireshala!",
    ],
    buttonText: "Complete your profile",
    buttonUrl: portalUrl(recruiter, "info"),
  }));

const ACCOUNT_STATUS_COPY = {
  approved: {
    ...APPROVED_LAYOUT,
    subject: "Your Hireshala Account Has Been Approved!",
    heading: "Your account is approved",
    paragraphs: [
      "Congratulations!",
      "Your Hireshala account has been successfully reviewed and approved by our team.",
      "You can now access your recruiter dashboard and start posting job and internship opportunities to connect with potential candidates.",
      "Once your job posts go live, you will start receiving applications and can explore the profiles of candidates who have applied directly through your recruiter dashboard.",
      "We're excited to have you onboard and look forward to supporting your hiring journey.",
      "Thank you for choosing Hireshala!",
    ],
    buttonText: "Go to your dashboard",
    page: "dashboard",
  },
  rejected: {
    ...APPROVED_LAYOUT,
    signOff: ["Thank you for your understanding.", "Team Hireshala"],
    subject: "Update on Your Hireshala Account Verification",
    heading: "Your account was not approved",
    paragraphs: [
      "Thank you for registering with Hireshala.",
      "After reviewing your account details, we regret to inform you that your account could not be approved by the Hireshala team.",
      "This may be due to incomplete, incorrect, or unverifiable information provided during registration.",
      "We request you to review your profile details and make the necessary corrections before submitting it again for verification.",
      "For any assistance or clarification, please feel free to contact our support team.",
    ],
    reasonAfter: 3,
    buttonText: "Update your profile",
    page: "profile",
  },
  on_hold: {
    subject: "Your HireShala recruiter account is on hold",
    heading: "Your account is on hold",
    paragraphs: [
      "Our team has put the review of your recruiter account on hold.",
      "Please check that your recruiter and company details are complete. We will email you when the status changes.",
    ],
    buttonText: "Check your profile",
    page: "profile",
  },
};

/** When admin approves, rejects or holds the account. */
export const sendRecruiterAccountStatusEmail = async ({
  recruiterId,
  previousStatus,
  status,
  reason = "",
}) => {
  const copy = ACCOUNT_STATUS_COPY[status];
  if (!copy || previousStatus === status) return false;

  const { page, ...content } = copy;
  return deliver(`account.${status}`, { recruiterId }, (recruiter) => ({
    ...content,
    reason: status === "rejected" ? String(reason || "").trim() : "",
    buttonUrl: portalUrl(recruiter, page),
  }));
};

const ACCESS_COPY = {
  blocked: {
    subject: "Your HireShala account has been blocked",
    heading: "Your account has been blocked",
    paragraphs: [
      "You cannot sign in for now, and your live posts are hidden.",
      "If you think this is a mistake, please contact HireShala support.",
    ],
  },
  blacklisted: {
    subject: "Your HireShala account has been restricted",
    heading: "Your account has been permanently restricted",
    paragraphs: [
      "You can no longer sign in, and your live posts are hidden.",
      "If you think this is a mistake, please contact HireShala support.",
    ],
  },
  deleted: {
    subject: "Your HireShala account has been deleted",
    heading: "Your account has been deleted",
    paragraphs: [
      "Your recruiter account was deleted by HireShala, and your live posts are closed.",
      "If you think this is a mistake, please contact HireShala support.",
    ],
  },
  active: {
    subject: "Your HireShala account access is restored",
    heading: "Your account access is restored",
    paragraphs: ["You can sign in and use your recruiter portal again."],
    buttonText: "Go to your dashboard",
  },
};

/** When admin blocks, restricts, deletes or restores the account. `to` is needed for deletes. */
export const sendRecruiterAccessEmail = async ({ recruiterId, accessStatus, reason = "", to }) => {
  const copy = ACCESS_COPY[accessStatus];
  if (!copy) return false;

  return deliver(`access.${accessStatus}`, { recruiterId, to }, (recruiter) => ({
    ...copy,
    reason: accessStatus === "active" ? "" : reason,
    buttonUrl: portalUrl(recruiter, "dashboard"),
  }));
};

const LIVE_ON_SUBMIT_EVENT = "post.submitted.live";
const APPROVED_EVENT = "post.approved";

// Publishing from one of these brings a post back; it is not a new post or review decision.
const BROUGHT_BACK_FROM = new Set(["ON_HOLD", "CLOSED", "EXPIRED"]);

const POST_RECEIVED_COPY = {
  ...APPROVED_LAYOUT,
  subject: "Your Job Post Has Been Submitted Successfully!",
  paragraphs: [
    "Great news!",
    "Your job post has been successfully submitted on Hireshala and is currently under review by our team.",
    "Our team will review the submitted details, and you will be notified once your job post is approved.",
    "Once approved, your job post will go live on Hireshala, and candidates will be able to view and apply for the opportunity.",
    "Thank you for choosing Hireshala!",
    "Keep choosing Hireshala!",
  ],
  detailsAfter: 2,
};

/** Fills an approved post email for a job or an internship. */
const approvedPostContent = (copy, label) => ({
  ...copy,
  subject: forPostType(copy.subject, label),
  paragraphs: copy.paragraphs.map((text) => forPostType(text, label)),
});

/** When a post enters review, or goes live directly for HireShala's own recruiters. */
export const sendRecruiterPostSubmittedEmail = async ({
  recruiterId,
  opportunityType,
  opportunityId,
  title,
  previousStatus = null,
  status,
}) => {
  if (previousStatus === status || !["UNDER_REVIEW", "PUBLISHED"].includes(status)) return false;
  // The recruiter reopened their own post, so "your post is live" would tell them nothing new.
  if (status === "PUBLISHED" && BROUGHT_BACK_FROM.has(previousStatus)) return false;

  const label = postLabel(opportunityType);
  const safeTitle = postTitle(title, label);
  const live = status === "PUBLISHED";

  const event = live ? LIVE_ON_SUBMIT_EVENT : "post.submitted";
  return deliver(event, { recruiterId }, async (recruiter) => ({
    ...(live
      ? {
          subject: `Your ${label} post is live: ${safeTitle}`,
          heading: `Your ${label} post is live`,
          paragraphs: [`Your ${label} post "${safeTitle}" is now live on HireShala.`],
        }
      : {
          ...approvedPostContent(POST_RECEIVED_COPY, label),
          heading: `Your ${label} post is under review`,
          details: [await postDetails(label, safeTitle, opportunityId)],
          buttonAfterDetails: true,
        }),
    buttonText: "View your posts",
    buttonUrl: portalUrl(recruiter, `${label}s`),
  }), {
    claim: () => claimEvent(postModel(label), opportunityId, event),
  });
};

const POST_DECISION_COPY = {
  approved: {
    ...APPROVED_LAYOUT,
    headingEnd: "is live",
    subject: "Your Job Post Is Approved and Live on Hireshala!",
    paragraphs: [
      "Great news!",
      "Your job post has been successfully reviewed, approved, and is now live on Hireshala!",
      "Your opportunity is now visible to candidates, and you can start receiving applications through your recruiter dashboard.",
      "You can explore candidate profiles, review applications, and manage your hiring process directly from your dashboard.",
      "Wishing you a successful hiring experience with Hireshala!",
      "Thank you for choosing Hireshala!",
    ],
    detailsAfter: 2,
    reasonLabel: "Note from our team",
  },
  recheck: {
    ...APPROVED_LAYOUT,
    headingEnd: "needs changes",
    subject: "Action Required: Please Review and Resubmit Your Job Post",
    paragraphs: [
      "Thank you for posting an opportunity on Hireshala.",
      "After reviewing your job post, our team found that some details need improvement or clarification before it can be approved.",
      "We request you to revisit your job post, make the necessary changes, and resubmit it for review.",
      "Once resubmitted, our team will review it again and notify you about the approval status.",
      "Thank you for your cooperation.",
      "Keep choosing Hireshala!",
    ],
    reasonAfter: 3,
    detailsAfter: 3,
    reasonLabel: "What to change",
  },
  rejected: {
    ...APPROVED_LAYOUT,
    headingEnd: "was not approved",
    subject: "Update: Your Job Post Has Been Rejected",
    paragraphs: [
      "Thank you for submitting your job post on Hireshala.",
      "After reviewing the submitted details, we regret to inform you that your job post has not been approved by the Hireshala team.",
      "Please note that this job post has been rejected and cannot be resubmitted.",
      "If you wish to publish the opportunity, you may create and submit a new job post with the updated details for review.",
      "Thank you for your understanding.",
      "Keep choosing Hireshala!",
    ],
    reasonAfter: 2,
    detailsAfter: 2,
    reasonLabel: "Reason",
  },
  deleted: {
    ...APPROVED_LAYOUT,
    headingEnd: "was deleted",
    subject: "Update: Your Job Post Has Been Deleted",
    paragraphs: [
      "This is to inform you that your job post on Hireshala has been deleted by the admin team.",
      "The job post is no longer available on the platform, and candidates will not be able to view or apply for this opportunity.",
      "If you have any questions or need further clarification, please feel free to contact our support team.",
      "Thank you for your understanding.",
      "Keep choosing Hireshala!",
    ],
    reasonAfter: 1,
    detailsAfter: 1,
    reasonLabel: "Reason",
  },
};

const DECISION_STATUS = {
  approved: "PUBLISHED",
  recheck: "RECHECK",
  rejected: "REJECTED",
  deleted: "DELETED",
};

/** When admin approves, sends back, rejects or deletes a post. */
export const sendRecruiterPostDecisionEmail = async ({
  recruiterId,
  opportunityType,
  opportunityId,
  title,
  previousStatus = null,
  decision,
  reason = "",
}) => {
  const copy = POST_DECISION_COPY[decision];
  if (!copy || !recruiterId || previousStatus === DECISION_STATUS[decision]) return false;

  const label = postLabel(opportunityType);
  const safeTitle = postTitle(title, label);

  const event = `post.${decision}`;
  const alreadyAnnounced =
    decision === "approved" && BROUGHT_BACK_FROM.has(previousStatus)
      ? { "lastEmailEvent.event": { $nin: [APPROVED_EVENT, LIVE_ON_SUBMIT_EVENT] } }
      : {};

  const { headingEnd, ...content } = copy;
  return deliver(event, { recruiterId }, async (recruiter) => ({
    ...approvedPostContent(content, label),
    heading: `${capitalize(label)} post ${headingEnd}`,
    details: [await postDetails(label, safeTitle, opportunityId)],
    buttonAfterDetails: true,
    reason: String(reason || "").trim(),
    buttonText: "View your posts",
    buttonUrl: portalUrl(recruiter, `${label}s`),
  }), {
    claim: () => claimEvent(postModel(label), opportunityId, event, alreadyAnnounced),
  });
};

/**
 * When both the recruiter and the company details are complete and the account waits for review.
 * Call it after any save of either part; it re-reads both and sends once per review.
 */
export const sendRecruiterUnderReviewEmail = async ({ recruiterId }) => {
  const event = "account.under_review";
  try {
    const recruiter = await Recruiter.findById(recruiterId).lean();
    if (!recruiter || recruiter.accountStatus !== "under_review" || isHrRecruiter(recruiter)) {
      return false;
    }

    const company = await findRecruiterCompany(recruiter);
    const { recruiterCompletion, companyCompletion } = getPostingEligibility(
      recruiter,
      resolveVisibleCompanyForRecruiter(recruiter, company),
    );
    if (!recruiterCompletion.completed || !companyCompletion.completed) return false;
  } catch (error) {
    logger.error("Failed to send recruiter email", { event, message: error.message });
    return false;
  }

  return deliver(event, { recruiterId }, (recruiter) => ({
    ...APPROVED_LAYOUT,
    subject: "Profile completed successfully",
    heading: "Your profile is under review",
    paragraphs: [
      "Thank you for completing your profile on Hireshala!",
      "Your recruiter profile has been successfully submitted and is currently under review by the Hireshala team.",
      "We will notify you via email once your profile is reviewed and approved.",
      "Meanwhile, you can start creating and submitting job and internship opportunities. Please note that your job posts will become visible to candidates only after your recruiter profile is approved.",
      "Thank you for choosing Hireshala.",
      "Keep choosing Hireshala!",
    ],
    buttonText: "View your profile",
    buttonUrl: portalUrl(recruiter, "profile"),
  }), {
    claim: () =>
      wasUpdated(
        Recruiter.updateOne(
          {
            _id: recruiterId,
            accountStatus: "under_review",
            reviewEmailSentAt: null,
            ...notJustSent(event),
          },
          { $set: { reviewEmailSentAt: new Date(), lastEmailEvent: { event, at: new Date() } } },
          QUIET,
        ),
      ),
    release: () =>
      Recruiter.updateOne(
        { _id: recruiterId },
        { $set: { reviewEmailSentAt: null }, $unset: { lastEmailEvent: 1 } },
        QUIET,
      ),
  });
};

/** After a recruiter changes or resets their password. Call only for recruiter accounts. */
export const sendRecruiterPasswordChangedEmail = ({ userId, changedAt = new Date() }) =>
  deliver("password.changed", { userId }, () => ({
    subject: "Your HireShala password was changed",
    heading: "Your password was changed",
    paragraphs: [
      `The password for your HireShala recruiter account was changed on ${formatIstDateTime(changedAt)}.`,
      "If this was you, you can ignore this email.",
      'If this was not you, reset your password now: open the sign-in page and choose "Forgot password". Then contact HireShala support.',
    ],
    buttonText: "Go to the sign-in page",
    buttonUrl: siteUrl("recruiter-login"),
  }));

/** Payment records hold the amount in rupees (only the Razorpay order uses paise). */
const formatAmount = (amount, currency) => {
  const code = String(currency || "INR").toUpperCase();
  return `${code} ${Number(amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

/** After a post payment is verified. Replaces the "post received" email for paid posts. */
export const sendRecruiterPaymentReceiptEmail = async ({
  recruiterId,
  payment,
  opportunityType,
  opportunityId,
  title,
  status,
}) => {
  if (!payment?._id) return false;

  const label = postLabel(opportunityType);
  const safeTitle = postTitle(title, label);
  const live = status === "PUBLISHED";

  return deliver("payment.receipt", { recruiterId }, async (recruiter) => ({
    subject: `Payment received for your ${label} post: ${safeTitle}`,
    heading: "We received your payment",
    paragraphs: [
      `Thank you. Your payment for the ${label} post "${safeTitle}" was successful.`,
      live
        ? "Your post is now live on HireShala."
        : "Your post is now under review. We will email you when there is a decision.",
    ],
    details: [
      {
        title: "Payment Information",
        icon: "\u{1F4B3}",
        rows: [
          { label: "Amount paid", value: formatAmount(payment.amount, payment.currency) },
          { label: "Razorpay payment ID", value: payment.razorpayPaymentId || "Not available" },
          { label: "Payment date", value: formatIstDateTime(payment.paymentDate || new Date()) },
          { label: "Post status", value: live ? "Live" : "Under review" },
        ],
      },
      await postDetails(label, safeTitle, opportunityId),
    ],
    buttonAfterDetails: true,
    buttonText: "View your posts",
    buttonUrl: portalUrl(recruiter, `${label}s`),
  }), {
    claim: () =>
      wasUpdated(
        Payment.updateOne(
          { _id: payment._id, receiptEmailSentAt: null },
          { $set: { receiptEmailSentAt: new Date() } },
          QUIET,
        ),
      ),
    release: () =>
      Payment.updateOne({ _id: payment._id }, { $set: { receiptEmailSentAt: null } }, QUIET),
  });
};

/* ------------------------- Sent by the scheduled jobs ------------------------- */

/**
 * Daily summary. `posts` is [{ title, count }], counted after `since` and up to `until`.
 * `previousSentAt` is the stored date, so only one server can claim this run.
 */
export const sendRecruiterApplicationDigestEmail = ({
  recruiterId,
  posts,
  previousSentAt = null,
  since,
  until,
}) => {
  const total = posts.reduce((sum, post) => sum + post.count, 0);
  if (!total) return Promise.resolve(EMAIL_RESULT.SKIPPED);
  const noun = total === 1 ? "application" : "applications";

  return attempt("application.digest", { recruiterId }, (recruiter) => ({
    subject: `You received ${total} new ${noun} today`,
    heading: `${total} new ${noun}`,
    paragraphs: ["Here are the new applications for each of your posts."],
    details: [
      {
        rows: posts.map((post) => ({
          label: postTitle(post.title, "post"),
          value: String(post.count),
        })),
      },
    ],
    buttonText: "View applications",
    buttonUrl: portalUrl(recruiter, "applications"),
  }), {
    claim: () =>
      wasUpdated(
        Recruiter.updateOne(
          { _id: recruiterId, applicationDigestSentAt: previousSentAt },
          { $set: { applicationDigestSentAt: until } },
          QUIET,
        ),
      ),
    // On a first run the old date is empty, which would mean "last 24 hours" tomorrow and
    // lose these applications, so the start of this run's period is stored instead.
    release: () =>
      Recruiter.updateOne(
        { _id: recruiterId, applicationDigestSentAt: until },
        { $set: { applicationDigestSentAt: previousSentAt || since } },
        QUIET,
      ),
  });
};

/** Claims a post's email for its current last date, so a new last date allows a new email. */
const claimForLastDate = ({ label, post, dateField, sentField, status }) => {
  const Model = postModel(label);
  const lastDate = post[dateField];
  return {
    claim: () =>
      wasUpdated(
        Model.updateOne(
          { _id: post._id, status, [dateField]: lastDate, [sentField]: { $ne: lastDate } },
          { $set: { [sentField]: lastDate } },
          QUIET,
        ),
      ),
    release: () =>
      Model.updateOne(
        { _id: post._id, [sentField]: lastDate },
        { $set: { [sentField]: post[sentField] || null } },
        QUIET,
      ),
  };
};

/** A live paid post is 3 days or less from its last date. */
export const sendRecruiterPostExpiringEmail = ({ post, opportunityType, dateField, now = new Date() }) => {
  const label = postLabel(opportunityType);
  const safeTitle = postTitle(post.title, label);
  const days = istDaysBetween(now, post[dateField]);
  const when = days <= 0 ? "today" : days === 1 ? "in 1 day" : `in ${days} days`;

  return attempt("post.expiring", { recruiterId: post.recruiterId }, (recruiter) => ({
    subject: `Your ${label} post closes ${when}: ${safeTitle}`,
    heading: `Your ${label} post closes ${when}`,
    paragraphs: [
      `Your ${label} post "${safeTitle}" closes ${when}. The last date to apply is ${formatIstDate(post[dateField])}.`,
      "Please review your applications. Candidates cannot apply after the post closes.",
    ],
    buttonText: "Review applications",
    buttonUrl: portalUrl(recruiter, "applications"),
  }), claimForLastDate({ label, post, dateField, sentField: "expiryReminderSentFor", status: post.status }));
};

/** The system closed a paid post after its last date. */
export const sendRecruiterPostClosedEmail = ({
  post,
  opportunityType,
  dateField,
  totalApplications,
  canReopen,
}) => {
  const label = postLabel(opportunityType);
  const safeTitle = postTitle(post.title, label);

  return attempt("post.closed", { recruiterId: post.recruiterId }, (recruiter) => ({
    subject: `Your ${label} post has closed: ${safeTitle}`,
    heading: `Your ${label} post has closed`,
    paragraphs: [
      `Your ${label} post "${safeTitle}" closed because its last date to apply, ${formatIstDate(post[dateField])}, has passed.`,
      ...(canReopen
        ? ["Still hiring? You can reopen it with a new last date from your posts page."]
        : []),
    ],
    details: [{ rows: [{ label: "Total applications", value: String(totalApplications) }] }],
    buttonText: "View your posts",
    buttonUrl: portalUrl(recruiter, `${label}s`),
  }), claimForLastDate({ label, post, dateField, sentField: "closedEmailSentFor", status: post.status }));
};
