import PremiumEnquiry from "../../../premium/models/premiumEnquiry.model.js";
import LaunchpadHelpEnquiry from "../../../premium/models/launchpadHelpEnquiry.model.js";
import PremiumApplication from "../../../premium/models/premiumApplication.model.js";
import User from "../../../auth/models/user.model.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  resolveStatusTransition,
  normalizeEnquirySort,
  buildPendingDaysSortPipeline,
} from "../../../../helpers/enquiryResolution.helper.js";

const findStudentIdsByEmails = async (emails = []) => {
  const normalizedEmails = [...new Set(emails
    .filter(Boolean)
    .map((email) => String(email).trim().toLowerCase()))];
  if (!normalizedEmails.length) return [];

  return User.find({ email: { $in: normalizedEmails } })
    .select("email studentId")
    .lean();
};

const findStudentIdsByUserIds = async (userIds = []) => {
  const uniqueIds = [...new Set(userIds.filter(Boolean).map((id) => String(id)))];
  if (!uniqueIds.length) return [];

  return User.find({ _id: { $in: uniqueIds } })
    .select("_id studentId")
    .lean();
};

const populatePremiumApplicationCandidate = (query) =>
  query.populate({
    path: "candidateId",
    select: "firstName lastName userId",
    populate: {
      path: "userId",
      select: "email",
    },
  });

