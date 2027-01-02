import Application from "../modules/application/models/application.model.js";
import Job, { JOB_STATUS } from "../modules/job/models/job.model.js";
import Internship, { INTERNSHIP_STATUS } from "../modules/internship/models/internship.model.js";
import Recruiter from "../modules/recruiter/models/recruiter.model.js";
import User from "../modules/auth/models/user.model.js";
import { getRemainingPaidDays } from "../helpers/opportunityExpiry.helper.js";
import {
  EMAIL_RESULT,
  istDaysBetween,
  sendRecruiterApplicationDigestEmail,
  sendRecruiterPostClosedEmail,
  sendRecruiterPostExpiringEmail,
} from "./recruiter-email.service.js";

/*
 * Finds who should get a scheduled recruiter email and sends in small groups.
 * Each email claims its own record first, so two servers running this together are safe.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const GROUP_SIZE = 5;
const REMINDER_DAYS = 3;
// Oldest applications a summary can include, e.g. after an account was blocked for months.
const DIGEST_MAX_AGE_MS = 30 * DAY_MS;

const POST_TYPES = [
  {
    opportunityType: "JOB",
    Model: Job,
    dateField: "applicationEndDate",
    applicationField: "jobId",
    live: JOB_STATUS.PUBLISHED,
    closedBySystem: JOB_STATUS.EXPIRED,
  },
  {
    opportunityType: "INTERNSHIP",
    Model: Internship,
    dateField: "applicationDeadline",
    applicationField: "internshipId",
    live: INTERNSHIP_STATUS.PUBLISHED,
    closedBySystem: INTERNSHIP_STATUS.CLOSED,
  },
];

const sendInGroups = async (items, send) => {
  const counts = { sent: 0, skipped: 0, failed: 0 };
  for (let i = 0; i < items.length; i += GROUP_SIZE) {
    const results = await Promise.allSettled(items.slice(i, i + GROUP_SIZE).map(send));
    for (const result of results) {
      counts[result.status === "fulfilled" ? result.value : EMAIL_RESULT.FAILED] += 1;
    }
  }
  return counts;
};

const addCounts = (a, b) => ({
  sent: a.sent + b.sent,
  skipped: a.skipped + b.skipped,
  failed: a.failed + b.failed,
});

const postsLookup = (Model, localField, as) => ({
  $lookup: {
    from: Model.collection.name,
    localField,
    foreignField: "_id",
    pipeline: [
      { $match: { isDeleted: { $ne: true }, status: { $ne: "DELETED" } } },
      { $project: { title: 1, recruiterId: 1 } },
    ],
    as,
  },
});

/** One query for every recruiter who has new applications, with a count for each post. */
export const buildDigestPipeline = (now) => [
  {
    $match: {
      // Not createdAt: a re-application keeps its old createdAt.
      appliedAt: { $gt: new Date(now.getTime() - DIGEST_MAX_AGE_MS), $lte: now },
    },
  },
  { $group: { _id: { jobId: "$jobId", internshipId: "$internshipId" }, dates: { $push: "$appliedAt" } } },
  postsLookup(Job, "_id.jobId", "job"),
  postsLookup(Internship, "_id.internshipId", "internship"),
  { $project: { dates: 1, post: { $first: { $concatArrays: ["$job", "$internship"] } } } },
  { $match: { "post.recruiterId": { $ne: null } } },
  {
    $lookup: {
      from: Recruiter.collection.name,
      localField: "post.recruiterId",
      foreignField: "_id",
      pipeline: [{ $project: { userId: 1, applicationDigestSentAt: 1 } }],
      as: "recruiter",
    },
  },
  { $unwind: "$recruiter" },
  {
    $set: {
      since: {
        $ifNull: ["$recruiter.applicationDigestSentAt", new Date(now.getTime() - DAY_MS)],
      },
    },
  },
  {
    $set: {
      count: {
        $size: { $filter: { input: "$dates", as: "date", cond: { $gt: ["$$date", "$since"] } } },
      },
    },
  },
  { $match: { count: { $gt: 0 } } },
  { $sort: { count: -1, "post._id": 1 } },
  {
    $group: {
      _id: "$recruiter._id",
      userId: { $first: "$recruiter.userId" },
      previousSentAt: { $first: "$recruiter.applicationDigestSentAt" },
      since: { $first: "$since" },
      posts: { $push: { title: "$post.title", count: "$count" } },
    },
  },
  // Blocked, blacklisted and deleted recruiters all have an inactive user account.
  {
    $lookup: {
      from: User.collection.name,
      localField: "userId",
      foreignField: "_id",
      pipeline: [{ $match: { isActive: { $ne: false } } }, { $project: { _id: 1 } }],
      as: "user",
    },
  },
  { $match: { "user.0": { $exists: true } } },
  { $project: { user: 0 } },
];

