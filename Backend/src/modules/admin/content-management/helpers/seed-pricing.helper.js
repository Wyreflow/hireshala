
import PricingModel, { PRICING_KEYS } from "../models/pricing-model.model.js";
import InternshipEnrollment from "../../enrollment-management/models/internship-enrollment.model.js";
import logger from "../../../../config/logger.config.js";

const DEFAULT_SELECTION_TIMELINE_DAYS = 100;

const defaultPricingModels = [
  {
    key: PRICING_KEYS.INTERNSHIP_PROGRAM,
    name: "Internship Program",
    description:
      "Guaranteed 8-week structured internship with live industry projects.",
    currency: "INR",
    selectionTimeline: DEFAULT_SELECTION_TIMELINE_DAYS,
    isActive: true,
    disabledDescription: "Internship program applications are currently closed. New batches will open soon.",
  },
  {
    key: PRICING_KEYS.CAREER_LAUNCHPAD,
    name: "Career Launchpad",
    description:
      "Complete end-to-end fullstack engineering bootcamp with internship.",
    currency: "INR",
    isActive: true,
    disabledDescription: "Corporate Launchpad registrations are currently paused for this cohort.",
  },
  {
    key: PRICING_KEYS.CAREER_GUIDANCE,
    name: "Career Support",
    description:
      "1-on-1 personalized mentorship sessions, resume teardowns, and career guidance.",
    price: 199,
    currency: "INR",
    isActive: true,
    disabledDescription: "Career Support plans are currently unavailable for new subscriptions.",
    plans: {
      oneMonth: {
        price: 199,
        isAvailable: true,
        label: "1 month plan",
        sessions: 2,
        description: "Ongoing support for 1 month.",
        features: [
          "Resume & Profile Support",
          "1 on 1 Career Guidance",
          "Direct WhatsApp & Call Support",
          "Opportunity Updates",
        ],
      },
      threeMonths: {
        price: 499,
        isAvailable: true,
        label: "3 months plan",
        sessions: 5,
        description: "Ongoing support for 3 months.",
        features: [
          "Full Resume & ATS Optimization",
          "1 on 1 Career Guidance",
          "Curated Opportunity Updates",
          "Interview Preparation",
          "Direct WhatsApp & Call Support",
        ],
      },
      sixMonths: {
        price: 599,
        isAvailable: true,
        label: "6 months plan",
        sessions: 10,
        description: "Ongoing support for 6 months.",
        features: [
          "Full ATS Resume Rebuild",
          "Regular 1 on 1 Mentorship",
          "Priority Opportunity Updates",
          "Mock Interviews & Feedback",
          "Direct WhatsApp & Call Support",
        ],
      },
      oneYear: {
        price: 999,
        isAvailable: true,
        label: "1 year plan",
        sessions: 20,
        description: "Ongoing support for 12 months.",
        features: [
          "Complete Career Transformation",
          "Unlimited 1 on 1 Guidance Sessions",
          "Priority Placement Assistance",
          "Mock Interviews & Feedback",
          "Dedicated Career Mentor",
        ],
      },
    },
  },
  {
    key: PRICING_KEYS.FREE_JOB_POST,
    name: "Free Job Post",
    description: "Monthly posting and application limits for recruiters.",
    currency: "INR",
    price: 0,
    jobPostsPerMonth: 5,
    applicationsPerJob: 50,
    postLiveDuration: 30,
    isActive: true,
    disabledDescription: "Free job posting is currently disabled. Please contact support or check back later.",
  },
  {
    key: PRICING_KEYS.PAID_JOB_POST,
    name: "Paid Job Post",
    description: "Price, application capacity and visibility for premium recruiter posts.",
    price: 2999,
    currency: "INR",
    applicationCapacity: "Set a limit",
    applicationsPerJob: 1000,
    visibilityDuration: 30,
    isActive: true,
    disabledDescription: "Paid job posts are temporarily disabled while we upgrade our recruiter payment portal.",
  },
  {
    key: PRICING_KEYS.JOB_POSTING,
    name: "Job Posting",
    description:
      "Executive hiring and fast-track candidate pipeline service for premium recruiters.",
    price: 2999,
    currency: "INR",
    isActive: true,
  },
  {
    key: PRICING_KEYS.PREMIUM_OPPORTUNITY,
    name: "Premium Opportunities",
    description:
      "One-time fee to apply to a Managed by Hireshala job or internship.",
    price: 199,
    currency: "INR",
    isActive: true,
    disabledDescription: "Premium Opportunity applications are temporarily disabled. Please check regular listings.",
  },
  {
    key: PRICING_KEYS.ADMIN_NOTICE_BOARD,
    name: "Admin Notice Board",
    description:
      "Public landing page Offers, Coupons & Platform Updates section.",
    price: 0,
    currency: "INR",
    isActive: true,
    disabledDescription: "Admin Notice Board is currently hidden from the public homepage.",
  },
  {
    key: PRICING_KEYS.TOP_ANNOUNCEMENT_STRIP,
    name: "Homepage Notice Strip",
    candidateType: "Hireshala is Currently Under Testing",
    description:
      "This website is currently available for testing purposes only. Some features may not function as expected. Thank you for your understanding.",
    price: 0,
    currency: "INR",
    isActive: true,
    disabledDescription: "Top notice strip is currently hidden from the public homepage.",
  },
];

