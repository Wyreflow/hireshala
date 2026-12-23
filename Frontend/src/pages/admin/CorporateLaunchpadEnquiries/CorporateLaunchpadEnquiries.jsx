import AdminEnquiryView from '../../../components/admin/enquiry/AdminEnquiryView';
import { displayStatus } from '../../../components/admin/enquiry/enquiryUtils';
import { calculatePendingDays } from '../../../utils/helper/enquiryPendingDays';

const ENQUIRIES_ENDPOINT = '/admin/premium-management/enquiries/corporate-launchpad';
const LOAD_ERROR_MESSAGE = 'Unable to load Corporate Launchpad enquiries.';
const CATEGORY_COLUMN = { key: 'topic', label: 'Topic' };
const DATE_FORMAT = { dateStyle: 'medium', timeStyle: 'short' };

const displayTopic = (topic) => String(topic || '')
  .split('_')
  .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
  .join(' ');

const formatEnquiries = (enquiries) => enquiries.map((enquiry, index) => {
  const createdAt = enquiry.createdAt ? new Date(enquiry.createdAt) : null;

  return {
    id: enquiry._id,
    statusId: enquiry.statusId || enquiry._id,
    sNo: index + 1,
    studentId: enquiry.studentId || '',
    uniqueId: `CLP-${String(enquiry._id).slice(-6).toUpperCase()}`,
    name: enquiry.fullName,
    email: enquiry.email,
    mobile: enquiry.mobileNumber,
    topic: displayTopic(enquiry.topic),
    enquiryDate: createdAt
      ? createdAt.toLocaleString('en-IN', DATE_FORMAT)
      : '—',
    rawDate: createdAt ? createdAt.toISOString().slice(0, 10) : '',
    createdAt: enquiry.createdAt || '',
    updatedAt: enquiry.updatedAt || '',
    resolvedAt: enquiry.resolvedAt || null,
    pendingDays: calculatePendingDays(enquiry),
    status: displayStatus(enquiry.status),
    description: enquiry.question,
  };
});

export default function CorporateLaunchpad() {
  return (
    <AdminEnquiryView
      endpoint={ENQUIRIES_ENDPOINT}
      loadErrorMessage={LOAD_ERROR_MESSAGE}
      loadingMessage="Loading Corporate Launchpad enquiries…"
      categoryColumn={CATEGORY_COLUMN}
      uniqueIdLabel="Enquiry ID"
      exportFilename="corporate_launchpad_enquiries"
      formatEnquiries={formatEnquiries}
    />
  );
}
