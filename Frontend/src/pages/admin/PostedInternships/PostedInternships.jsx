/**
 * =========================================================================
 * Changes added by Masood:
 * - Admin Internship Posted Listing feature
 * - Metric stats cards, responsive table with horizontal touch/mouse drag,
 *   search & filter controls, and Internship Details popup modal
 * =========================================================================
 * The list and status changes are served by the real admin API
 * (GET /admin/internship-list, PATCH /admin/internship-list/:id/status).
 */
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import StatsSection from './components/StatsSection';
import InternshipTable from './components/InternshipTable';
import {
    getAdminInternships,
    updateAdminInternshipStatus,
    deleteAdminInternship,
} from '../../../services/admin/admin-internships';
import {
    mapBackendInternships,
    toBackendInternshipStatus,
    toUiInternshipStatus,
} from './utils/internshipMapper';
import { isInReviewQueue } from '../../../components/admin/common/opportunityStatusTabs';

const PAGE_SIZE = 50; // backend maximum per request

// Walks every backend page (the API caps a page at PAGE_SIZE) and returns all internships.
const fetchAllInternships = async () => {
    const internships = [];
    let currentPage = 1;
    let totalPages = 1;

    while (currentPage <= totalPages) {
        const res = await getAdminInternships({ page: currentPage, limit: PAGE_SIZE });
        if (!res.success) {
            return { internships: [], error: res.message || 'Failed to load internships' };
        }
        const payload = res.data?.data;
        internships.push(...mapBackendInternships(payload?.internships));
        totalPages = payload?.pagination?.totalPages || 1;
        currentPage += 1;
    }

    return { internships, error: '' };
};

const InternshipPostListing = () => {
    const [internships, setInternships] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let isActive = true;

        const load = async () => {
            const result = await fetchAllInternships();
            if (!isActive) return;
            setInternships(result.internships);
            setLoadError(result.error);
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
        const backendStatus = toBackendInternshipStatus(newStatus);
        if (!backendStatus) {
            toast.error(`"${newStatus}" is not supported yet`);
            return false;
        }

        const reason = typeof extra?.reason === 'string' ? extra.reason.trim() : '';
        const res = reason
            ? await updateAdminInternshipStatus(id, backendStatus, { reason })
            : await updateAdminInternshipStatus(id, backendStatus);
        if (!res.success) {
            toast.error(res.message || 'Failed to update internship status');
            return false;
        }

        const updatedDoc = res.data?.data;
        const updatedStatus = toUiInternshipStatus(updatedDoc?.status) || newStatus;
        setInternships((prev) =>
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
        toast.success(`Internship status updated to "${updatedStatus}"`);
        return true;
    };

    const handleDeletePost = async (id, reason) => {
        const res = await deleteAdminInternship(id, reason);
        if (!res.success) {
            toast.error(res.message || 'Failed to delete internship post');
            return false;
        }

        setInternships((prev) => prev.filter((item) => item.id !== id));
        toast.success('Internship post deleted successfully');
        return true;
    };

    // Items still under review or deleted are handled outside Posted Internships.
    const postedInternships = internships.filter((item) => !isInReviewQueue(item) && item.status !== 'Deleted');

    return (
        <div className="w-full max-w-full min-w-0 pb-8 space-y-4">
            {/* Mobile Page Title */}
            <h1 className="md:hidden text-lg sm:text-xl font-semibold text-slate-800 tracking-tight">
                Posted Internships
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

            <StatsSection internships={postedInternships} />
            <InternshipTable
                internships={postedInternships}
                onStatusChange={handleStatusChange}
                onDeletePost={handleDeletePost}
                isLoading={isLoading}
            />
        </div>
    );
};

export default InternshipPostListing;
