import { useEffect, useMemo, useState } from 'react';
import EnquiryModule from './EnquiryModule';
import PrivateApi from '../../../utils/privateApi';
import toast from 'react-hot-toast';
import { extractServerEnquiryRecord } from '../../../utils/helper/enquiryPendingDays';

export default function AdminEnquiryView({
  endpoint,
  loadErrorMessage,
  loadingMessage,
  categoryColumn,
  exportFilename,
  formatEnquiries,
  uniqueIdLabel = 'Unique ID',
  searchPlaceholder = 'Search by name, ID, email or mobile...',
}) {
  const [enquiries, setEnquiries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const loadEnquiries = async () => {
      try {
        const response = await PrivateApi.get(endpoint, {
          params: { page: 1, limit: 100 },
        });
        const records = response.data?.data?.enquiries || [];

        if (isMounted) setEnquiries(formatEnquiries(records));
      } catch (error) {
        console.error(loadErrorMessage, error);
        if (isMounted) setLoadError(loadErrorMessage);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void loadEnquiries();
    return () => {
      isMounted = false;
    };
  }, [endpoint, loadErrorMessage, formatEnquiries]);

  const moduleKey = useMemo(
    () => enquiries.map((enquiry) => enquiry.id).join(',') || 'empty',
    [enquiries],
  );

  const updateEnquiryStatus = async (enquiry, status) => {
    const statusId = enquiry.statusId || enquiry.id;
    const apiStatus = status.toUpperCase().replace(/\s+/g, '_');
    try {
      const response = await PrivateApi.patch(`${endpoint}/${encodeURIComponent(statusId)}/status`, {
        status: apiStatus,
      });
      return extractServerEnquiryRecord(response);
    } catch (error) {
      toast.error('Unable to update enquiry status. Please try again.');
      throw error;
    }
  };

  if (isLoading) {
    return <p className="p-6 text-sm text-slate-500">{loadingMessage}</p>;
  }

  if (loadError) {
    return <p className="p-6 text-sm text-red-600">{loadError}</p>;
  }

  return (
    <EnquiryModule
      key={moduleKey}
      initialData={enquiries}
      categoryColumn={categoryColumn}
      uniqueIdLabel={uniqueIdLabel}
      exportFilename={exportFilename}
      searchPlaceholder={searchPlaceholder}
      onStatusChange={async (id, status) => {
        const enquiry = enquiries.find((item) => item.id === id);
        return enquiry ? updateEnquiryStatus(enquiry, status) : null;
      }}
    />
  );
}
