import AdminEnquiryView from '../../../components/admin/enquiry/AdminEnquiryView';
import { displayStatus } from '../../../components/admin/enquiry/enquiryUtils';
import { calculatePendingDays } from '../../../utils/helper/enquiryPendingDays';

const ENQUIRIES_ENDPOINT = '/admin/premium-management/enquiries/premium-internship';
const LOAD_ERROR_MESSAGE = 'Unable to load Internship Program enquiries.';
const CATEGORY_COLUMN = { key: 'internshipProfile', label: 'Internship Profile' };
const DATE_FORMAT = { dateStyle: 'medium', timeStyle: 'short' };

const formatEnquiries = (enquiries) => enquiries.map((enquiry, index) => {
  const createdAt = enquiry.createdAt ? new Date(enquiry.createdAt) : null;

  return {
    id: enquiry._id,
    statusId: enquiry.enquiryId || enquiry._id,
    sNo: index + 1,
    studentId: enquiry.studentId || '',
    uniqueId: enquiry.enquiryId || `PIP-${String(enquiry._id || index + 1).slice(-6).toUpperCase()}`,
    name: enquiry.fullName,
    email: enquiry.email,
    mobile: enquiry.whatsappNumber || enquiry.phoneNumber || enquiry.mobile || '—',
    internshipProfile: enquiry.supportSubject || enquiry.querySummary || 'Internship Program',
    enquiryDate: createdAt
      ? createdAt.toLocaleString('en-IN', DATE_FORMAT)
      : '—',
    rawDate: createdAt ? createdAt.toISOString().slice(0, 10) : '',
    createdAt: enquiry.createdAt || '',
    updatedAt: enquiry.updatedAt || '',
    resolvedAt: enquiry.resolvedAt || null,
    pendingDays: calculatePendingDays(enquiry),
    status: displayStatus(enquiry.status),
    description: enquiry.messageDescription || enquiry.querySummary || '',
  };
});

export default function InternshipProgramEnquiries() {
  return (
    <AdminEnquiryView
      endpoint={ENQUIRIES_ENDPOINT}
      loadErrorMessage={LOAD_ERROR_MESSAGE}
      loadingMessage="Loading Internship Program enquiries…"
      categoryColumn={CATEGORY_COLUMN}
      uniqueIdLabel="Enquiry ID"
      exportFilename="internship_program_enquiries"
      formatEnquiries={formatEnquiries}
    />
  );
}