// The profiles candidates could pick before they became editable. Used to fill an
// existing Corporate Launchpad record that has never had profiles, so nothing
// disappears from the candidate form. Admin edits are never overwritten.
export const DEFAULT_LAUNCHPAD_CANDIDATE_TYPE = "Student / Fresher / Experienced";
export const DEFAULT_LAUNCHPAD_PROFILES = [
  {
    profileName: "Full-Stack Software Engineer",
    locationAndWorkmode: "Hybrid, On-site | Bengaluru, Pune, Hyderabad",
    description:
      "Hybrid and on-site deployment across Bengaluru, Pune, and Hyderabad partner engineering teams. Includes intensive full-stack training followed by guaranteed 60-day deployment.",
  },
  {
    profileName: "Backend & Cloud Engineer",
    locationAndWorkmode: "On-site | Bengaluru, Hyderabad, Delhi NCR",
    description:
      "On-site placement across Bengaluru, Hyderabad, and Delhi NCR technology hubs. Covers scalable APIs, databases, cloud deployment, and production system architecture.",
  },
  {
    profileName: "Data Analytics & AI Engineer",
    locationAndWorkmode: "Hybrid, Remote | Pan India, Mumbai",
    description:
      "Hybrid roles in Mumbai and Bengaluru alongside select Pan India remote cohorts. Focuses on SQL, Python analytics, BI dashboards, and applied ML pipelines.",
  },
  {
    profileName: "Product & Business Analyst",
    locationAndWorkmode: "Hybrid, On-site | Bengaluru, Mumbai, Pune",
    description:
      "Hybrid and on-site deployment across Bengaluru, Mumbai, and Pune product teams. Covers requirement gathering, agile sprint execution, user metrics, and stakeholder delivery.",
  },
  {
    profileName: "Human Resources & Talent Partner",
    locationAndWorkmode: "On-site, Hybrid | Bhopal, Indore, Delhi NCR",
    description:
      "On-site and hybrid roles based out of Bhopal, Indore, and Delhi NCR corporate offices. Covers end-to-end tech recruitment, HR operations, onboarding, and employee engagement.",
  },
];

// The profiles students could pick in the Internship Program enrollment form before
// they became editable. Used to fill an existing Internship Program record that has
// never had profiles, so nothing disappears from the form. Admin edits are never
// overwritten.
export const DEFAULT_INTERNSHIP_PROFILES = [
  {
    profileName: "HR & Talent Acquisition",
    locationAndWorkmode: "Hybrid / On-site | Bhopal, Indore, Delhi NCR & Bengaluru",
    description:
      "Offered in Hybrid and On-site modes across Bhopal, Indore, Delhi NCR, and Bengaluru, this 8-week people operations track immerses you in live candidate sourcing, ATS screening, interview coordination, and partner onboarding workflows.\n\nEligibility: BBA, MBA, B.Com, BA or Any Graduate (Students & Freshers)",
  },
  {
    profileName: "Full-Stack Web Development",
    locationAndWorkmode: "Remote / Hybrid | Pan India",
    description:
      "Available in Remote and Hybrid modes across Pan India, Bengaluru, Pune, and Hyderabad, this structured engineering cohort guides you through building production web apps with modern frontends, REST APIs, databases, and cloud deployments.\n\nEligibility: B.Tech / B.E. (CSE/IT/ECE), BCA, MCA, B.Sc IT (Students & Freshers)",
  },
  {
    profileName: "Data Analytics & Business Intelligence",
    locationAndWorkmode: "Remote | Pan India",
    description:
      "Delivered fully Remote across Pan India with live mentor check-ins, this 8-week analytical track trains you to clean real business datasets with SQL and Python and deliver executive Power BI and Tableau dashboards.\n\nEligibility: B.Tech, BCA, MCA, B.Sc, B.Com, BBA or MBA (Students & Freshers)",
  },
  {
    profileName: "Digital Marketing & Growth",
    locationAndWorkmode: "Remote / Hybrid | Pan India & Metro Hubs",
    description:
      "Conducted in Remote and Hybrid modes across Pan India, Mumbai, Delhi NCR, and Indore, this 8-week growth marketing track lets you execute live SEO audits, paid acquisition campaigns, and conversion analytics for partner startups.\n\nEligibility: BBA, MBA, B.Com, Mass Comm or Any Undergraduate / Fresher",
  },
  {
    profileName: "UI/UX & Product Design",
    locationAndWorkmode: "Remote | Pan India",
    description:
      "Run in Remote mode across Pan India, this 8-week product design studio walks you through user research, wireframing, Figma design systems, usability testing, and developer-ready interactive prototypes.\n\nEligibility: B.Des, B.Tech, BCA, B.Sc or Any Design-Focused Student / Fresher",
  },
];

