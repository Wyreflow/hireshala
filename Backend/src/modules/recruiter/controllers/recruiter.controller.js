  

  import { registerRecruiter } from "../services/signup.service.js";

  import {
    getRecruiterProfile,
    updateRecruiterProfile,
  } from "../services/profile.service.js";

  import {
    createRecruiterTicket,
    getRecruiterTickets,
    getRecruiterTicket,
    getRecruiterTicketStats,
  } from "../services/ticket.service.js";

  import {
  getRecruiterDashboardStatsService,
} from "../services/dashboard.service.js";

  import ApiResponse from "../../../utils/apiResponse.util.js";
  import asyncHandler from "../../../utils/asyncHandler.util.js";
  import { isManagedHiringRecruiter } from "../services/managedHiringLimits.service.js";
  import { getDeletedThisMonthCount } from "../services/deletedOpportunities.service.js";

  /*
  ==================================================
  RECRUITER SIGNUP
  ==================================================
  */

  /**
   * Register recruiter
   * POST /api/v1/recruiter/signup
   */
  export const signupRecruiter = asyncHandler(async (req, res) => {
    const recruiter = await registerRecruiter(req.body);

    return res.status(201).json(
      new ApiResponse(
        201,
        recruiter,
        "Recruiter registered successfully"
      )
    );
  });

  /*
  ==================================================
  RECRUITER PROFILE
  ==================================================
  */

  /**
   * Get recruiter profile
   * GET /api/v1/recruiter/profile
   */
  export const getProfile = asyncHandler(async (req, res) => {
    const recruiter = await getRecruiterProfile(req.user.id, req.user?.email);
    const profileObj = recruiter?.toObject ? recruiter.toObject() : { ...recruiter };

    const isManaged = isManagedHiringRecruiter(profileObj, req.user?.email);

    if (isManaged) {
      profileObj.isManagedHiring = true;
      profileObj.isManagedHiringHr = true;
      profileObj.isAdminManaged = true;
      profileObj.portalMode = "managed_hiring";
    }

    return res.status(200).json(
      new ApiResponse(
        200,
        profileObj,
        "Recruiter profile fetched successfully"
      )
    );
  });

  /**
   * Update recruiter profile
   * PATCH /api/v1/recruiter/profile
   */
  export const updateProfile = asyncHandler(async (req, res) => {
    const recruiter = await updateRecruiterProfile(
      req.user.id,
      req.body,
      req.user?.email,
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        recruiter,
        "Recruiter profile updated successfully"
      )
    );
  });

  /*
  ==================================================
  RECRUITER SUPPORT TICKETS
  ==================================================
  */

  /**
   * Create support ticket
   * POST /api/v1/recruiter/tickets
   */
  export const createTicket = asyncHandler(async (req, res) => {
    const ticket = await createRecruiterTicket(
      req.user.id,
      req.body
    );

    return res.status(201).json(
      new ApiResponse(
        201,
        ticket,
        "Support ticket created successfully"
      )
    );
  });

  /**
   * Get all recruiter tickets
   * GET /api/v1/recruiter/tickets
   */
  export const getTickets = asyncHandler(async (req, res) => {
    const query = req.validatedQuery || req.query;
    const filters = {
      search: query.search,
      status: query.status,
      page: query.page,
      limit: query.limit,
    };


    const tickets = await getRecruiterTickets(
      req.user.id,
      filters
    );


    return res.status(200).json(
      new ApiResponse(
        200,
        tickets,
        "Tickets fetched successfully"
      )
    );
  });

  /**
   * Get single recruiter ticket
   * GET /api/v1/recruiter/tickets/:ticketId
   */
  export const getTicket = asyncHandler(async (req, res) => {
  const ticket = await getRecruiterTicket(
    req.user.id,
    req.params.ticketNumber
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      ticket,
      "Ticket fetched successfully"
    )
  );
});

  export const getTicketStats = asyncHandler(async (req, res) => {

    const stats = await getRecruiterTicketStats(
      req.user.id
    );


    return res.status(200).json(
      new ApiResponse(
        200,
        stats,
        "Ticket stats fetched successfully"
      )
    );
  });

  /**
 * ==================================================
 * RECRUITER DASHBOARD
 * ==================================================
 */

