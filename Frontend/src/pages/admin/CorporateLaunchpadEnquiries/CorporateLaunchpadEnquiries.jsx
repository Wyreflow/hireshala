import AdminEnquiryView from '../../../components/admin/enquiry/AdminEnquiryView';
import { displayStatus } from '../../../components/admin/enquiry/enquiryUtils';
import { calculatePendingDays } from '../../../utils/helper/enquiryPendingDays';

const ENQUIRIES_ENDPOINT = '/admin/premium-management/enquiries/corporate-launchpad';
const LOAD_ERROR_MESSAGE = 'Unable to load Corporate Launchpad enquiries.';
const CATEGORY_COLUMN = { key: 'topic', label: 'Topic' };
const EXTRA_COLUMNS = [
  { key: 'city', label: 'Current City' },
  { key: 'college', label: 'College / University' },
  { key: 'qualification', label: 'Qualification' },
  { key: 'academicStatus', label: 'Academic Status' },
  { key: 'passingYear', label: 'Passing Year' },
  { key: 'careerDomain', label: 'Preferred Career Domain' },
  { key: 'workMode', label: 'Preferred Work Mode' },
  { key: 'preferredLocation', label: 'Preferred Job Location' },
  { key: 'experienceLevel', label: 'Experience Level' },
  { key: 'skills', label: 'Key Skills' },
  { key: 'joiningAvailability', label: 'Joining Availability' },
  { key: 'programCommitment', label: '12-Month Commitment' },
  { key: 'contactMethod', label: 'Preferred Contact' },
  { key: 'callbackTime', label: 'Callback Time' },
  { key: 'consentAccepted', label: 'Contact Consent' },
];
const DATE_FORMAT = { dateStyle: 'medium', timeStyle: 'short' };

const displayTopic = (topic) => String(topic || '')
  .split('_')
  .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
  .join(' ');

const formatEnquiries = (enquiries) => enquiries.map((enquiry, index) => {
  const createdAt = enquiry.createdAt ? new Date(enquiry.createdAt) : null;

  let consentLabel = '—';
  if (enquiry.consentAccepted === true) consentLabel = 'Yes';
  else if (enquiry.consentAccepted === false) consentLabel = 'No';

  return {
    id: enquiry._id,
    statusId: enquiry.statusId || enquiry._id,
    sNo: index + 1,
    studentId: enquiry.studentId || '',
    uniqueId: enquiry.enquiryId || `CLP-${String(enquiry._id).slice(-6).toUpperCase()}`,
    name: enquiry.fullName,
    email: enquiry.email,
    mobile: enquiry.mobileNumber,
    topic: displayTopic(enquiry.topic),
    city: enquiry.city || '—',
    college: enquiry.college || '—',
    qualification: enquiry.qualification || '—',
    academicStatus: enquiry.academicStatus || '—',
    passingYear: enquiry.passingYear || '—',
    careerDomain: enquiry.careerDomain || '—',
    workMode: enquiry.workMode || '—',
    preferredLocation: enquiry.preferredLocation || '—',
    experienceLevel: enquiry.experienceLevel || '—',
    skills: enquiry.skills || '—',
    joiningAvailability: enquiry.joiningAvailability || '—',
    programCommitment: enquiry.programCommitment || '—',
    contactMethod: enquiry.contactMethod || '—',
    callbackTime: enquiry.callbackTime || '—',
    consentAccepted: consentLabel,
    enquiryDate: createdAt
      ? createdAt.toLocaleString('en-IN', DATE_FORMAT)
      : '—',
    rawDate: createdAt ? createdAt.toISOString().slice(0, 10) : '',
    createdAt: enquiry.createdAt || '',
    updatedAt: enquiry.updatedAt || '',
    resolvedAt: enquiry.resolvedAt || null,
    pendingDays: calculatePendingDays(enquiry),
    status: displayStatus(enquiry.status),
    description: enquiry.question || '',
  };
});

export default function CorporateLaunchpad() {
  return (
    <AdminEnquiryView
      endpoint={ENQUIRIES_ENDPOINT}
      loadErrorMessage={LOAD_ERROR_MESSAGE}
      loadingMessage="Loading Corporate Launchpad enquiries…"
      categoryColumn={CATEGORY_COLUMN}
      extraColumns={EXTRA_COLUMNS}
      uniqueIdLabel="Enquiry ID"
      exportFilename="corporate_launchpad_enquiries"
      formatEnquiries={formatEnquiries}
    />
  );
}