export const sendApplicationDigests = async ({ now = new Date() } = {}) => {
  const recruiters = await Application.aggregate(buildDigestPipeline(now));
  return sendInGroups(recruiters, ({ _id, posts, previousSentAt, since }) =>
    sendRecruiterApplicationDigestEmail({
      recruiterId: _id,
      posts,
      previousSentAt: previousSentAt ?? null,
      since,
      until: now,
    }),
  );
};

/** When the post last became visible. Reopening keeps the original publishedAt. */
const wentLiveAt = ({ publishedAt, reopenedAt }) => {
  const times = [publishedAt, reopenedAt].filter(Boolean).map((date) => new Date(date).getTime());
  return times.length ? Math.max(...times) : null;
};

export const needsExpiryReminder = (post, dateField, now) => {
  const lastDate = post[dateField];
  if (!lastDate || new Date(lastDate) <= now) return false;
  if (istDaysBetween(now, lastDate) > REMINDER_DAYS) return false;
  // The recruiter chose this date moments ago, so a reminder would only be noise.
  const liveAt = wentLiveAt(post);
  return liveAt === null || istDaysBetween(liveAt, lastDate) > REMINDER_DAYS;
};

export const sendExpiryReminders = async ({ now = new Date() } = {}) => {
  let counts = { sent: 0, skipped: 0, failed: 0 };
  for (const { opportunityType, Model, dateField, live } of POST_TYPES) {
    const posts = await Model.find({
      isPaid: true,
      status: live,
      isDeleted: { $ne: true },
      [dateField]: { $gt: now, $lte: new Date(now.getTime() + (REMINDER_DAYS + 1) * DAY_MS) },
      $expr: { $ne: ["$expiryReminderSentFor", `$${dateField}`] },
    })
      .select(`title recruiterId status publishedAt reopenedAt ${dateField} +expiryReminderSentFor`)
      .lean();

    counts = addCounts(
      counts,
      await sendInGroups(
        posts.filter((post) => needsExpiryReminder(post, dateField, now)),
        (post) => sendRecruiterPostExpiringEmail({ post, opportunityType, dateField, now }),
      ),
    );
  }
  return counts;
};

export const sendClosedPostEmails = async ({ now = new Date() } = {}) => {
  let counts = { sent: 0, skipped: 0, failed: 0 };
  for (const { opportunityType, Model, dateField, applicationField, closedBySystem } of POST_TYPES) {
    const posts = await Model.find({
      isPaid: true,
      status: closedBySystem,
      isDeleted: { $ne: true },
      closedAt: { $gte: new Date(now.getTime() - DAY_MS), $lte: now },
      [dateField]: { $lte: now },
      $expr: {
        $and: [
          // Closed before the last date means the recruiter (or admin) closed it.
          { $gte: ["$closedAt", `$${dateField}`] },
          { $ne: ["$closedEmailSentFor", `$${dateField}`] },
        ],
      },
    })
      .select(
        `title recruiterId status isPaid isManaged publishedAt createdAt paidExpiresAt paidVisibilityDays ${dateField} +closedEmailSentFor`,
      )
      .lean();

    counts = addCounts(
      counts,
      await sendInGroups(posts, async (post) =>
        sendRecruiterPostClosedEmail({
          post,
          opportunityType,
          dateField,
          totalApplications: await Application.countDocuments({ [applicationField]: post._id }),
          // HireShala's own posts can always be reopened; others need paid days left.
          canReopen: Boolean(post.isManaged) || getRemainingPaidDays(post, 30, now) > 0,
        }),
      ),
    );
  }
  return counts;
};