/**
 * Get recruiter dashboard statistics
 * GET /api/v1/recruiter/dashboard/stats
 */
 
export const getDashboardStats = asyncHandler(async (req, res) => {
  const stats = await getRecruiterDashboardStatsService(
     
    req.user.id
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      stats,
      "Recruiter dashboard statistics fetched successfully"
    )
  );
});

/**
 * Get available plans
 * GET /api/v1/recruiter/plans
 */
export const getPlans = asyncHandler(async (req, res) => {
  const Recruiter = (await import("../models/recruiter.model.js")).default;
  const PricingModel = (await import("../../admin/content-management/models/pricing-model.model.js")).default;
  const recruiter = req.user?.id
    ? await Recruiter.findOne({ userId: req.user.id }).select("isAdminManaged planConfig")
    : null;

  const isManaged = recruiter?.isAdminManaged === true;
  if (isManaged) {
    const managedPlans = [
      {
        id: "managed",
        name: "Admin Managed",
        price: 0,
        currency: "INR",
        billingPeriod: "unlimited",
        postsPerMonth: "unlimited",
        visibilityDays: "unlimited",
        applicationsPerPost: "unlimited",
        features: [
          "Unlimited job or internship posts",
          "Managed recruitment entitlement",
          "Unlimited applications per post",
          "Candidate profiles and applications",
          "Shortlisting and candidate status management",
          "Priority support",
        ],
      },
    ];
    return res.status(200).json(
      new ApiResponse(200, managedPlans, "Plans fetched successfully")
    );
  }

  const [freePricing, jobPostingDoc, paidJobPostDoc] = await Promise.all([
    PricingModel.findOne({ key: "FREE_JOB_POST" }),
    PricingModel.findOne({ key: "JOB_POSTING" }),
    PricingModel.findOne({ key: "PAID_JOB_POST" }),
  ]);
  const paidPricing = jobPostingDoc || paidJobPostDoc || null;

  const { getEffectiveRecruiterPlan } = await import("../helper/recruiterPlan.helper.js");
  const effPlan = getEffectiveRecruiterPlan(recruiter, freePricing);

  const freePosts = effPlan.monthlyLimit;
  const freeVisibility = freePricing?.postLiveDuration ?? 30;
  const freeApps = effPlan.isUnlimitedApplications
    ? "unlimited"
    : effPlan.applicationLimit;

  const starterPrice = paidPricing?.price ?? 2999;
  const starterVisibility = paidPricing?.visibilityDuration ?? 30;
  const isStarterUnlimited =
    String(paidPricing?.applicationCapacity || "").trim().toLowerCase() === "unlimited";
  const starterApps = isStarterUnlimited
    ? "unlimited"
    : (paidPricing?.applicationsPerJob || "unlimited");

  const plans = [
    {
      id: "free",
      name: "Free",
      price: 0,
      currency: "INR",
      billingPeriod: "monthly",
      isActive: freePricing?.isActive !== false,
      disabledDescription: freePricing?.disabledDescription || "",
      postsPerMonth: freePosts,
      visibilityDays: freeVisibility,
      applicationsPerPost: freeApps,
      features: [
        `${freePosts} job or internship posts per month`,
        `${freeVisibility}-day visibility per post`,
        effPlan.isUnlimitedApplications ? "Unlimited applications per post" : `Up to ${freeApps} applications per post`,
        "Candidate profiles and applications",
        "Shortlisting and candidate status management",
        "Standard support",
      ],
    },
    {
      id: "starter",
      name: "Starter",
      price: starterPrice,
      currency: "INR",
      billingPeriod: "per_post",
      isActive: paidPricing?.isActive !== false,
      disabledDescription: paidPricing?.disabledDescription || "",
      postsPerMonth: "unlimited",
      visibilityDays: starterVisibility,
      applicationsPerPost: starterApps,
      features: [
        starterApps === "unlimited" || starterApps === "Unlimited"
          ? "Unlimited applications per job posting"
          : `Up to ${starterApps} applications per job posting`,
        "Job promotion included to improve visibility",
        `${starterVisibility}-day job post visibility`,
        "Candidate profile and resume access",
        "Featured job visibility",
        "Shortlisting and candidate status management",
        "Priority support",
      ],
    },
  ];

  return res.status(200).json(
    new ApiResponse(200, plans, "Plans fetched successfully")
  );
});

