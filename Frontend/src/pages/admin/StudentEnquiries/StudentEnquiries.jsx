import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import EnquiryModule from '../../../components/admin/enquiry/EnquiryModule';
import { displayStatus } from '../../../components/admin/enquiry/enquiryUtils';
import {
  calculatePendingDays,
  extractServerEnquiryRecord,
} from '../../../utils/helper/enquiryPendingDays';
import {
  getContactUsEnquiries,
  updateContactUsEnquiryStatus,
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
  const ticketId = typeof item.ticketId === 'string'
    ? item.ticketId.trim().replace(/^#/, '')
    : '';
  return {
    id: item._id || item.id || item.enquiryId || `enq-${index + 1}`,
    statusId: item.enquiryId || item._id || item.id || item.uniqueId || '',
    sNo: index + 1,
    ticketId: ticketId || '—',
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
    status: displayStatus(item.status),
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

    if (item?.statusId && item.statusId !== '—') {
      try {
        const res = await updateContactUsEnquiryStatus(item.statusId, backendStatus);
        if (!res?.success) {
          throw new Error(res?.message || 'Unable to update enquiry status.');
        }
        toast.success(`Enquiry status updated to ${newStatus}`);
        return extractServerEnquiryRecord(res);
      } catch (err) {
        console.error('Failed to update enquiry status in backend:', err);
        toast.error(err?.message || 'Unable to update enquiry status.');
        throw err;
      }
    }
    return null;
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
      uniqueIdKey="ticketId"
      uniqueIdLabel="Ticket ID"
      exportFilename="contact_us_enquiries"
      searchPlaceholder="Search by name, ID, email or mobile..."
      onStatusChange={handleStatusChange}
    />
  );
}
