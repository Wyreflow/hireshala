import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import EnquiryModule from '../../../components/admin/enquiry/EnquiryModule';
import {
  calculatePendingDays,
  extractServerEnquiryRecord,
} from '../../../utils/helper/enquiryPendingDays';
import {
  getContactUsEnquiries,
  updateContactUsEnquiryStatus,
  deleteContactUsEnquiry,
} from '../../../services/admin/contactUsEnquiryService';

const formatEnquiryDate = (dateString) => {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (Number.isNaN(d.getTime())) return dateString;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours || 12;
    const formattedHours = String(hours).padStart(2, '0');
    return `${day} ${month} ${year}, ${formattedHours}:${minutes} ${ampm}`;
  } catch {
    return dateString;
  }
};

const mapBackendToEnquiry = (item, index) => {
  const statusLabels = {
    PENDING: 'Pending',
    IN_PROGRESS: 'In Progress',
    RESOLVED: 'Resolved',
    CLOSED: 'Closed',
    };
    return {
    id: item._id || item.enquiryId || `enq-${index + 1}`,
    statusId: item.ticketId || item.enquiryId || item._id,
    sNo: index + 1,
    uniqueId: item.ticketId?.replace(/^#/, '') || item.enquiryId || '—',
    studentId: item.studentId || '',
    name: item.fullName || 'Anonymous',
    email: item.email || '—',
    mobile: item.whatsappNumber || '',
    whatsapp: item.whatsappNumber || '',
    subject: item.supportSubject || item.querySummary || 'General Inquiry',
    enquiryDate: item.createdAt ? formatEnquiryDate(item.createdAt) : '—',
    rawDate: item.createdAt ? item.createdAt.split('T')[0] : '',
    createdAt: item.createdAt || '',
    updatedAt: item.updatedAt || '',
    resolvedAt: item.resolvedAt || null,
    pendingDays: calculatePendingDays(item),
    status: statusLabels[String(item.status || '').toUpperCase()] || 'Pending',
    description: item.messageDescription || item.querySummary || 'No description provided.',
    _raw: item,
  };
};

export default function ContactUsEnquiries() {
  const [data, setData] = useState([]);

  useEffect(() => {
    let isMounted = true;

    const loadEnquiries = async () => {
      try {
        const res = await getContactUsEnquiries({ limit: 100 });
        if (!isMounted) return;

        if (!res?.success) {
          setData([]);
          return;
        }
        const enquiriesList = res?.data?.data?.enquiries || res?.data?.enquiries;

        if (Array.isArray(enquiriesList) && enquiriesList.length > 0) {
          const formatted = enquiriesList.map((item, index) =>
            mapBackendToEnquiry(item, index)
          );
          setData(formatted);
        } else {
          setData([]);
        }
      } catch (err) {
        console.warn('Could not fetch contact us enquiries from API:', err);
        if (isMounted) {
          setData([]);
        }
      }
    };

    void loadEnquiries();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleStatusChange = async (id, newStatus) => {
    const item = data.find((e) => e.id === id);
    const backendStatus = newStatus.toUpperCase().replace(/\s+/g, '_');

    if (item?.statusId) {
      try {
        const res = await updateContactUsEnquiryStatus(item.statusId, backendStatus);
        if (res?.success) {
          toast.success(`Enquiry status updated to ${newStatus}`);
          return extractServerEnquiryRecord(res);
        }
      } catch (err) {
        console.error('Failed to update enquiry status in backend:', err);
      }
    }
    return null;
  };

  const handleDeleteEnquiry = async (enquiry) => {
    const targetId = enquiry?.statusId || enquiry?.id;
    if (!targetId) return;
    const res = await deleteContactUsEnquiry(targetId);
    if (res?.success) {
      setData((prev) => prev.filter((item) => item.id !== enquiry.id));
      toast.success('Enquiry deleted permanently.');
      return;
    }
    const msg = res?.error?.response?.data?.message || 'Unable to delete enquiry.';
    toast.error(msg);
    throw new Error(msg);
  };

  const moduleKey = useMemo(
    () => data.map((item) => item.id).join(',') || 'empty',
    [data]
  );

  return (
    <EnquiryModule
      key={moduleKey}
      initialData={data}
      categoryColumn={{ key: 'subject', label: 'Subject' }}
      uniqueIdLabel="Ticket ID"
      exportFilename="contact_us_enquiries"
      searchPlaceholder="Search by name, ID, email or mobile..."
      onStatusChange={handleStatusChange}
      onDeleteEnquiry={handleDeleteEnquiry}
    />
  );
}