/**
 * Get recruiter monthly posting quota
 * GET /api/v1/recruiter/quota
 */
export const getQuota = asyncHandler(async (req, res) => {
  const Job = (await import("../../job/models/job.model.js")).default;
  const Internship = (await import("../../internship/models/internship.model.js")).default;
  const Recruiter = (await import("../models/recruiter.model.js")).default;
  const PricingModel = (await import("../../admin/content-management/models/pricing-model.model.js")).default;

  const recruiter = await Recruiter.findOne({ userId: req.user.id }).select(
    "_id isAdminManaged deletedOpportunities planConfig"
  );
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

  let usedCount = 0;
  if (recruiter) {
    const [jobsThisMonth, internshipsThisMonth] = await Promise.all([
      Job.countDocuments({
        recruiterId: recruiter._id,
        createdAt: { $gte: startOfMonth, $lte: endOfMonth },
        plan: { $ne: "PREMIUM" },
        isPaid: { $ne: true },
        status: { $nin: ["PENDING_PAYMENT", "DRAFT"] },
        deletedByRole: { $ne: "RECRUITER" },
      }),
      Internship.countDocuments({
        recruiterId: recruiter._id,
        createdAt: { $gte: startOfMonth, $lte: endOfMonth },
        plan: { $ne: "PREMIUM" },
        isPaid: { $ne: true },
        status: { $nin: ["PENDING_PAYMENT", "DRAFT"] },
        deletedByRole: { $ne: "RECRUITER" },
      }),
    ]);
    usedCount =
      jobsThisMonth +
      internshipsThisMonth +
      getDeletedThisMonthCount(recruiter, now);
  }

  const isManaged = recruiter?.isAdminManaged === true;
  if (isManaged) {
    const managedQuota = {
      isAdminManaged: true,
      unlimited: true,
      total: null,
      used: usedCount,
      remaining: null,
      appsPerPost: "unlimited",
      month: now.getMonth(),
      year: now.getFullYear(),
    };

    return res.status(200).json(
      new ApiResponse(200, managedQuota, "Recruiter quota fetched successfully")
    );
  }

  const [freePricing, jobPostingDoc, paidJobPostDoc] = await Promise.all([
    PricingModel.findOne({ key: "FREE_JOB_POST" }),
    PricingModel.findOne({ key: "JOB_POSTING" }),
    PricingModel.findOne({ key: "PAID_JOB_POST" }),
  ]);
  const paidPricing = jobPostingDoc || paidJobPostDoc || null;

  const { getEffectiveRecruiterPlan } = await import("../helper/recruiterPlan.helper.js");
  const effPlan = getEffectiveRecruiterPlan(recruiter, freePricing);

  const freeLimit = effPlan.monthlyLimit;
  const freeApps = effPlan.isUnlimitedApplications
    ? "unlimited"
    : effPlan.applicationLimit;
  const paidPriceNum = paidPricing?.price ?? 2999;
  const paidPriceStr = `₹${Number(paidPriceNum).toLocaleString("en-IN")}`;

  const quota = {
    total: freeLimit,
    used: freeLimit > 0 ? Math.min(freeLimit, usedCount) : usedCount,
    remaining: Math.max(0, freeLimit - usedCount),
    appsPerPost: freeApps,
    planType: effPlan.planType,
    isQuotaDisabled: effPlan.isQuotaDisabled,
    disabledNote: effPlan.disabledNote,
    isPaidServiceAvailable: paidPricing?.isActive !== false,
    paidDisabledNote:
      paidPricing?.isActive === false
        ? paidPricing?.disabledDescription ||
          "Starter job posting is currently unavailable."
        : "",
    paidPrice: paidPriceStr,
    premiumPrice: paidPriceStr,
    month: now.getMonth(),
    year: now.getFullYear(),
  };

  return res.status(200).json(
    new ApiResponse(200, quota, "Recruiter quota fetched successfully")
  );
});