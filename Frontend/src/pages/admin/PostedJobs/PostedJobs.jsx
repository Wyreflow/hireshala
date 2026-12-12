import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import StatsSection from './components/StatsSection';
import JobsTable from './components/JobsTable';
import { getAdminJobs, updateAdminJobStatus, deleteAdminJob } from '../../../services/admin/admin-jobs';
import { mapBackendJobs, toBackendJobStatus, toUiJobStatus } from './utils/jobMapper';
import { isInReviewQueue } from '../../../components/admin/common/opportunityStatusTabs';

const JobsPostListing = () => {
    const [jobs, setJobs] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let isActive = true;

        const load = async () => {
            const res = await getAdminJobs();
            if (!isActive) return;
            if (res.success) {
                setJobs(mapBackendJobs(res.data?.data));
                setLoadError('');
            } else {
                setJobs([]);
                setLoadError(res.message || 'Failed to load jobs');
            }
            setIsLoading(false);
        };
        void load();

        return () => {
            isActive = false;
        };
    }, [reloadKey]);

    const handleRetry = () => {
        setIsLoading(true);
        setLoadError('');
        setReloadKey((key) => key + 1);
    };

    /**
     * Persist a status change chosen in the UI (Live / Rejected / On Hold ...).
     * Resolves to true when the backend accepted the change.
     */
    const handleStatusChange = async (id, newStatus, extra = {}) => {
        const backendStatus = toBackendJobStatus(newStatus);
        if (!backendStatus) {
            toast.error(`"${newStatus}" is not supported yet`);
            return false;
        }

        const reason = typeof extra?.reason === 'string' ? extra.reason.trim() : '';
        const res = reason
            ? await updateAdminJobStatus(id, backendStatus, { reason })
            : await updateAdminJobStatus(id, backendStatus);
        if (!res.success) {
            toast.error(res.message || 'Failed to update job status');
            return false;
        }

        const updatedDoc = res.data?.data;
        const updatedStatus = toUiJobStatus(updatedDoc?.status) || newStatus;
        setJobs((prev) =>
            prev.map((item) =>
                item.id === id
                    ? {
                        ...item,
                        status: updatedStatus,
                        ...(updatedDoc?.rejectionReason !== undefined
                            ? { rejectionReason: updatedDoc.rejectionReason }
                            : reason
                                ? { rejectionReason: reason }
                                : updatedStatus === 'Under Review' || updatedStatus === 'Live'
                                    ? { rejectionReason: '' }
                                    : {}),
                    }
                    : item
            )
        );
        toast.success(`Job status updated to "${updatedStatus}"`);
        return true;
    };

    const handleDeletePost = async (id, reason) => {
        const res = await deleteAdminJob(id, reason);
        if (!res.success) {
            toast.error(res.message || 'Failed to delete job post');
            return false;
        }

        setJobs((prev) => prev.filter((item) => item.id !== id));
        toast.success('Job post deleted successfully');
        return true;
    };

    // Items still under review or deleted are handled outside Posted Jobs.
    const postedJobs = jobs.filter((job) => !isInReviewQueue(job) && job.status !== 'Deleted');

    return (
        <div className="w-full max-w-full min-w-0 pb-8 space-y-4">
            {/* Mobile Page Title */}
            <h1 className="md:hidden text-lg sm:text-xl font-semibold text-slate-800 tracking-tight">
                Posted Jobs
            </h1>

            {loadError ? (
                <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <span>{loadError}</span>
                    <button
                        type="button"
                        onClick={handleRetry}
                        className="font-medium underline underline-offset-2"
                    >
                        Retry
                    </button>
                </div>
            ) : null}

            <StatsSection jobs={postedJobs} />
            <JobsTable
                jobs={postedJobs}
                onStatusChange={handleStatusChange}
                onDeletePost={handleDeletePost}
                isLoading={isLoading}
            />
        </div>
    );
};

export default JobsPostListing;