const backfillInternshipProfiles = async () => {
  await PricingModel.updateOne(
    { key: PRICING_KEYS.INTERNSHIP_PROGRAM, profiles: { $exists: false } },
    { $set: { profiles: DEFAULT_INTERNSHIP_PROFILES } }
  );
};

const backfillLaunchpadProfiles = async () => {
  await PricingModel.updateOne(
    { key: PRICING_KEYS.CAREER_LAUNCHPAD, profiles: { $exists: false } },
    { $set: { profiles: DEFAULT_LAUNCHPAD_PROFILES } }
  );
  // Profiles saved before descriptions existed get the text candidates used to see.
  // A profile that already has a description (even an empty one) is never touched.
  for (const profile of DEFAULT_LAUNCHPAD_PROFILES) {
    await PricingModel.updateOne(
      { key: PRICING_KEYS.CAREER_LAUNCHPAD, "profiles.profileName": profile.profileName },
      { $set: { "profiles.$[p].description": profile.description } },
      { arrayFilters: [{ "p.profileName": profile.profileName, "p.description": { $exists: false } }] }
    );
  }
  await PricingModel.updateOne(
    {
      key: PRICING_KEYS.CAREER_LAUNCHPAD,
      $or: [{ candidateType: { $exists: false } }, { candidateType: null }],
    },
    { $set: { candidateType: DEFAULT_LAUNCHPAD_CANDIDATE_TYPE } }
  );
};

const backfillInternshipGuarantee = async () => {
  await PricingModel.updateOne(
    {
      key: PRICING_KEYS.INTERNSHIP_PROGRAM,
      $or: [
        { selectionTimeline: { $exists: false } },
        { selectionTimeline: null },
        { selectionTimeline: { $lte: 0 } },
      ],
    },
    { $set: { selectionTimeline: DEFAULT_SELECTION_TIMELINE_DAYS } }
  );

  await InternshipEnrollment.updateMany(
    {
      $or: [
        { enrolledDurationDays: null },
        { enrolledDurationDays: { $exists: false } },
        { enrolledDurationDays: { $lte: 0 } },
      ],
    },
    { $set: { enrolledDurationDays: DEFAULT_SELECTION_TIMELINE_DAYS } }
  );
};

export const seedPricingModels = async () => {
  try {
    const count = await PricingModel.countDocuments();

    if (count === 0) {
      logger.info(
        "No pricing models found. Seeding default pricing models..."
      );

      await PricingModel.insertMany(defaultPricingModels);
      await backfillLaunchpadProfiles();
      await backfillInternshipProfiles();
      await backfillInternshipGuarantee();

      logger.info("Default pricing models seeded successfully.");
      return;
    }

    // Add only missing pricing records.
    // Never overwrite existing admin-managed records.
    const existingKeys = new Set(
      (await PricingModel.find().select("key").lean()).map(
        (pricing) => pricing.key
      )
    );

    const missing = defaultPricingModels.filter(
      (pricing) => !existingKeys.has(pricing.key)
    );

    if (missing.length > 0) {
      await PricingModel.insertMany(missing);

      logger.info(
        `Added missing pricing models: ${missing
          .map((pricing) => pricing.key)
          .join(", ")}`
      );
    }

    await backfillLaunchpadProfiles();
    await backfillInternshipProfiles();
    await backfillInternshipGuarantee();
  } catch (error) {
    logger.error("Error seeding default pricing models:", error);
  }
};
