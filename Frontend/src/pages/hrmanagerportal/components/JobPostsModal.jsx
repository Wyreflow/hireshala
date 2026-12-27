import { useState, useEffect } from 'react';
import { X, ExternalLink, Building2, Loader2 } from 'lucide-react';
import companyLogo from '../../../assets/webp/correct_hireshala_logo.webp';
import { getHrJobPosts } from '../../../services/admin/managerManagementService';
import { safeExternalUrl } from '../../../utils/security/safeExternalUrl';

const toDisplayText = (value, fallback = '—') => {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return fallback;
};

const formatLocation = (location) => {
  if (!location) return '—';
  if (typeof location === 'string') return location;
  if (typeof location === 'object') {
    return [location.city, location.state, location.country].filter(Boolean).join(', ') || '—';
  }
  return '—';
};

const formatDate = (value) => {
  if (!value) return '—';
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return value;
  }
  return '—';
};

const normalizeJobPost = (job = {}, index = 0) => {
  const company = job?.company;
  const companyName =
    typeof company === 'string'
      ? company
      : company?.organizationName || company?.name || company?.companyName || job?.companyName || '—';

  const rawLink = job?.link ?? job?.url ?? job?.jobUrl ?? job?.applyLink;
  const link = safeExternalUrl(rawLink);

  return {
    id: job?.id || job?._id || job?.jobId || `job-post-${index}`,
    title: toDisplayText(job?.title ?? job?.jobTitle ?? job?.role, 'Untitled role'),
    company: toDisplayText(companyName, '—'),
    type: toDisplayText(job?.type ?? job?.jobType ?? job?.employmentType ?? job?.category, '—'),
    location: formatLocation(job?.location ?? job?.jobLocation),
    mode: toDisplayText(job?.mode ?? job?.workMode ?? job?.workplaceType, '—'),
    datePosted: formatDate(job?.datePosted ?? job?.postedDate ?? job?.createdAt),
    applications: Number(job?.applications ?? job?.applicationCount ?? job?.applicantsCount ?? 0) || 0,
    interviews: Number(job?.interviews ?? job?.interviewCount ?? job?.interviewsCount ?? 0) || 0,
    status: toDisplayText(job?.status ?? job?.jobStatus, '—'),
    link,
  };
};

const normalizeJobPosts = (posts) =>
  (Array.isArray(posts) ? posts : []).map((post, index) => normalizeJobPost(post, index));

export default function JobPostsModal({ isOpen = true, onClose, hr }) {
  const [jobPosts, setJobPosts] = useState(() => normalizeJobPosts(hr?.jobPosts));
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let isMounted = true;

    async function loadPosts() {
      if (!hr) return;

      const hrKey = hr?.id || hr?.hrId || hr?._id;
      const hasEmbeddedPosts = Array.isArray(hr?.jobPosts);
      setLoadError('');
      setJobPosts(normalizeJobPosts(hr?.jobPosts));

      if (hasEmbeddedPosts && hr.jobPosts.length > 0) {
        setIsLoading(false);
        return;
      }

      if (!hrKey) {
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        const posts = await getHrJobPosts(hrKey);
        if (!isMounted) return;
        setJobPosts(normalizeJobPosts(posts));
      } catch (err) {
        if (!isMounted) return;
        console.warn('Could not fetch HR opportunities:', err?.message);
        setLoadError('Unable to load job posts right now.');
        setJobPosts([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadPosts();

    return () => {
      isMounted = false;
    };
  }, [hr]);

  const renderTableContent = () => {
    if (isLoading) {
      return (
        <tr>
          <td colSpan={10} className="py-10 text-center text-slate-400">
            <div className="flex items-center justify-center gap-2">
              <Loader2 size={16} className="animate-spin text-blue-600" />
              <span>Loading real-time opportunities...</span>
            </div>
          </td>
        </tr>
      );
    }

    if (loadError) {
      return (
        <tr>
          <td colSpan={10} className="py-8 text-center text-rose-500">
            {loadError}
          </td>
        </tr>
      );
    }

    if (jobPosts.length === 0) {
      return (
        <tr>
          <td colSpan={10} className="py-8 text-center text-slate-400">
            <Building2 size={24} className="mx-auto mb-1.5 text-slate-300" />
            No opportunities posted by this HR account yet.
          </td>
        </tr>
      );
    }

    return jobPosts.map((job) => (
      <tr key={job.id} className="hover:bg-slate-50/50 transition-colors">
        <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
          {job.title}
        </td>
        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
          <div className="flex items-center gap-2">
            <img
              src={companyLogo}
              alt={job.company}
              className="w-5 h-5 rounded object-contain shadow-2xs" loading="lazy" decoding="async" width="20" height="20" />
            <span>{job.company}</span>
          </div>
        </td>
        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
          {job.type}
        </td>
        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
          {job.location}
        </td>
        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
          {job.mode}
        </td>
        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
          {job.datePosted}
        </td>
        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
          {job.applications}
        </td>
        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
          {job.interviews}
        </td>
        <td className="py-3 px-4 whitespace-nowrap">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
              job.status === 'Active'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-slate-100 text-slate-600 border border-slate-200'
            }`}
          >
            {job.status}
          </span>
        </td>
        <td className="py-3 px-4 whitespace-nowrap">
          {job.link ? (
            <a
              href={job.link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#003996] hover:text-blue-700 hover:underline"
            >
              View post
              <ExternalLink size={12} />
            </a>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-400">
              Unavailable
            </span>
          )}
        </td>
      </tr>
    ));
  };

  if (!isOpen || !hr) return null;

  const totalPosts = jobPosts.length;
  const totalApplications = jobPosts.reduce((acc, j) => acc + (j.applications || 0), 0);
  const totalInterviews = jobPosts.reduce((acc, j) => acc + (j.interviews || 0), 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs font-['Inter',sans-serif]"
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-slate-100 min-w-0 shrink-0">
          <div className="min-w-0 flex-1">
            <h3 className="text-lg font-bold text-slate-900 tracking-tight break-words [overflow-wrap:anywhere]">
              Job Posts — {hr.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 break-words [overflow-wrap:anywhere]">
              {hr.hrId} · Opportunities posted by this HR account
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto overflow-x-hidden space-y-5 min-w-0 break-words [overflow-wrap:anywhere]">
          {/* Top 3 Stat Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs text-slate-500 font-medium">Total job posts</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{totalPosts}</p>
            </div>
            <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs text-slate-500 font-medium">Applications</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{totalApplications}</p>
            </div>
            <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4">
              <p className="text-xs text-slate-500 font-medium">Interviews</p>
              <p className="text-2xl font-bold text-slate-900 mt-1">{totalInterviews}</p>
            </div>
          </div>

          {/* Table */}
          <div className="border border-slate-200/80 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200/80 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4">Job Title</th>
                    <th className="py-3 px-4">Company</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Mode</th>
                    <th className="py-3 px-4">Date Posted</th>
                    <th className="py-3 px-4">Applications</th>
                    <th className="py-3 px-4">Interviews</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Job Post</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {renderTableContent()}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-3.5 border-t border-slate-100 bg-slate-50/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
