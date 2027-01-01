import { useEffect, useMemo, useRef, useState } from 'react';
import EnquiryModule from './EnquiryModule';
import PrivateApi from '../../../utils/privateApi';
import toast from 'react-hot-toast';
import { extractServerEnquiryRecord } from '../../../utils/helper/enquiryPendingDays';

const ENQUIRY_POLL_INTERVAL_MS = 10000;

export default function AdminEnquiryView({
  endpoint,
  loadErrorMessage,
  loadingMessage,
  categoryColumn,
  extraColumns = [],
  exportFilename,
  formatEnquiries,
  uniqueIdLabel = 'Unique ID',
  searchPlaceholder = 'Search by name, ID, email or mobile...',
}) {
  const [enquiries, setEnquiries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const pollInFlightRef = useRef(false);

  useEffect(() => {
    let isMounted = true;

    const loadEnquiries = async ({ silent = false } = {}) => {
      if (silent && pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      try {
        const response = await PrivateApi.get(endpoint, {
          params: { page: 1, limit: 100 },
        });
        const records = response.data?.data?.enquiries || [];

        if (isMounted) setEnquiries(formatEnquiries(records));
      } catch (error) {
        if (!silent) {
          console.error(loadErrorMessage, error);
          if (isMounted) setLoadError(loadErrorMessage);
        }
      } finally {
        pollInFlightRef.current = false;
        if (!silent && isMounted) setIsLoading(false);
      }
    };

    void loadEnquiries();

    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void loadEnquiries({ silent: true });
      }
    };

    const intervalId = window.setInterval(refreshIfVisible, ENQUIRY_POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', refreshIfVisible);
    window.addEventListener('focus', refreshIfVisible);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', refreshIfVisible);
      window.removeEventListener('focus', refreshIfVisible);
    };
  }, [endpoint, loadErrorMessage, formatEnquiries]);

  const moduleKey = useMemo(
    () => enquiries.map((enquiry) => `${enquiry.id}:${enquiry.status}`).join(',') || 'empty',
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

  const deleteEnquiry = async (enquiry) => {
    const statusId = enquiry.statusId || enquiry.id;
    try {
      await PrivateApi.delete(`${endpoint}/${encodeURIComponent(statusId)}`);
      setEnquiries((prev) => prev.filter((item) => item.id !== enquiry.id));
      toast.success('Enquiry deleted permanently.');
    } catch (error) {
      toast.error(
        error?.response?.data?.message || 'Unable to delete enquiry. Please try again.'
      );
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
      extraColumns={extraColumns}
      uniqueIdLabel={uniqueIdLabel}
      exportFilename={exportFilename}
      searchPlaceholder={searchPlaceholder}
      onStatusChange={async (id, status) => {
        const enquiry = enquiries.find((item) => item.id === id);
        return enquiry ? updateEnquiryStatus(enquiry, status) : null;
      }}
      onDeleteEnquiry={deleteEnquiry}
    />
  );
}
