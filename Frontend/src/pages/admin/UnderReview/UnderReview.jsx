/**
 * Admin Job Management -> Under Review
 * One queue for every job and internship that still needs an admin decision:
 * items that are under review or were rejected. When the admin approves an item
 * it leaves this page and shows up in Posted Jobs / Posted Internships.
 * The tables, details popups and status actions are the same ones used there.
 */
import { useState } from 'react';
import toast from 'react-hot-toast';
import JobsTable from '../PostedJobs/components/JobsTable';
import InternshipTable from '../PostedInternships/components/InternshipTable';
import LoadErrorBanner from '../../../components/admin/common/LoadErrorBanner';
import UnderReviewStats from './components/UnderReviewStats';
import { updateAdminJobStatus, deleteAdminJob } from '../../../services/admin/admin-jobs';
import { updateAdminInternshipStatus, deleteAdminInternship } from '../../../services/admin/admin-internships';
import { toBackendJobStatus, toUiJobStatus } from '../PostedJobs/utils/jobMapper';
import {
    toBackendInternshipStatus,
    toUiInternshipStatus,
} from '../PostedInternships/utils/internshipMapper';
import { isInReviewQueue, saveStatusChange } from './utils/underReviewLoaders';
import useReviewQueue from './utils/useReviewQueue';
import { REVIEW_STATUS_TABS } from '../../../components/admin/common/opportunityStatusTabs';

const TABS = [
    { key: 'jobs', label: 'Jobs' },
    { key: 'internships', label: 'Internships' },
];

const UnderReview = () => {
    const [activeTab, setActiveTab] = useState('jobs');
    const { jobs, setJobs, internships, setInternships, isLoading, loadError, retry } =
        useReviewQueue();

    const handleJobStatusChange = async (id, newStatus, extra = {}) => {
        const reason = typeof extra?.reason === 'string' ? extra.reason.trim() : '';
        const updatedStatus = await saveStatusChange({
            id,
            newStatus,
            reason,
            label: 'Job',
            toBackendStatus: toBackendJobStatus,
            toUiStatus: toUiJobStatus,
            update: updateAdminJobStatus,
        });
        if (!updatedStatus) return false;
        setJobs((prev) =>
            prev.map((item) =>
                item.id === id
                    ? {
                        ...item,
                        status: updatedStatus,
                        ...(reason
                            ? { rejectionReason: reason }
                            : updatedStatus === 'Under Review' || updatedStatus === 'Live'
                                ? { rejectionReason: '' }
                                : {}),
                    }
                    : item
            )
        );
        return true;
    };

    const handleInternshipStatusChange = async (id, newStatus, extra = {}) => {
        const reason = typeof extra?.reason === 'string' ? extra.reason.trim() : '';
        const updatedStatus = await saveStatusChange({
            id,
            newStatus,
            reason,
            label: 'Internship',
            toBackendStatus: toBackendInternshipStatus,
            toUiStatus: toUiInternshipStatus,
            update: updateAdminInternshipStatus,
        });
        if (!updatedStatus) return false;
        setInternships((prev) =>
            prev.map((item) =>
                item.id === id
                    ? {
                        ...item,
                        status: updatedStatus,
                        ...(reason
                            ? { rejectionReason: reason }
                            : updatedStatus === 'Under Review' || updatedStatus === 'Live'
                                ? { rejectionReason: '' }
                                : {}),
                    }
                    : item
            )
        );
        return true;
    };

    const handleJobDeletePost = async (id, reason) => {
        const res = await deleteAdminJob(id, reason);
        if (!res.success) {
            toast.error(res.message || 'Failed to delete job post');
            return false;
        }
        setJobs((prev) => prev.filter((item) => item.id !== id));
        toast.success('Job post deleted successfully');
        return true;
    };

    const handleInternshipDeletePost = async (id, reason) => {
        const res = await deleteAdminInternship(id, reason);
        if (!res.success) {
            toast.error(res.message || 'Failed to delete internship post');
            return false;
        }
        setInternships((prev) => prev.filter((item) => item.id !== id));
        toast.success('Internship post deleted successfully');
        return true;
    };

    // Approved (or otherwise decided) items drop out of the queue straight away.
    const queueJobs = jobs.filter(isInReviewQueue);
    const queueInternships = internships.filter(isInReviewQueue);
    const counts = { jobs: queueJobs.length, internships: queueInternships.length };

    return (
        <div className="w-full max-w-full min-w-0 pb-8 space-y-4">
            <h1 className="md:hidden text-lg sm:text-xl font-semibold text-slate-800 tracking-tight">
                Under Review
            </h1>

            <p className="text-sm text-slate-500">
                Jobs and internships waiting for your decision, or rejected. Approve one and it moves
                to Posted Jobs / Posted Internships.
            </p>

            <LoadErrorBanner message={loadError} onRetry={retry} />

            <UnderReviewStats items={activeTab === 'jobs' ? queueJobs : queueInternships} />

            <div role="tablist" aria-label="Under review type" className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                {TABS.map((tab) => {
                    const selected = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            onClick={() => setActiveTab(tab.key)}
                            className={`inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                                selected ? 'bg-[#005DF6] text-white' : 'text-slate-600 hover:bg-slate-50'
                            }`}
                        >
                            {tab.label}
                            <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    selected ? 'bg-white text-[#005DF6]' : 'bg-slate-100 text-slate-600'
                                }`}
                            >
                                {counts[tab.key]}
                            </span>
                        </button>
                    );
                })}
            </div>

            {activeTab === 'jobs' ? (
                <JobsTable
                    jobs={queueJobs}
                    onStatusChange={handleJobStatusChange}
                    onDeletePost={handleJobDeletePost}
                    isLoading={isLoading}
                    statusTabs={REVIEW_STATUS_TABS}
                />
            ) : (
                <InternshipTable
                    internships={queueInternships}
                    onStatusChange={handleInternshipStatusChange}
                    onDeletePost={handleInternshipDeletePost}
                    isLoading={isLoading}
                    statusTabs={REVIEW_STATUS_TABS}
                />
            )}
        </div>
    );
};

export default UnderReview;
