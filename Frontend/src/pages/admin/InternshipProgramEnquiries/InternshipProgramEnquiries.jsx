import AdminEnquiryView from '../../../components/admin/enquiry/AdminEnquiryView';
import { displayStatus } from '../../../components/admin/enquiry/enquiryUtils';
import { calculatePendingDays } from '../../../utils/helper/enquiryPendingDays';

const ENQUIRIES_ENDPOINT = '/admin/premium-management/enquiries/premium-internship';
const LOAD_ERROR_MESSAGE = 'Unable to load Internship Program enquiries.';
const CATEGORY_COLUMN = { key: 'internshipProfile', label: 'Internship Profile' };
const EXTRA_COLUMNS = [
  { key: 'college', label: 'College' },
  { key: 'education', label: 'Education' },
  { key: 'academicYear', label: 'Year' },
  { key: 'city', label: 'City' },
  { key: 'workMode', label: 'Work Mode' },
  { key: 'joiningAvailability', label: 'Joining' },
  { key: 'enquiryType', label: 'Enquiry Type' },
  { key: 'contactMethod', label: 'Contact' },
  { key: 'callbackTime', label: 'Callback' },
];
const DATE_FORMAT = { dateStyle: 'medium', timeStyle: 'short' };

const parseAdditionalDetails = (text) => {
  if (!text || typeof text !== 'string') return {};
  const details = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      if (key && val) details[key] = val;
    }
  }
  return details;
};

const formatEnquiries = (enquiries) => enquiries.map((enquiry, index) => {
  const createdAt = enquiry.createdAt ? new Date(enquiry.createdAt) : null;
  const parsed = parseAdditionalDetails(enquiry.messageDescription);
  const hasStructuredDetails = Object.keys(parsed).length > 0;

  return {
    id: enquiry._id,
    statusId: enquiry.ticketId || enquiry.enquiryId || enquiry._id,
    ticketId: enquiry.ticketId || '',
    sNo: index + 1,
    studentId: enquiry.studentId || '',
    uniqueId: enquiry.ticketId?.replace(/^#/, '') || '—',
    name: enquiry.fullName,
    email: enquiry.email,
    mobile: enquiry.whatsappNumber || enquiry.phoneNumber || enquiry.mobile || '—',
    internshipProfile: enquiry.supportSubject || enquiry.querySummary || 'Internship Program',
    college: enquiry.college || parsed['College / University'] || '—',
    education: enquiry.education || parsed['Current Education'] || '—',
    academicYear: enquiry.academicYear || parsed['Academic Year'] || '—',
    city: enquiry.city || parsed['Current City'] || '—',
    workMode: enquiry.workMode || parsed['Work Mode'] || '—',
    joiningAvailability: enquiry.joiningAvailability || parsed['Joining Availability'] || '—',
    enquiryType: enquiry.enquiryType || parsed['Enquiry Type'] || '—',
    contactMethod: enquiry.contactMethod || parsed['Preferred Contact'] || '—',
    callbackTime: enquiry.callbackTime || parsed['Callback Time'] || '—',
    enquiryDate: createdAt
      ? createdAt.toLocaleString('en-IN', DATE_FORMAT)
      : '—',
    rawDate: createdAt ? createdAt.toISOString().slice(0, 10) : '',
    createdAt: enquiry.createdAt || '',
    updatedAt: enquiry.updatedAt || '',
    resolvedAt: enquiry.resolvedAt || null,
    pendingDays: calculatePendingDays(enquiry),
    status: displayStatus(enquiry.status),
    description:
      parsed['Question'] ||
      (hasStructuredDetails
        ? 'N/A'
        : enquiry.messageDescription || enquiry.querySummary || 'N/A'),
  };
});

export default function InternshipProgramEnquiries() {
  return (
    <AdminEnquiryView
      endpoint={ENQUIRIES_ENDPOINT}
      loadErrorMessage={LOAD_ERROR_MESSAGE}
      loadingMessage="Loading Internship Program enquiries…"
      categoryColumn={CATEGORY_COLUMN}
      extraColumns={EXTRA_COLUMNS}
      uniqueIdLabel="Ticket ID"
      exportFilename="internship_program_enquiries"
      formatEnquiries={formatEnquiries}
    />
  );
}