const findPremiumApplications = async ({
  page,
  limit,
  reviewStatus,
}) => {
  const filter = {
    applicationStatus: "SUBMITTED",
    ...(reviewStatus ? { reviewStatus } : {}),
  };

  const [applications, total] = await Promise.all([
    populatePremiumApplicationCandidate(
      PremiumApplication.find(filter)
        .sort({ submittedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ).lean(),
    PremiumApplication.countDocuments(filter),
  ]);

  return { applications, total };
};

const findPremiumApplicationById = async (applicationId) =>
  populatePremiumApplicationCandidate(
    PremiumApplication.findOne({
      _id: applicationId,
      applicationStatus: "SUBMITTED",
    })
  ).lean();

const updatePremiumApplicationReviewStatus = async (
  applicationId,
  reviewStatus
) =>
  PremiumApplication.findOneAndUpdate(
    {
      _id: applicationId,
      applicationStatus: "SUBMITTED",
    },
    {
      $set: { reviewStatus },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).lean();

const getEnquiryStats = async (program) => {
  const [stats] = await PremiumEnquiry.aggregate([
    {
      $match: {
        program,
      },
    },
    {
      $group: {
        _id: null,
        totalEnquiries: { $sum: 1 },
        pendingEnquiries: {
          $sum: {
            $cond: [{ $eq: ["$status", "PENDING"] }, 1, 0],
          },
        },
        resolvedEnquiries: {
          $sum: {
            $cond: [
              { $in: ["$status", ["RESOLVED", "CLOSED"]] },
              1,
              0,
            ],
          },
        },
      },
    },
  ]);

  return (
    stats || {
      totalEnquiries: 0,
      pendingEnquiries: 0,
      resolvedEnquiries: 0,
    }
  );
};

const findEnquiries = async (
  program,
  { page = 1, limit = 10, search, status, fromDate, toDate, sortBy, sortOrder } = {}
) => {
  const skip = (page - 1) * limit;

  const filter = {
    program,
  };

  if (status && status !== "All") {
    filter.status = status.toUpperCase();
  }

  if (search?.trim()) {
    const escaped = search.trim().replace(/[-[\]{}()*+?.,\\^$|#\s]/g, String.raw`\$&`);
    filter.$or = [
      { ticketId: { $regex: escaped, $options: "i" } },
      { enquiryId: { $regex: escaped, $options: "i" } },
      { fullName: { $regex: escaped, $options: "i" } },
      { email: { $regex: escaped, $options: "i" } },
      { whatsappNumber: { $regex: escaped, $options: "i" } },
      { supportSubject: { $regex: escaped, $options: "i" } },
      { querySummary: { $regex: escaped, $options: "i" } },
    ];
  }

  if (fromDate || toDate) {
    filter.createdAt = {};
    if (fromDate) filter.createdAt.$gte = new Date(fromDate);
    if (toDate) {
      const endOfDay = new Date(toDate);
      endOfDay.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = endOfDay;
    }
  }

  const { isPendingDaysSort, sortOrder: normalizedSortOrder } = normalizeEnquirySort({
    sortBy,
    sortOrder,
  });

  const enquiriesQuery = isPendingDaysSort
    ? PremiumEnquiry.aggregate(
        buildPendingDaysSortPipeline(filter, {
          sortOrder: normalizedSortOrder,
          skip,
          limit,
          terminalStatuses: ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY,
        })
      )
    : PremiumEnquiry.find(filter)
        .select(
          "userId ticketId enquiryId fullName email whatsappNumber supportSubject querySummary messageDescription status createdAt updatedAt resolvedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

  const [enquiries, total] = await Promise.all([
    enquiriesQuery,
    PremiumEnquiry.countDocuments(filter),
  ]);

  return {
    enquiries,
    total,
  };
};

const buildEnquiryIdentifierFilter = (program, ticketId) => {
  const orFilters = [{ ticketId }, { enquiryId: ticketId }];
  if (/^[a-f\d]{24}$/i.test(String(ticketId))) {
    orFilters.push({ _id: ticketId });
  }
  return { program, $or: orFilters };
};

const findEnquiryByTicketId = async (program, ticketId) => {
  return PremiumEnquiry.findOne(buildEnquiryIdentifierFilter(program, ticketId)).lean();
};

const deleteEnquiryByTicketId = async (program, ticketId) => {
  return PremiumEnquiry.findOneAndDelete(buildEnquiryIdentifierFilter(program, ticketId)).lean();
};

const updateEnquiryStatus = async (
  program,
  ticketId,
  status
) => {
  const identifierFilter = {
    program,
    $or: [{ ticketId }, { enquiryId: ticketId }],
  };
  const existing = await PremiumEnquiry.findOne(identifierFilter)
    .select("status resolvedAt updatedAt createdAt")
    .lean();

  if (!existing) {
    return null;
  }

  return PremiumEnquiry.findOneAndUpdate(
    identifierFilter,
    {
      $set: {
        status,
        ...resolveStatusTransition(
          existing,
          status,
          ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY
        ),
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    }
  ).lean();
};

const findAllEnquiriesForExport = async (program) => {
  return PremiumEnquiry.find({
    program,
  })
    .select(
      "ticketId enquiryId fullName email whatsappNumber supportSubject querySummary messageDescription status createdAt updatedAt resolvedAt"
    )
    .sort({ createdAt: -1 })
    .lean();
};

/* Corporate Launchpad "Help & Enquiry" form submissions (their own collection). */

const LAUNCHPAD_HELP_FIELDS =
  "fullName email mobileNumber city college qualification academicStatus passingYear careerDomain workMode preferredLocation experienceLevel skills joiningAvailability programCommitment topic question contactMethod callbackTime consentAccepted status createdAt updatedAt resolvedAt";

const findLaunchpadHelpEnquiries = async ({
  limit = 100,
  sortBy,
  sortOrder,
} = {}) => {
  const { isPendingDaysSort, sortOrder: normalizedSortOrder } = normalizeEnquirySort({
    sortBy,
    sortOrder,
  });

  if (isPendingDaysSort) {
    return LaunchpadHelpEnquiry.aggregate(
      buildPendingDaysSortPipeline(
        {},
        {
          sortOrder: normalizedSortOrder,
          limit,
          terminalStatuses: ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP,
        }
      )
    );
  }

  return LaunchpadHelpEnquiry.find()
    .select(LAUNCHPAD_HELP_FIELDS)
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
};

const countLaunchpadHelpEnquiries = async () => LaunchpadHelpEnquiry.countDocuments();

const getLaunchpadHelpEnquiryStats = async () => {
  const [stats] = await LaunchpadHelpEnquiry.aggregate([
    {
      $group: {
        _id: null,
        totalEnquiries: { $sum: 1 },
        pendingEnquiries: {
          $sum: { $cond: [{ $in: ["$status", ["NEW", "IN_PROGRESS"]] }, 1, 0] },
        },
        resolvedEnquiries: {
          $sum: { $cond: [{ $in: ["$status", ["RESOLVED", "CLOSED"]] }, 1, 0] },
        },
      },
    },
  ]);
  return stats || { totalEnquiries: 0, pendingEnquiries: 0, resolvedEnquiries: 0 };
};

const findLaunchpadHelpEnquiryById = async (id) =>
  LaunchpadHelpEnquiry.findById(id).select(LAUNCHPAD_HELP_FIELDS).lean();

const updateLaunchpadHelpEnquiryStatus = async (id, status) => {
  const existing = await LaunchpadHelpEnquiry.findById(id)
    .select("status resolvedAt updatedAt createdAt")
    .lean();

  if (!existing) {
    return null;
  }

  return LaunchpadHelpEnquiry.findByIdAndUpdate(
    id,
    {
      $set: {
        status,
        ...resolveStatusTransition(
          existing,
          status,
          ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP
        ),
      },
    },
    { returnDocument: "after", runValidators: true }
  )
    .select(LAUNCHPAD_HELP_FIELDS)
    .lean();
};

const deleteLaunchpadHelpEnquiryById = async (id) =>
  LaunchpadHelpEnquiry.findByIdAndDelete(id).lean();

export default {
  findStudentIdsByEmails,
  findStudentIdsByUserIds,
  findPremiumApplications,
  findPremiumApplicationById,
  updatePremiumApplicationReviewStatus,
  getEnquiryStats,
  findEnquiries,
  findEnquiryByTicketId,
  deleteEnquiryByTicketId,
  updateEnquiryStatus,
  findAllEnquiriesForExport,
  findLaunchpadHelpEnquiries,
  countLaunchpadHelpEnquiries,
  getLaunchpadHelpEnquiryStats,
  findLaunchpadHelpEnquiryById,
  deleteLaunchpadHelpEnquiryById,
  updateLaunchpadHelpEnquiryStatus,
};