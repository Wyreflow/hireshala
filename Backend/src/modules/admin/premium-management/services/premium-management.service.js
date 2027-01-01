import premiumManagementRepository from "../repositories/premium-management.repository.js";
import ApiError from "../../../../utils/apiError.util.js";
import { convertToCsv } from "../../reports/exporters/csv.exporter.js";
import {
  ENQUIRY_TERMINAL_STATUSES,
  attachEnquiryResolution,
  isTerminalEnquiryStatus,
  sortEnquiries,
} from "../../../../helpers/enquiryResolution.helper.js";

const PROGRAMS = Object.freeze({
  PREMIUM_INTERNSHIP: "PREMIUM_INTERNSHIP",
  CORPORATE_LAUNCHPAD: "CORPORATE_LAUNCHPAD",
  GENERAL: "GENERAL",
});

const getPremiumInternshipApplications = async ({
  page = 1,
  limit = 10,
  reviewStatus,
}) => {
  const { applications, total } =
    await premiumManagementRepository.findPremiumApplications({
      page,
      limit,
      reviewStatus,
    });

  return {
    applications,
    pagination: {
      page,
      limit,
      totalRecords: total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getPremiumInternshipApplicationById = async (applicationId) => {
  const application =
    await premiumManagementRepository.findPremiumApplicationById(
      applicationId
    );

  if (!application) {
    throw new ApiError(
      404,
      "Submitted Premium Internship application not found."
    );
  }

  return application;
};

const reviewPremiumInternshipApplication = async (
  applicationId,
  reviewStatus
) => {
  const application =
    await premiumManagementRepository.updatePremiumApplicationReviewStatus(
      applicationId,
      reviewStatus
    );

  if (!application) {
    throw new ApiError(
      404,
      "Submitted Premium Internship application not found."
    );
  }

  return application;
};

const getEnquiryStats = async (program) => {
  return premiumManagementRepository.getEnquiryStats(program);
};

const getEnquiries = async (program, page = 1, limit = 10, filters = {}) => {
  const { enquiries, total } =
    await premiumManagementRepository.findEnquiries(program, {
      page,
      limit,
      ...filters,
    });

  return {
    enquiries: enquiries.map((enquiry) =>
      attachEnquiryResolution(enquiry, ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY)
    ),
    pagination: {
      page,
      limit,
      totalRecords: total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const attachStudentIds = async (enquiries) => {
  const userIds = enquiries.map((enquiry) => enquiry.userId).filter(Boolean);
  const [studentAccountsByUserId, studentAccountsByEmail] = await Promise.all([
    userIds.length > 0 &&
    typeof premiumManagementRepository.findStudentIdsByUserIds === "function"
      ? premiumManagementRepository.findStudentIdsByUserIds(userIds)
      : Promise.resolve([]),
    premiumManagementRepository.findStudentIdsByEmails(
      enquiries.map((enquiry) => enquiry.email)
    ),
  ]);
  const studentIdByUserId = new Map(
    studentAccountsByUserId.map(({ _id, studentId }) => [String(_id), studentId])
  );
  const studentIdByEmail = new Map(
    studentAccountsByEmail.map(({ email, studentId }) => [String(email).toLowerCase(), studentId])
  );

  return enquiries.map((enquiry) => ({
    ...enquiry,
    studentId:
      (enquiry.userId ? studentIdByUserId.get(String(enquiry.userId)) : "") ||
      studentIdByEmail.get(String(enquiry.email || "").toLowerCase()) ||
      "",
  }));
};

const getEnquiryByTicketId = async (program, ticketId, programName) => {
  const enquiry =
    await premiumManagementRepository.findEnquiryByTicketId(
      program,
      ticketId
    );

  if (!enquiry) {
    throw new ApiError(
      404,
      `${programName} Enquiry with ticket ID ${ticketId} not found.`
    );
  }

  return attachEnquiryResolution(
    enquiry,
    ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY
  );
};

const updateEnquiryStatus = async (
  program,
  ticketId,
  status,
  programName
) => {
  const enquiry =
    await premiumManagementRepository.updateEnquiryStatus(
      program,
      ticketId,
      status
    );

  if (!enquiry) {
    throw new ApiError(
      404,
      `${programName} enquiry not found.`
    );
  }

  return attachEnquiryResolution(
    enquiry,
    ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY
  );
};

const exportEnquiries = async (program) => {
  const enquiries = (
    await premiumManagementRepository.findAllEnquiriesForExport(program)
  ).map((enquiry) =>
    attachEnquiryResolution(enquiry, ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY)
  );

  const columns = [
    {
      label: "Ticket ID",
      value: (item) => item.ticketId,
    },
    {
      label: "Full Name",
      value: (item) => item.fullName,
    },
    {
      label: "Email",
      value: (item) => item.email,
    },
    {
      label: "WhatsApp Number",
      value: (item) => item.whatsappNumber,
    },
    {
      label: "Support Subject",
      value: (item) => item.supportSubject,
    },
    {
      label: "Query Summary",
      value: (item) => item.querySummary,
    },
    {
      label: "Message Description",
      value: (item) => item.messageDescription,
    },
    {
      label: "Status",
      value: (item) => item.status || "PENDING",
    },
    {
      label: "Pending Days",
      value: (item) => item.pendingDays ?? 0,
    },
    {
      label: "Resolved At",
      value: (item) =>
        item.resolvedAt
          ? new Date(item.resolvedAt).toISOString()
          : "",
    },
    {
      label: "Created At",
      value: (item) =>
        item.createdAt
          ? new Date(item.createdAt).toISOString()
          : "",
    },
  ];

  return convertToCsv(enquiries, columns);
};

/* Premium Internship */

const getPremiumInternshipEnquiryStats = async () => {
  return getEnquiryStats(PROGRAMS.PREMIUM_INTERNSHIP);
};

const getPremiumInternshipEnquiries = async (
  page = 1,
  limit = 10,
  filters = {}
) => {
  const result = await getEnquiries(
    PROGRAMS.PREMIUM_INTERNSHIP,
    page,
    limit,
    filters
  );
  return { ...result, enquiries: await attachStudentIds(result.enquiries) };
};

const getPremiumInternshipEnquiryById = async (ticketId) => {
  return getEnquiryByTicketId(
    PROGRAMS.PREMIUM_INTERNSHIP,
    ticketId,
    "Premium Internship"
  );
};

const updatePremiumInternshipEnquiryStatus = async (
  ticketId,
  status
) => {
  return updateEnquiryStatus(
    PROGRAMS.PREMIUM_INTERNSHIP,
    ticketId,
    status,
    "Premium Internship"
  );
};

const deletePremiumInternshipEnquiry = async (ticketId) => {
  const existing = await premiumManagementRepository.findEnquiryByTicketId(
    PROGRAMS.PREMIUM_INTERNSHIP,
    ticketId
  );
  if (!existing) {
    throw new ApiError(404, "Premium Internship enquiry not found");
  }
  if (!isTerminalEnquiryStatus(existing.status, ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY)) {
    throw new ApiError(400, "Only resolved enquiries can be deleted.");
  }
  return premiumManagementRepository.deleteEnquiryByTicketId(
    PROGRAMS.PREMIUM_INTERNSHIP,
    ticketId
  );
};

const exportPremiumInternshipEnquiries = async () => {
  return exportEnquiries(PROGRAMS.PREMIUM_INTERNSHIP);
};

/* Corporate Launchpad
 *
 * Students send their Help & Enquiry form to the LaunchpadHelpEnquiry collection, while
 * older enquiries sit in PremiumEnquiry. The admin sees both, in one shape. */

const isObjectId = (value) => /^[a-f\d]{24}$/i.test(String(value));

// Old (PremiumEnquiry) and new (LaunchpadHelpEnquiry) records, in the shape the admin page reads.
const fromLegacyEnquiry = (item) =>
  attachEnquiryResolution(
    {
      _id: item._id,
      statusId: item.ticketId || item.enquiryId,
      ticketId: item.ticketId || null,
      enquiryId: item.enquiryId,
      fullName: item.fullName,
      email: item.email,
      mobileNumber: item.whatsappNumber,
      topic: item.supportSubject,
      question: item.messageDescription || item.querySummary,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      resolvedAt: item.resolvedAt,
    },
    ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY
  );

const fromHelpEnquiry = (item) =>
  attachEnquiryResolution(
    {
      ...item,
      statusId: item._id,
      enquiryId: `CLP-${String(item._id).slice(-6).toUpperCase()}`,
      // The help form starts at NEW; admins know that state as PENDING.
      status: item.status === "NEW" ? "PENDING" : item.status,
    },
    ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP
  );

const getCorporateLaunchpadEnquiryStats = async () => {
  const [legacy, help] = await Promise.all([
    getEnquiryStats(PROGRAMS.CORPORATE_LAUNCHPAD),
    premiumManagementRepository.getLaunchpadHelpEnquiryStats(),
  ]);
  return {
    totalEnquiries: (legacy.totalEnquiries || 0) + help.totalEnquiries,
    pendingEnquiries: (legacy.pendingEnquiries || 0) + help.pendingEnquiries,
    resolvedEnquiries: (legacy.resolvedEnquiries || 0) + help.resolvedEnquiries,
  };
};

const getCorporateLaunchpadEnquiries = async (
  page = 1,
  limit = 10,
  filters = {}
) => {
  const upTo = page * limit;
  const sortArgs =
    filters?.sortBy !== undefined || filters?.sortOrder !== undefined
      ? { sortBy: filters.sortBy, sortOrder: filters.sortOrder }
      : {};
  const [legacy, helpRecords, helpTotal] = await Promise.all([
    premiumManagementRepository.findEnquiries(PROGRAMS.CORPORATE_LAUNCHPAD, {
      page: 1,
      limit: upTo,
      ...sortArgs,
    }),
    premiumManagementRepository.findLaunchpadHelpEnquiries({
      limit: upTo,
      ...sortArgs,
    }),
    premiumManagementRepository.countLaunchpadHelpEnquiries(),
  ]);

  const merged = sortEnquiries(
    [...helpRecords.map(fromHelpEnquiry), ...legacy.enquiries.map(fromLegacyEnquiry)],
    sortArgs,
    ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP
  ).slice((page - 1) * limit, upTo);
  const total = legacy.total + helpTotal;
  const enquiries = await attachStudentIds(merged);

  return {
    enquiries,
    pagination: { page, limit, totalRecords: total, totalPages: Math.ceil(total / limit) },
  };
};

const getCorporateLaunchpadEnquiryById = async (ticketId) => {
  if (isObjectId(ticketId)) {
    const record = await premiumManagementRepository.findLaunchpadHelpEnquiryById(ticketId);
    if (record) return fromHelpEnquiry(record);
  }
  const legacy = await getEnquiryByTicketId(PROGRAMS.CORPORATE_LAUNCHPAD, ticketId, "Corporate Launchpad");
  return fromLegacyEnquiry(legacy);
};

const updateCorporateLaunchpadEnquiryStatus = async (ticketId, status) => {
  if (isObjectId(ticketId)) {
    const updated = await premiumManagementRepository.updateLaunchpadHelpEnquiryStatus(
      ticketId,
      // The help form has no PENDING; it calls that state NEW.
      status === "PENDING" ? "NEW" : status
    );
    if (updated) return fromHelpEnquiry(updated);
  }
  const legacy = await updateEnquiryStatus(PROGRAMS.CORPORATE_LAUNCHPAD, ticketId, status, "Corporate Launchpad");
  return fromLegacyEnquiry(legacy);
};

const deleteCorporateLaunchpadEnquiry = async (ticketId) => {
  if (isObjectId(ticketId)) {
    const helpExisting = await premiumManagementRepository.findLaunchpadHelpEnquiryById(ticketId);
    if (helpExisting) {
      if (!isTerminalEnquiryStatus(helpExisting.status, ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP)) {
        throw new ApiError(400, "Only resolved enquiries can be deleted.");
      }
      return premiumManagementRepository.deleteLaunchpadHelpEnquiryById(ticketId);
    }
  }
  const legacyExisting = await premiumManagementRepository.findEnquiryByTicketId(
    PROGRAMS.CORPORATE_LAUNCHPAD,
    ticketId
  );
  if (!legacyExisting) {
    throw new ApiError(404, "Corporate Launchpad enquiry not found");
  }
  if (!isTerminalEnquiryStatus(legacyExisting.status, ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY)) {
    throw new ApiError(400, "Only resolved enquiries can be deleted.");
  }
  return premiumManagementRepository.deleteEnquiryByTicketId(
    PROGRAMS.CORPORATE_LAUNCHPAD,
    ticketId
  );
};

const exportCorporateLaunchpadEnquiries = async () => {
  const [legacy, helpRecords] = await Promise.all([
    premiumManagementRepository.findAllEnquiriesForExport(PROGRAMS.CORPORATE_LAUNCHPAD),
    premiumManagementRepository.findLaunchpadHelpEnquiries({ limit: 10000 }),
  ]);

  const rows = sortEnquiries(
    [...helpRecords.map(fromHelpEnquiry), ...legacy.map(fromLegacyEnquiry)],
    {},
    ENQUIRY_TERMINAL_STATUSES.LAUNCHPAD_HELP
  );
  const columns = [
    { label: "Enquiry ID", value: (item) => item.enquiryId },
    { label: "Full Name", value: (item) => item.fullName },
    { label: "Email", value: (item) => item.email },
    { label: "Mobile Number", value: (item) => item.mobileNumber },
    { label: "Current City", value: (item) => item.city || "" },
    { label: "College / University", value: (item) => item.college || "" },
    { label: "Qualification", value: (item) => item.qualification || "" },
    { label: "Academic Status", value: (item) => item.academicStatus || "" },
    { label: "Passing Year", value: (item) => item.passingYear || "" },
    { label: "Preferred Career Domain", value: (item) => item.careerDomain || "" },
    { label: "Preferred Work Mode", value: (item) => item.workMode || "" },
    { label: "Preferred Job Location", value: (item) => item.preferredLocation || "" },
    { label: "Experience Level", value: (item) => item.experienceLevel || "" },
    { label: "Key Skills", value: (item) => item.skills || "" },
    { label: "Joining Availability", value: (item) => item.joiningAvailability || "" },
    { label: "12-Month Commitment", value: (item) => item.programCommitment || "" },
    { label: "Topic", value: (item) => item.topic },
    { label: "Question", value: (item) => item.question },
    { label: "Preferred Contact Method", value: (item) => item.contactMethod || "" },
    { label: "Preferred Callback Time", value: (item) => item.callbackTime || "" },
    { label: "Consent Accepted", value: (item) => (item.consentAccepted ? "Yes" : "No") },
    { label: "Status", value: (item) => item.status || "PENDING" },
    { label: "Pending Days", value: (item) => item.pendingDays ?? 0 },
    { label: "Resolved At", value: (item) => (item.resolvedAt ? new Date(item.resolvedAt).toISOString() : "") },
    { label: "Created At", value: (item) => (item.createdAt ? new Date(item.createdAt).toISOString() : "") },
  ];
  return convertToCsv(rows, columns);
};

/* Contact Us (Student Enquiries - GENERAL) */

const getContactUsEnquiryStats = async () => {
  return getEnquiryStats(PROGRAMS.GENERAL);
};

const getContactUsEnquiries = async (
  page = 1,
  limit = 10,
  filters = {}
) => {
  const result = await getEnquiries(
    PROGRAMS.GENERAL,
    page,
    limit,
    filters
  );
  const enquiries = await attachStudentIds(
    result.enquiries.map((enquiry) => ({
      ...enquiry,
      ticketId: enquiry.ticketId || null,
    }))
  );
  return {
    ...result,
    enquiries,
  };
};

const getContactUsEnquiryById = async (ticketId) => {
  return getEnquiryByTicketId(
    PROGRAMS.GENERAL,
    ticketId,
    "Contact Us"
  );
};

const updateContactUsEnquiryStatus = async (
  ticketId,
  status
) => {
  return updateEnquiryStatus(
    PROGRAMS.GENERAL,
    ticketId,
    status,
    "Contact Us"
  );
};

const deleteContactUsEnquiry = async (ticketId) => {
  const existing = await premiumManagementRepository.findEnquiryByTicketId(
    PROGRAMS.GENERAL,
    ticketId
  );
  if (!existing) {
    throw new ApiError(404, "Contact Us enquiry not found");
  }
  if (!isTerminalEnquiryStatus(existing.status, ENQUIRY_TERMINAL_STATUSES.PREMIUM_ENQUIRY)) {
    throw new ApiError(400, "Only resolved enquiries can be deleted.");
  }
  return premiumManagementRepository.deleteEnquiryByTicketId(
    PROGRAMS.GENERAL,
    ticketId
  );
};

const exportContactUsEnquiries = async () => {
  return exportEnquiries(PROGRAMS.GENERAL);
};

export default {
  getPremiumInternshipApplications,
  getPremiumInternshipApplicationById,
  reviewPremiumInternshipApplication,
  getPremiumInternshipEnquiryStats,
  getPremiumInternshipEnquiries,
  getPremiumInternshipEnquiryById,
  updatePremiumInternshipEnquiryStatus,
  deletePremiumInternshipEnquiry,
  exportPremiumInternshipEnquiries,

  getCorporateLaunchpadEnquiryStats,
  getCorporateLaunchpadEnquiries,
  getCorporateLaunchpadEnquiryById,
  updateCorporateLaunchpadEnquiryStatus,
  deleteCorporateLaunchpadEnquiry,
  exportCorporateLaunchpadEnquiries,

  getContactUsEnquiryStats,
  getContactUsEnquiries,
  getContactUsEnquiryById,
  updateContactUsEnquiryStatus,
  deleteContactUsEnquiry,
  exportContactUsEnquiries,
};
