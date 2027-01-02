import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  Clock,
  IndianRupee,
  Loader2,
  MapPin,
  UserCheck,
  Users,
} from 'lucide-react';
import { getManagerOpportunityById } from '../../services/admin/managerManagementService';
import { formatLocation, formatWorkMode } from '../../utils/helper/opportunityFormatter';
import {
  cleanText,
  formatArrayText,
  formatPackageStr,
  stripHtml,
} from '../../utils/helper/detailsDataHelper';

const STATUS_BADGE_CLASSES = {
  PUBLISHED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDING_PAYMENT: 'bg-orange-50 text-orange-700 border-orange-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  CLOSED: 'bg-slate-100 text-slate-600 border-slate-200',
};

const formatDisplayDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const formatRecruiterLabel = (recruiter) => {
  if (!recruiter || typeof recruiter !== 'object') return 'Assigned HR Recruiter';
  const name = [recruiter.firstName, recruiter.lastName].filter(Boolean).join(' ').trim();
  const hrId = String(recruiter.managedHiringHrId || '').trim();
  if (name && hrId) return `${name} (${hrId})`;
  return name || hrId || 'Assigned HR Recruiter';
};

const renderBulletSection = (heading, items) => {
  if (!items || items.length === 0) return null;
  return (
    <section className="space-y-2 min-w-0">
      <h2 className="text-sm font-bold text-slate-900">{heading}</h2>
      <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-700 min-w-0 wrap-anywhere">
        {items.map((item) => (
          <li key={item} className="min-w-0 wrap-anywhere">{item}</li>
        ))}
      </ul>
    </section>
  );
};

export default function ManagerOpportunityDetails() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const [opportunity, setOpportunity] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(() => getManagerOpportunityById(type, id))
      .then((data) => {
        if (!active) return;
        setOpportunity(data || null);
        setErrorMessage('');
      })
      .catch((err) => {
        if (!active) return;
        const serverMessage = err?.response?.data?.message;
        setErrorMessage(serverMessage || 'Unable to load opportunity details.');
        setOpportunity(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, id]);

  const handleBack = () => {
    navigate('/premium-job-manager');
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 flex items-center justify-center gap-2.5 text-slate-600 text-sm">
        <Loader2 size={18} className="animate-spin text-blue-600" />
        <span>Loading opportunity details...</span>
      </div>
    );
  }

  if (errorMessage || !opportunity) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 space-y-4">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Back to Dashboard</span>
        </button>
        <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-2">
          <h1 className="text-base font-bold text-slate-900">Opportunity Unavailable</h1>
          <p className="text-sm text-slate-600">
            {errorMessage || 'This opportunity could not be found.'}
          </p>
        </div>
      </div>
    );
  }

  const isInternship =
    String(opportunity.opportunityType || type || '').toUpperCase() === 'INTERNSHIP';
  const companyName =
    opportunity.companyId?.organizationName ||
    opportunity.companyId?.companyName ||
    opportunity.recruiterId?.companyName ||
    'HireShala Partner';
  const status = String(opportunity.status || 'UNKNOWN').toUpperCase();
  const statusBadgeClass =
    STATUS_BADGE_CLASSES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const description = stripHtml(cleanText(opportunity.aboutTheRole || opportunity.aboutRole));
  const responsibilities = formatArrayText(
    opportunity.roleResponsibilities || opportunity.rolesAndResponsibilities
  );
  const qualifications = formatArrayText(
    opportunity.preferredQualifications || opportunity.preferredQualification
  );
  const benefits = formatArrayText(opportunity.employeeBenefits || opportunity.perks);
  const skills = Array.isArray(opportunity.skills) ? opportunity.skills.filter(Boolean) : [];
  const compensation = formatPackageStr(
    opportunity.package,
    opportunity.stipend,
    opportunity.internshipType
  );
  const locationText = formatLocation(opportunity.location) || '—';
  const workModeText = formatWorkMode(opportunity.workMode) || '—';
  const durationOrExperience = isInternship
    ? opportunity.internshipDuration || '—'
    : opportunity.experience || '—';
  const deadline = isInternship ? opportunity.applicationDeadline : opportunity.applicationEndDate;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={handleBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Back to Dashboard</span>
        </button>
        <span className="text-xs font-medium text-slate-500">Read-only Manager Review</span>
      </div>

      <article className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6 min-w-0">
        <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-100 pb-5 min-w-0">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                {isInternship ? 'Internship' : 'Job'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadgeClass}`}
              >
                {status.replace(/_/g, ' ')}
              </span>
              {(opportunity.jobId || opportunity.internshipId) && (
                <span className="text-xs font-mono text-slate-500">
                  {opportunity.jobId || opportunity.internshipId}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 wrap-anywhere">
              {opportunity.title || 'Untitled Opportunity'}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 min-w-0">
              <span className="inline-flex items-center gap-1.5 font-medium min-w-0 max-w-full">
                <Building2 size={14} className="text-slate-400 shrink-0" />
                <span className="min-w-0 wrap-anywhere">{companyName}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
                <UserCheck size={14} className="text-slate-400 shrink-0" />
                <span className="min-w-0 wrap-anywhere">Posted by {formatRecruiterLabel(opportunity.recruiterId)}</span>
              </span>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50/80 border border-slate-200/70 rounded-xl p-4 text-xs min-w-0">
          <div className="flex items-center gap-2 text-slate-700 min-w-0">
            <Briefcase size={15} className="text-blue-600 shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              <strong>Work Mode:</strong> {workModeText}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 min-w-0">
            <MapPin size={15} className="text-blue-600 shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              <strong>Location:</strong> {locationText}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 min-w-0">
            <Clock size={15} className="text-blue-600 shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              <strong>{isInternship ? 'Duration' : 'Experience'}:</strong> {durationOrExperience}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 min-w-0">
            <IndianRupee size={15} className="text-blue-600 shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              <strong>{isInternship ? 'Stipend' : 'Package'}:</strong> {compensation}
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 min-w-0">
            <Users size={15} className="text-blue-600 shrink-0" />
            <span className="min-w-0 wrap-anywhere">
              <strong>Openings:</strong> {opportunity.numberOfOpenings ?? '—'}
            </span>
          </div>
          {deadline && (
            <div className="flex items-center gap-2 text-slate-700 min-w-0">
              <Calendar size={15} className="text-blue-600 shrink-0" />
              <span className="min-w-0 wrap-anywhere">
                <strong>Deadline:</strong> {formatDisplayDate(deadline)}
              </span>
            </div>
          )}
        </div>

        {(description || responsibilities.length > 0) && (
          <section className="space-y-2 min-w-0">
            <h2 className="text-sm font-bold text-slate-900">About the Role</h2>
            {description && (
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line min-w-0 wrap-anywhere">
                {description}
              </p>
            )}
            {responsibilities.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 min-w-0">
                {responsibilities.map((item, idx) => (
                  <li key={`${item}-${idx}`} className="min-w-0 wrap-anywhere">{item}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        {skills.length > 0 && (
          <section className="space-y-2 min-w-0">
            <h2 className="text-sm font-bold text-slate-900">Required Skills</h2>
            <div className="flex flex-wrap gap-2 min-w-0">
              {skills.map((skill) => (
                <span
                  key={skill}
                  className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100 max-w-full wrap-anywhere"
                >
                  {skill}
                </span>
              ))}
            </div>
          </section>
        )}

        {renderBulletSection('Preferred Qualifications & Required Skills', qualifications.length > 0 ? qualifications : skills)}
        {renderBulletSection(isInternship ? 'Perks & Benefits' : 'Employee Benefits', benefits)}
      </article>
    </div>
  );
}
