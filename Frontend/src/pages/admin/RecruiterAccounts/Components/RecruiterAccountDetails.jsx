import { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import {
  Check,
  ExternalLink,
  ChevronRight,
  ArrowLeft,
  Download,
  AlertCircle,
} from 'lucide-react';
import StatusConfirmationModal from './StatusConfirmationModal';
import EditRecruiterProfileModal from './modals/EditRecruiterProfileModal';
import EditCompanyDetailsModal from './modals/EditCompanyDetailsModal';
import CustomCreditPlanModal from './modals/CustomCreditPlanModal';
import { updateAdminRecruiterPlan } from '../../../../services/admin/admin-recruiter-plans';
import { announceProgramPricingChange } from '../../../../hooks/useProgramPricing';
import { safeExternalUrl } from '../../../../utils/security/safeExternalUrl';

const NOT_PROVIDED = 'Not provided';
const NOT_LOADED = '—';

/** Real value, or "Not provided" - never an invented placeholder. */
const show = (value) => {
  if (value === undefined || value === null) return NOT_PROVIDED;
  const text = String(value).trim();
  return text || NOT_PROVIDED;
};

const formatLocation = (location) => {
  if (location && typeof location === 'object') {
    return [location.city, location.state, location.country].filter(Boolean).join(', ');
  }
  return location || '';
};

const formatDate = (value) => {
  if (!value) return NOT_LOADED;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return NOT_LOADED;
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const statValue = (stats, key) => (stats ? stats[key] : NOT_LOADED);

const VERIFICATION_BY_ACCOUNT_STATUS = { approved: 'verified', rejected: 'rejected' };

const HIRED_DONE_STATUSES = new Set(['Selected', 'Joined']);

const uniqueOptions = (items, key) => [...new Set(items.map((item) => item[key]).filter(Boolean))];

const getTodayIso = () => new Date().toISOString().slice(0, 10);

const getDefaultExpiryIso = () => {
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  return date.toISOString().slice(0, 10);
};

const parseEndOfDayUtc = (dateStr) => {
  if (!dateStr) return null;
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCHours(23, 59, 59, 999);
  return date;
};

/** A link to the real address, or plain text / "Not provided" when invalid or absent. */
function LinkValue({ href, label, className }) {
  const safeHref = safeExternalUrl(href);
  if (!safeHref) {
    return (
      <p className="font-medium text-slate-700 mt-0.5 break-all">
        {typeof href === 'string' && href.trim() ? href : NOT_PROVIDED}
      </p>
    );
  }
  return (
    <a href={safeHref} target="_blank" rel="noopener noreferrer" className={className}>
      {label}
      <ExternalLink size={11} />
    </a>
  );
}

function StepMarker({ done, number }) {
  return (
    <div
      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-medium shrink-0 mt-0.5 border ${
        done
          ? 'bg-emerald-50 text-emerald-600 border-emerald-100'
          : 'bg-slate-50 text-slate-400 border-slate-200'
      }`}
    >
      {done ? <Check size={11} strokeWidth={2.5} /> : number}
    </div>
  );
}

export default function RecruiterAccountDetails({
  recruiter,
  onBack,
  onUpdateStatus,
  onAccessAction,
  onUpdateRecruiter,
  onUpdateProfile,
  onUpdateCompany,
  onUpdatePlan,
  onDelete,
}) {
  const [localConfirmation, setLocalConfirmation] = useState({
    isOpen: false,
    actionType: 'approve',
    targetStatus: '',
    onConfirm: () => { },
  });

  const [candidateTypeFilter, setCandidateTypeFilter] = useState('All types');
  const [candidateStatusFilter, setCandidateStatusFilter] = useState('All statuses');

  // 1. Edit Recruiter Profile Modal State
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    firstName: '',
    lastName: '',
    workEmail: '',
    phone: '',
    whatsapp: '',
    designation: '',
    employeeId: '',
    location: '',
    linkedinUrl: '',
  });

  // 2. Edit Company Information Modal State
  const [isEditCompanyOpen, setIsEditCompanyOpen] = useState(false);
  const [companyForm, setCompanyForm] = useState({
    company: '',
    officialEmail: '',
    contactNumber: '',
    whatsappNumber: '',
    websiteUrl: '',
    linkedinCompanyPage: '',
    instagramProfile: '',
    registrationNumber: '',
    cinNumber: '',
    yearFounded: '',
    companySize: '',
    headquarters: '',
    fullCompanyAddress: '',
  });

  // 3. Custom Credit Plan State (derived from persisted backend recruiter.plan)
  const [isEditCustomModalOpen, setIsEditCustomModalOpen] = useState(false);
  const [isSavingPlan, setIsSavingPlan] = useState(false);
  const [planError, setPlanError] = useState('');
  const [planOverride, setPlanOverride] = useState(null);

  const [customPlanForm, setCustomPlanForm] = useState(() => ({
    monthlyJobLimit: '12',
    applicationsPerJob: '100',
    visibilityDays: '45',
    planPrice: '2999',
    startDate: getTodayIso(),
    expiryDate: getDefaultExpiryIso(),
  }));

  const [nowTimestamp] = useState(() => Date.now());

  const persistedPlan =
    planOverride && planOverride.recruiterId === recruiter?.id
      ? planOverride.plan
      : recruiter?.plan || null;

  const freeDefaults = useMemo(
    () => ({
      monthlyLimit: Number(persistedPlan?.defaultFreeLimit ?? 5),
      appsPerJob: Number(persistedPlan?.defaultAppLimit ?? 50),
      visibilityDays: Number(persistedPlan?.defaultVisibilityDays ?? 30),
      planPrice: Number(persistedPlan?.defaultPlanPrice ?? 0),
      usedThisMonth: persistedPlan ? Number(persistedPlan.freeJobsUsedThisMonth || 0) : null,
    }),
    [persistedPlan]
  );

  const customPlan = useMemo(() => {
    const hasCustom = Boolean(
      persistedPlan?.hasCustomPlan || persistedPlan?.planType === 'Custom'
    );
    return {
      hasCustom,
      monthlyJobLimit:
        persistedPlan?.customFreeLimit != null ? String(persistedPlan.customFreeLimit) : '',
      applicationsPerJob:
        persistedPlan?.customAppLimitNumber != null
          ? String(persistedPlan.customAppLimitNumber)
          : '',
      appLimitType: persistedPlan?.customAppLimitType || 'Number',
      visibilityDays:
        persistedPlan?.customVisibilityDays != null
          ? String(persistedPlan.customVisibilityDays)
          : hasCustom
            ? String(freeDefaults.visibilityDays)
            : '',
      planPrice:
        persistedPlan?.customPlanPrice != null ? String(persistedPlan.customPlanPrice) : '',
      startDate: persistedPlan?.customValidFrom || '',
      expiryDate: persistedPlan?.customValidTo || '',
    };
  }, [persistedPlan, freeDefaults.visibilityDays]);

  const autoDowngrade = persistedPlan ? persistedPlan.autoDowngrade !== false : true;

  // Check if Custom Plan has expired
  const isCustomExpired = useMemo(() => {
    if (!customPlan.hasCustom) return false;
    if (persistedPlan?.customStatusText === 'Expired') return true;
    const exp = parseEndOfDayUtc(customPlan.expiryDate);
    if (!exp) return false;
    return exp.getTime() < nowTimestamp;
  }, [customPlan.hasCustom, customPlan.expiryDate, persistedPlan?.customStatusText, nowTimestamp]);

  // Calculate days left for Custom Plan
  const customDaysLeft = useMemo(() => {
    if (!customPlan.hasCustom || !customPlan.expiryDate) return null;
    const exp = parseEndOfDayUtc(customPlan.expiryDate);
    if (!exp) return null;
    const diff = exp.getTime() - nowTimestamp;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  }, [customPlan.hasCustom, customPlan.expiryDate, nowTimestamp]);

  const activePlan = useMemo(() => {
    const backendType = persistedPlan?.planType;
    if (backendType === 'Custom') {
      if (isCustomExpired && autoDowngrade) return 'free';
      return 'custom';
    }
    if (backendType === 'Disabled') {
      return 'disabled';
    }
    return 'free';
  }, [persistedPlan?.planType, isCustomExpired, autoDowngrade]);

  // Handlers for Edit Recruiter Profile
  const handleOpenEditProfile = () => {
    const parts = (recruiter?.name || '').trim().split(' ');
    setProfileForm({
      firstName: recruiter?.firstName || parts[0] || '',
      lastName: recruiter?.lastName || parts.slice(1).join(' '),
      workEmail: recruiter?.email || '',
      phone: recruiter?.mobile || '',
      whatsapp: recruiter?.whatsappNo || '',
      designation: recruiter?.designation || '',
      employeeId: recruiter?.employeeId || '',
      location: formatLocation(recruiter?.workLocation || recruiter?.location),
      linkedinUrl: recruiter?.linkedinUrl || '',
    });
    setIsEditProfileOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (onUpdateProfile && recruiter?.id) {
      const payload = {
        firstName: profileForm.firstName,
        lastName: profileForm.lastName,
        personalEmail: profileForm.workEmail,
        contactNumber: profileForm.phone,
        whatsappNumber: profileForm.whatsapp,
        designation: profileForm.designation,
        employeeId: profileForm.employeeId,
        workLocation: profileForm.location,
        linkedinUrl: profileForm.linkedinUrl,
      };
      const result = await onUpdateProfile(recruiter.id, payload);
      if (!result?.success) return;
      setIsEditProfileOpen(false);
      return;
    }

    const updated = {
      ...recruiter,
      firstName: profileForm.firstName,
      lastName: profileForm.lastName,
      name: `${profileForm.firstName} ${profileForm.lastName}`.trim(),
      email: profileForm.workEmail,
      mobile: profileForm.phone,
      whatsappNo: profileForm.whatsapp,
      designation: profileForm.designation,
      employeeId: profileForm.employeeId,
      location: profileForm.location,
      linkedinUrl: profileForm.linkedinUrl,
    };
    onUpdateRecruiter?.(updated);
    setIsEditProfileOpen(false);
  };

  // Handlers for Edit Company Information
  const handleOpenEditCompany = () => {
    setCompanyForm({
      company: recruiter?.company || '',
      officialEmail: recruiter?.officialEmail || '',
      contactNumber: recruiter?.companyContactNumber || '',
      whatsappNumber: recruiter?.companyWhatsapp || '',
      websiteUrl: recruiter?.website || '',
      linkedinCompanyPage: recruiter?.linkedinCompanyPage || '',
      instagramProfile: recruiter?.instagramProfile || '',
      registrationNumber: recruiter?.registrationNumber || '',
      cinNumber: recruiter?.cinNumber || '',
      yearFounded: recruiter?.yearFounded || '',
      companySize: recruiter?.companySize || '',
      headquarters: recruiter?.headquarters || formatLocation(recruiter?.location),
      fullCompanyAddress: recruiter?.fullAddress || '',
    });
    setIsEditCompanyOpen(true);
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    if (onUpdateCompany && recruiter?.id) {
      const payload = {
        organizationName: companyForm.company,
        officialEmail: companyForm.officialEmail,
        contactNumber: companyForm.contactNumber,
        whatsappNumber: companyForm.whatsappNumber,
        website: companyForm.websiteUrl,
        linkedin: companyForm.linkedinCompanyPage,
        instagram: companyForm.instagramProfile,
        registrationNumber: companyForm.registrationNumber,
        cinNumber: companyForm.cinNumber,
        yearFounded: companyForm.yearFounded,
        companySize: companyForm.companySize,
        headquartersLocation: companyForm.headquarters,
        fullAddress: companyForm.fullCompanyAddress,
      };
      const result = await onUpdateCompany(recruiter.id, payload);
      if (!result?.success) return;
      setIsEditCompanyOpen(false);
      return;
    }

    const updated = {
      ...recruiter,
      company: companyForm.company,
      officialEmail: companyForm.officialEmail,
      companyContactNumber: companyForm.contactNumber,
      companyWhatsapp: companyForm.whatsappNumber,
      website: companyForm.websiteUrl,
      linkedinCompanyPage: companyForm.linkedinCompanyPage,
      instagramProfile: companyForm.instagramProfile,
      registrationNumber: companyForm.registrationNumber,
      cinNumber: companyForm.cinNumber,
      yearFounded: companyForm.yearFounded,
      companySize: companyForm.companySize,
      headquarters: companyForm.headquarters,
      fullAddress: companyForm.fullCompanyAddress,
    };
    onUpdateRecruiter?.(updated);
    setIsEditCompanyOpen(false);
  };

  // Handlers for Custom Credit Plan
  const savePlan = async (payload) => {
    if (!recruiter?.id) return { success: false, message: 'Recruiter not found' };
    setPlanError('');
    setIsSavingPlan(true);

    try {
      if (onUpdatePlan) {
        const result = await onUpdatePlan(recruiter.id, payload);
        if (!result?.success) {
          const message = result?.message || 'Failed to update recruiter plan';
          setPlanError(message);
          return { success: false, message };
        }
        setPlanOverride(null);
        return result;
      }

      const res = await updateAdminRecruiterPlan(recruiter.id, payload);
      if (!res?.success) {
        const message =
          res?.fieldErrors?.[0]?.message ||
          res?.message ||
          'Failed to update recruiter plan';
        setPlanError(message);
        toast.error(message);
        return { success: false, message };
      }

      const savedPlan = res.data?.data || res.data;
      setPlanOverride({ recruiterId: recruiter.id, plan: savedPlan });
      announceProgramPricingChange();
      toast.success(
        savedPlan?.planType === 'Custom'
          ? 'Custom Credit Plan saved'
          : 'Switched to Free Plan'
      );
      return { success: true, data: savedPlan };
    } finally {
      setIsSavingPlan(false);
    }
  };

  const handleOpenEditCustomModal = () => {
    setPlanError('');
    setCustomPlanForm({
      monthlyJobLimit:
        customPlan.hasCustom && customPlan.monthlyJobLimit ? customPlan.monthlyJobLimit : '12',
      applicationsPerJob:
        customPlan.hasCustom && customPlan.applicationsPerJob
          ? customPlan.applicationsPerJob
          : '100',
      visibilityDays:
        customPlan.hasCustom && customPlan.visibilityDays
          ? customPlan.visibilityDays
          : String(freeDefaults.visibilityDays),
      planPrice:
        customPlan.hasCustom &&
        customPlan.planPrice !== '' &&
        customPlan.planPrice !== null &&
        customPlan.planPrice !== undefined
          ? String(customPlan.planPrice)
          : '2999',
      startDate: customPlan.hasCustom && customPlan.startDate ? customPlan.startDate : getTodayIso(),
      expiryDate:
        customPlan.hasCustom && customPlan.expiryDate
          ? customPlan.expiryDate
          : getDefaultExpiryIso(),
    });
    setIsEditCustomModalOpen(true);
  };

  const handleSaveCustomPlan = async (e) => {
    e.preventDefault();
    setPlanError('');

    const monthlyLimit = Number.parseInt(customPlanForm.monthlyJobLimit, 10);
    const appsPerJob = Number.parseInt(customPlanForm.applicationsPerJob, 10);
    const visibilityDays = Number.parseInt(customPlanForm.visibilityDays, 10);
    const planPrice = Number(customPlanForm.planPrice);

    if (!Number.isInteger(monthlyLimit) || monthlyLimit < 1) {
      setPlanError('Monthly job post limit must be at least 1.');
      return;
    }
    if (!Number.isInteger(appsPerJob) || appsPerJob < 1) {
      setPlanError('Applications per job must be at least 1.');
      return;
    }
    if (!Number.isInteger(visibilityDays) || visibilityDays < 1) {
      setPlanError('Website visibility days must be at least 1.');
      return;
    }
    if (Number.isNaN(planPrice) || planPrice < 0) {
      setPlanError('Plan price must be 0 or greater.');
      return;
    }
    if (!customPlanForm.startDate || !customPlanForm.expiryDate) {
      setPlanError('Please select both Plan Start Date and Plan Expiry Date.');
      return;
    }
    if (customPlanForm.expiryDate < customPlanForm.startDate) {
      setPlanError('Plan Expiry Date must be on or after the Plan Start Date.');
      return;
    }

    const result = await savePlan({
      planType: 'Custom',
      customFreeLimit: monthlyLimit,
      customAppLimitType: 'Number',
      customAppLimitNumber: appsPerJob,
      customVisibilityDays: visibilityDays,
      customPlanPrice: planPrice,
      customValidFrom: customPlanForm.startDate,
      customValidTo: customPlanForm.expiryDate,
      customStatus: 'Active',
      autoDowngrade,
    });

    if (result?.success) {
      setIsEditCustomModalOpen(false);
    }
  };

  const handleResetToFree = async () => {
    await savePlan({
      planType: 'Default',
      autoDowngrade,
    });
  };

  const handleToggleAutoDowngrade = async (nextValue) => {
    const backendPlanType = persistedPlan?.planType || 'Default';
    if (backendPlanType === 'Custom' && customPlan.startDate && customPlan.expiryDate) {
      await savePlan({
        planType: 'Custom',
        customFreeLimit: Number(customPlan.monthlyJobLimit || 10),
        customAppLimitType: customPlan.appLimitType || 'Number',
        ...(customPlan.appLimitType !== 'Unlimited'
          ? { customAppLimitNumber: Number(customPlan.applicationsPerJob || 100) }
          : {}),
        ...(customPlan.visibilityDays
          ? { customVisibilityDays: Number(customPlan.visibilityDays) }
          : {}),
        ...(customPlan.planPrice !== '' && customPlan.planPrice != null
          ? { customPlanPrice: Number(customPlan.planPrice) }
          : {}),
        customValidFrom: customPlan.startDate,
        customValidTo: customPlan.expiryDate,
        customStatus: persistedPlan?.customStatus || 'Active',
        autoDowngrade: nextValue,
      });
      return;
    }

    await savePlan({
      planType: backendPlanType === 'Custom' ? 'Default' : backendPlanType,
      autoDowngrade: nextValue,
    });
  };

  if (!recruiter) return null;

  // Status checks
  const isBlacklisted =
    recruiter.accessState === 'blacklisted' || (recruiter.status || '').toLowerCase().includes('blacklist');
  // A blacklisted recruiter is listed as "Blacklist", so the verification badges
  // come from the account status that was saved before.
  const normStatus = isBlacklisted
    ? VERIFICATION_BY_ACCOUNT_STATUS[recruiter.accountStatus] || 'pending'
    : (recruiter.status || '').toLowerCase();
  const isVerified = normStatus.includes('verified') || normStatus.includes('approved');
  const isRejected = normStatus.includes('rejected');
  const isBlocked = recruiter.accessStatus === 'Blocked' || recruiter.accessBlocked || isBlacklisted;
  const accessBadge = (() => {
    if (isBlacklisted) {
      return { label: 'Blacklisted Account', classes: 'bg-purple-50 text-purple-700 border border-purple-200' };
    }
    if (isBlocked) {
      return { label: 'Blocked Account', classes: 'bg-rose-50 text-rose-700 border border-rose-200' };
    }
    return { label: 'Active Account', classes: 'bg-emerald-50 text-emerald-700 border border-emerald-200' };
  })();

  const triggerConfirmation = (actionType, onConfirm, targetStatus = '') => {
    setLocalConfirmation({
      isOpen: true,
      actionType,
      targetStatus,
      onConfirm,
    });
  };

  // Real hired candidates for this recruiter (loaded with the page)
  const hiredCandidates = recruiter.hiredCandidates || [];
  const candidateTypes = uniqueOptions(hiredCandidates, 'type');
  const candidateStatuses = uniqueOptions(hiredCandidates, 'status');
  const hiredEmptyMessage = (() => {
    if (recruiter.overviewFailed) return 'Could not load hired candidates';
    if (!recruiter.overviewLoaded) return 'Loading hired candidates...';
    return 'No hired candidates yet';
  })();

  const filteredCandidates = hiredCandidates.filter((c) => {
    if (candidateTypeFilter !== 'All types' && c.type !== candidateTypeFilter) return false;
    if (candidateStatusFilter !== 'All statuses' && c.status !== candidateStatusFilter) return false;
    return true;
  });

  // Export CSV for hired candidates
  const handleExportCandidates = () => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      ['Candidate Name,Email,Candidate ID,Opportunity,Type,Selected Date,Joining Date,Status']
        .concat(
          filteredCandidates.map(
            (c) =>
              `"${c.name}","${c.email}","${c.candidateId}","${c.role}","${c.type}","${formatDate(c.selectedDate)}","${formatDate(c.joiningDate)}","${c.status}"`
          )
        )
        .join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `hired_candidates_${recruiter.uniqueId || 'recruiter'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Profile Verification steps reflect what the recruiter really submitted
  const recruiterInfoDone = Boolean(recruiter.name && (recruiter.mobile || recruiter.email));
  const companyInfoDone = Boolean(
    recruiter.company && (recruiter.officialEmail || recruiter.website || recruiter.fullAddress)
  );

  // Avatar Initials
  const getInitials = (name) => {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="space-y-3.5 pb-10 font-['Inter',sans-serif]">
      {/* Breadcrumb & Navigation */}
      <div className="flex items-center gap-1.5 text-xs text-slate-400 font-normal">

        <button
          type="button"
          onClick={onBack}
          className="hover:text-blue-600 transition-colors font-normal text-slate-500 cursor-pointer"
        >
          Recruiter Account Status
        </button>
        <ChevronRight size={13} className="text-slate-300" />
      </div>

      {/* Page Header with Pill Action Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 bg-white p-4 rounded-xl border border-slate-200/70 shadow-none">
        <div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              title="Back to Recruiter List"
            >
              <ArrowLeft size={16} />
            </button>
            <h1 className="text-lg font-semibold text-slate-800 tracking-tight">
              Recruiter Account Details
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-0.5 pl-6 font-normal">
            Manage recruiter information, company profile, posting limits and hiring activity.
          </p>
        </div>

        {/* Pill Action Buttons matching Reference */}
        <div className="flex flex-wrap items-center gap-2 pl-6 lg:pl-0">
          {/* Approve / Re-Approve Button:
              - If already approved (isVerified) -> DO NOT SHOW
              - If rejected (isRejected) -> show 'Re-Approve'
              - Otherwise -> show 'Approve & Verify' */}
          {!isVerified && (
            <button
              type="button"
              onClick={() =>
                triggerConfirmation(
                  isRejected ? 'reapprove' : 'approve',
                  () => {
                    onUpdateStatus?.(recruiter.id, 'Verified', 'Not blocked');
                  },
                  'Verified'
                )
              }
              className="inline-flex items-center gap-1.5 bg-[#0066FF] hover:bg-blue-600 text-white text-xs font-medium px-4 py-1.5 rounded-full transition-all cursor-pointer shadow-none"
            >
              <Check size={13} strokeWidth={2.2} />
              {isRejected ? 'Re-Approve' : 'Approve & Verify'}
            </button>
          )}

          {/* Reject Button:
              - If already rejected -> DO NOT SHOW (Re-Approve is shown instead)
              - Otherwise -> show 'Reject' */}
          {!isRejected && (
            <button
              type="button"
              onClick={() =>
                triggerConfirmation(
                  'reject',
                  (reason) => {
                    onUpdateStatus?.(recruiter.id, 'Rejected', undefined, reason);
                  },
                  'Rejected'
                )
              }
              className="inline-flex items-center justify-center border border-rose-300 text-rose-500 hover:bg-rose-50/60 text-xs font-normal px-4 py-1.5 rounded-full transition-all cursor-pointer bg-white"
            >
              Reject
            </button>
          )}

          {/* Block / Unblock Access Button:
              - If blacklisted -> show 'Remove from Blacklist'
              - If blocked -> show 'Unblock Access'
              - Otherwise -> show 'Block Access' */}
          <button
            type="button"
            onClick={() => {
              const action = isBlacklisted ? 'unblacklist' : isBlocked ? 'unblock' : 'block';
              triggerConfirmation(
                action,
                (reason) => {
                  onAccessAction?.(recruiter.id, action, reason);
                },
                action === 'block' ? 'Blocked' : 'Not blocked'
              );
            }}
            className="inline-flex items-center justify-center border border-amber-300 text-[#B45309] hover:bg-amber-50/60 text-xs font-normal px-4 py-1.5 rounded-full transition-all cursor-pointer bg-white"
          >
            {isBlacklisted ? 'Remove from Blacklist' : isBlocked ? 'Unblock Access' : 'Block Access'}
          </button>

          {/* Blacklist Button (a blacklisted account is removed with the button above) */}
          {!isBlacklisted && (
            <button
              type="button"
              onClick={() =>
                triggerConfirmation(
                  'blacklist',
                  (reason) => {
                    onAccessAction?.(recruiter.id, 'blacklist', reason);
                  },
                  'Blacklist'
                )
              }
              className="inline-flex items-center justify-center border border-purple-300 text-purple-600 hover:bg-purple-50/60 text-xs font-normal px-4 py-1.5 rounded-full transition-all cursor-pointer bg-white"
            >
              Blacklist
            </button>
          )}

          {/* Delete Button */}
          <button
            type="button"
            onClick={() =>
              triggerConfirmation('delete', async (reason) => {
                const deleted = await onDelete?.(recruiter.id, reason);
                if (deleted) onBack?.();
              })
            }
            className="inline-flex items-center justify-center border border-rose-300 text-rose-500 hover:bg-rose-50/60 text-xs font-normal px-4 py-1.5 rounded-full transition-all cursor-pointer bg-white"
          >
            Delete
          </button>
        </div>
      </div>

     
     

      {/* 5 Stats Metrics Cards Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-none">
          <p className="text-[11px] font-normal text-slate-400">Total Applications Received</p>
          <p className="text-xl font-semibold text-slate-800 mt-0.5">{statValue(recruiter.stats, 'totalApplications')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5 font-normal">All job posts combined</p>
        </div>
        <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-none">
          <p className="text-[11px] font-normal text-slate-400">Total Hired Candidates</p>
          <p className="text-xl font-semibold text-slate-800 mt-0.5">{statValue(recruiter.stats, 'totalHired')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5 font-normal">Selected / joining</p>
        </div>
        <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-none">
          <p className="text-[11px] font-normal text-slate-400">Total Posts</p>
          <p className="text-xl font-semibold text-slate-800 mt-0.5">{statValue(recruiter.stats, 'totalPosts')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5 font-normal">Jobs and internships</p>
        </div>
        <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-none">
          <p className="text-[11px] font-normal text-slate-400">Free Posts</p>
          <p className="text-xl font-semibold text-slate-800 mt-0.5">{statValue(recruiter.stats, 'freePosts')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5 font-normal">Published using Free Plan</p>
        </div>
        <div className="bg-white border border-slate-200/70 rounded-xl p-3 shadow-none">
          <p className="text-[11px] font-normal text-slate-400">Paid Posts</p>
          <p className="text-xl font-semibold text-slate-800 mt-0.5">{statValue(recruiter.stats, 'paidPosts')}</p>
          <p className="text-[10px] text-slate-400 mt-0.5 font-normal">Premium posts</p>
        </div>
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-3.5">
          {/* 1. Recruiter Information Card */}
          <div className="bg-white border border-slate-200/70 rounded-xl p-4 shadow-none">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Recruiter Information</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-normal">Personal details and professional account</p>
              </div>
              <button
                type="button"
                onClick={handleOpenEditProfile}
                className="px-2.5 py-1 text-xs font-normal text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Edit Details
              </button>
            </div>

            
            <div className="flex items-center gap-3 py-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 font-semibold text-sm flex items-center justify-center shrink-0 border border-blue-100">
                {getInitials(recruiter.name)}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-800 leading-tight">
                  {show(recruiter.name)}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5 font-normal">
                  {[recruiter.designation, recruiter.company].filter(Boolean).join(' · ') || NOT_PROVIDED}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5 font-normal">{show(recruiter.email)}</p>
                <div className="flex items-center gap-2 mt-1.5">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-normal ${isVerified
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : isRejected
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                  >
                    {isVerified ? 'Verified Account' : isRejected ? 'Rejected' : 'Verification Under Review'}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-normal ${accessBadge.classes}`}
                  >
                    {accessBadge.label}
                  </span>
                </div>
                {isBlocked && recruiter.accessReason && (
                  <p className="text-[11px] text-slate-500 mt-1.5 font-normal">
                    Reason: {recruiter.accessReason}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-1 pt-3 border-t border-slate-100">
              <h5 className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-2">
                Personal and Work Details
              </h5>
              <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs">
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Unique ID</p>
                  <p className="font-medium text-slate-700 mt-0.5">{show(recruiter.uniqueId)}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Account Type</p>
                  <p className="font-medium text-slate-700 mt-0.5 capitalize">
                    {recruiter.accountType ? `${recruiter.accountType} recruiter` : 'Recruiter'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">First Name</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {show(recruiter.firstName || recruiter.name?.split(' ')[0])}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Last Name</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {show(recruiter.lastName || recruiter.name?.split(' ').slice(1).join(' '))}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Personal / Work Email</p>
                  <p className="font-medium text-slate-700 mt-0.5 truncate" title={recruiter.personalEmail || recruiter.email}>
                    {show(recruiter.personalEmail || recruiter.email)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Login Email</p>
                  <p className="font-medium text-slate-700 mt-0.5 truncate" title={recruiter.loginEmail}>
                    {show(recruiter.loginEmail)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Phone Number</p>
                  <p className="font-medium text-slate-700 mt-0.5">{show(recruiter.mobile)}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">WhatsApp Number</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {show(recruiter.whatsappNo)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Designation</p>
                  <p className="font-medium text-slate-700 mt-0.5">{show(recruiter.designation)}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Employee ID</p>
                  <p className="font-medium text-slate-700 mt-0.5">{show(recruiter.employeeId)}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Work Location</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {show(formatLocation(recruiter.workLocation || recruiter.location))}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">Joined</p>
                  <p className="font-medium text-slate-700 mt-0.5">
                    {formatDate(recruiter.accountCreationDate)}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-slate-400 text-[11px] font-normal">LinkedIn Profile</p>
                  <LinkValue
                    href={recruiter.linkedinUrl}
                    label="Open LinkedIn profile"
                    className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline mt-0.5 text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Sub-header: Identity Verification */}
            <div className="mt-3 pt-3 border-t border-slate-100">
              <h5 className="text-[10px] font-medium text-slate-400 uppercase tracking-wider mb-2">
                Identity Verification · Restricted Access
              </h5>
              <div className="grid grid-cols-2 gap-y-2 text-xs">
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">ID Proof Type</p>
                  <p className="font-medium text-slate-700 mt-0.5">{recruiter.idProofType || 'Not provided'}</p>
                </div>
                <div>
                  <p className="text-slate-400 text-[11px] font-normal">ID Number</p>
                  <p className="font-medium text-slate-700 mt-0.5">{recruiter.idNumber || 'Not provided'}</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 font-normal">
                Mask government ID information and restrict access to authorized verification staff only.
              </p>
            </div>
          </div>

          {/* 2. Company Information Card */}
          <div className="bg-white border border-slate-200/70 rounded-xl p-4 shadow-none">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Company Information</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-normal">
                  Organization details and official contact information
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenEditCompany}
                className="px-2.5 py-1 text-xs font-normal text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Edit Company
              </button>
            </div>

            {/* Company Header */}
            <div className="flex items-center gap-3 py-3">
              <div className="w-9 h-9 rounded-xl bg-blue-50/70 text-blue-600 border border-blue-100 font-semibold text-sm flex items-center justify-center shrink-0">
                {recruiter.companyInitials || recruiter.company?.[0]?.toUpperCase() || '?'}
              </div>
              <div>
                <h4 className="text-sm font-semibold text-slate-800 leading-tight">
                  {show(recruiter.company)}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5 font-normal">Registered organization</p>
              </div>
            </div>

            {/* Company Details Grid */}
            <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs pt-2 border-t border-slate-100">
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Company Name</p>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <p className="font-medium text-slate-700">{show(recruiter.company)}</p>
                  {recruiter.company && typeof recruiter.isCompanyListed === 'boolean' && (
                    <span
                      title={
                        recruiter.isCompanyListed
                          ? 'Listed in Partner Companies'
                          : 'Not listed in Partner Companies'
                      }
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                        recruiter.isCompanyListed
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                          : 'bg-amber-50 text-amber-700 border-amber-200/80'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          recruiter.isCompanyListed ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      {recruiter.isCompanyListed ? 'Listed' : 'Not Listed'}
                    </span>
                  )}
                </div>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Official Email</p>
                <p className="font-medium text-slate-700 mt-0.5 truncate">{show(recruiter.officialEmail)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Contact Number</p>
                <p className="font-medium text-slate-700 mt-0.5">{show(recruiter.companyContactNumber)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">WhatsApp Number</p>
                <p className="font-medium text-slate-700 mt-0.5">
                  {show(recruiter.companyWhatsapp)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Website</p>
                <LinkValue
                  href={recruiter.website}
                  label="Visit website"
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline mt-0.5"
                />
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">LinkedIn Company Page</p>
                <LinkValue
                  href={recruiter.linkedinCompanyPage}
                  label="Open company page"
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline mt-0.5"
                />
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Instagram Profile</p>
                <p className="font-medium text-slate-700 mt-0.5">{show(recruiter.instagramProfile)}</p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Registration Number</p>
                <p className="font-medium text-slate-700 mt-0.5">
                  {show(recruiter.registrationNumber)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">CIN Number</p>
                <p className="font-medium text-slate-700 mt-0.5">
                  {show(recruiter.cinNumber)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Year Founded</p>
                <p className="font-medium text-slate-700 mt-0.5">
                  {show(recruiter.yearFounded)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Company Size</p>
                <p className="font-medium text-slate-700 mt-0.5">
                  {show(recruiter.companySize)}
                </p>
              </div>
              <div>
                <p className="text-slate-400 text-[11px] font-normal">Headquarters / Work Mode</p>
                <p className="font-medium text-slate-700 mt-0.5">
                  {show(recruiter.headquarters || formatLocation(recruiter.location))}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-slate-400 text-[11px] font-normal">Full Company Address</p>
                <p className="font-medium text-slate-700 mt-0.5 break-all">
                  {show(recruiter.fullAddress)}
                </p>
              </div>
            </div>
          </div>

          {/* 3. Hired Candidates Table Card */}
          <div className="bg-white border border-slate-200/70 rounded-xl p-4 shadow-none">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Hired Candidates</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-normal">Candidate selection and joining tracker</p>
              </div>

              {/* Filters & Export */}
              <div className="flex items-center gap-2">
                <select
                  value={candidateTypeFilter}
                  onChange={(e) => setCandidateTypeFilter(e.target.value)}
                  className="px-2 py-1 text-xs border border-slate-200 rounded-lg text-slate-600 bg-white hover:bg-slate-50 cursor-pointer outline-none font-normal"
                >
                  <option value="All types">All types</option>
                  {candidateTypes.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
                <select
                  value={candidateStatusFilter}
                  onChange={(e) => setCandidateStatusFilter(e.target.value)}
                  className="px-2 py-1 text-xs border border-slate-200 rounded-lg text-slate-600 bg-white hover:bg-slate-50 cursor-pointer outline-none font-normal"
                >
                  <option value="All statuses">All statuses</option>
                  {candidateStatuses.map((status) => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleExportCandidates}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-normal text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Download size={11} className="text-slate-400" />
                  Export CSV
                </button>
              </div>
            </div>

            {/* Candidates Table */}
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] text-slate-400 font-normal">
                    <th className="py-2.5 font-normal">Candidate</th>
                    <th className="py-2.5 font-normal">Candidate ID</th>
                    <th className="py-2.5 font-normal">Opportunity</th>
                    <th className="py-2.5 font-normal">Selected Date</th>
                    <th className="py-2.5 font-normal">Joining Date</th>
                    <th className="py-2.5 font-normal">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100/70">
                  {filteredCandidates.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-xs text-slate-400 font-normal">
                        {hiredCandidates.length === 0 ? hiredEmptyMessage : 'No candidates match these filters'}
                      </td>
                    </tr>
                  )}
                  {filteredCandidates.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-2.5">
                        <p className="font-medium text-slate-800 leading-tight">{c.name}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5 font-normal">{c.email}</p>
                      </td>
                      <td className="py-2.5 font-normal text-slate-600">{c.candidateId}</td>
                      <td className="py-2.5">
                        <p className="font-normal text-slate-700">{c.role}</p>
                        <p className="text-[10px] text-slate-400">{c.type}</p>
                      </td>
                      <td className="py-2.5 text-slate-500 font-normal">{formatDate(c.selectedDate)}</td>
                      <td className="py-2.5 text-slate-500 font-normal">{formatDate(c.joiningDate)}</td>
                      <td className="py-2.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-normal ${HIRED_DONE_STATUSES.has(c.status)
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                        >
                          {c.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-2 text-[11px] text-slate-400 font-normal">
              Showing {filteredCandidates.length} of {hiredCandidates.length} candidates
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-3.5">
          {/* 4. Profile Verification Card */}
          <div className="bg-white border border-slate-200/70 rounded-xl p-4 shadow-none">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Profile Verification</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 font-normal">Review submitted recruiter information</p>
              </div>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-normal ${isVerified
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : isRejected
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                  }`}
              >
                {isVerified ? 'Verified' : isRejected ? 'Rejected' : 'Under Review'}
              </span>
            </div>

            {/* Steps Checklist */}
            <div className="space-y-3 py-3 text-xs">
              <div className="flex items-start gap-2.5">
                <StepMarker done={recruiterInfoDone} number="1" />
                <div>
                  <p className="font-medium text-slate-700">Recruiter Information</p>
                  <p className="text-[11px] text-slate-400 font-normal">
                    {recruiterInfoDone ? 'Personal details submitted' : 'Personal details missing'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <StepMarker done={companyInfoDone} number="2" />
                <div>
                  <p className="font-medium text-slate-700">Company Information</p>
                  <p className="text-[11px] text-slate-400 font-normal">
                    {companyInfoDone ? 'Organization details submitted' : 'Organization details missing'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <div
                  className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-medium shrink-0 mt-0.5 ${isVerified
                    ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                    : isRejected
                      ? 'bg-rose-50 text-rose-600 border border-rose-100'
                      : 'bg-amber-50 text-amber-700 border border-amber-100'
                    }`}
                >
                  {isVerified ? <Check size={11} strokeWidth={2.5} /> : '3'}
                </div>
                <div>
                  <p className="font-medium text-slate-700">Verification Review</p>
                  <p className="text-[11px] text-slate-400 font-normal">
                    {isVerified
                      ? 'Approved & verified by admin'
                      : isRejected
                        ? 'Rejected by admin'
                        : 'Waiting for admin decision'}
                  </p>
                </div>
              </div>
            </div>

            {/* Action Buttons in Profile Verification */}
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
              {!isVerified && (
                <button
                  type="button"
                  onClick={() =>
                    triggerConfirmation(
                      isRejected ? 'reapprove' : 'approve',
                      () => {
                        onUpdateStatus?.(recruiter.id, 'Verified', 'Not blocked');
                      },
                      'Verified'
                    )
                  }
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0066FF] hover:bg-blue-600 rounded-lg transition-colors cursor-pointer"
                >
                  {isRejected ? 'Re-Approve' : 'Approve'}
                </button>
              )}

              {!isRejected && (
                <button
                  type="button"
                  onClick={() =>
                    triggerConfirmation(
                      'reject',
                      (reason) => {
                        onUpdateStatus?.(recruiter.id, 'Rejected', undefined, reason);
                      },
                      'Rejected'
                    )
                  }
                  className="px-3.5 py-1.5 text-xs font-normal text-rose-600 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                >
                  Reject
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  triggerConfirmation(
                    'markPending',
                    () => {
                      onUpdateStatus?.(recruiter.id, 'Pending Verification');
                    },
                    'Pending Verification'
                  )
                }
                className="px-3 py-1.5 text-xs font-normal text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                Mark Pending
              </button>
            </div>
          </div>

          {/* 5. Active Plan Limits Card (Dynamic Free / Custom / Disabled) */}
          <div className="bg-white border border-slate-200/70 rounded-xl p-4 shadow-none">
            <div className="flex items-center justify-between mb-2">
              <h5 className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">
                {activePlan === 'custom'
                  ? 'Custom Plan Limits'
                  : activePlan === 'disabled'
                    ? 'Free Jobs Disabled'
                    : 'Default Free Plan Limits'}
              </h5>
              <span
                className={`px-2 py-0.5 text-[10px] font-medium rounded-full border ${
                  activePlan === 'custom'
                    ? 'bg-blue-50 text-blue-600 border-blue-200'
                    : activePlan === 'disabled'
                      ? 'bg-rose-50 text-rose-600 border-rose-200'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {activePlan === 'custom'
                  ? 'Custom Plan'
                  : activePlan === 'disabled'
                    ? 'Disabled'
                    : 'Free Plan'}
              </span>
            </div>

            {activePlan === 'custom' ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Monthly job post limit</span>
                  <span className="font-medium text-slate-700">
                    {customPlan.monthlyJobLimit ? `${customPlan.monthlyJobLimit} posts` : '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Applications per post</span>
                  <span className="font-medium text-slate-700">
                    {customPlan.appLimitType === 'Unlimited'
                      ? 'Unlimited'
                      : customPlan.applicationsPerJob
                        ? `${customPlan.applicationsPerJob} applications`
                        : '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Website visibility</span>
                  <span className="font-medium text-slate-700">
                    {customPlan.visibilityDays ? `${customPlan.visibilityDays} days` : '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Plan cost</span>
                  <span className="font-medium text-slate-700">
                    {customPlan.planPrice !== '' &&
                    customPlan.planPrice !== null &&
                    customPlan.planPrice !== undefined
                      ? `₹${Number(customPlan.planPrice).toLocaleString('en-IN')}`
                      : 'Custom'}
                  </span>
                </div>
                {customPlan.expiryDate && (
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-normal">Expiry date</span>
                    <span
                      className={`font-medium ${
                        isCustomExpired ? 'text-rose-600' : 'text-slate-700'
                      }`}
                    >
                      {customPlan.expiryDate}
                    </span>
                  </div>
                )}
              </div>
            ) : activePlan === 'disabled' ? (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Monthly job post limit</span>
                  <span className="font-medium text-rose-600">0 posts (Disabled)</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Applications per post</span>
                  <span className="font-medium text-slate-700">—</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Website visibility</span>
                  <span className="font-medium text-slate-700">—</span>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Monthly job post limit</span>
                  <span className="font-medium text-slate-700">{freeDefaults.monthlyLimit} posts</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Applications per post</span>
                  <span className="font-medium text-slate-700">{freeDefaults.appsPerJob} applications</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Website visibility</span>
                  <span className="font-medium text-slate-700">{freeDefaults.visibilityDays} days</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-400 font-normal">Plan cost</span>
                  <span className="font-medium text-slate-700">
                    ₹{Number(freeDefaults.planPrice || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-400 mt-2.5 pt-2.5 border-t border-slate-100 font-normal">
              {activePlan === 'custom'
                ? 'Active custom plan limits. Manage plans centrally in Recruiter Plan Management.'
                : 'Read-only defaults. Manage these limits centrally in Pricing Controls.'}
            </p>
          </div>

          {/* 8. Account Details Card */}
          <div className="bg-white border border-slate-200/70 rounded-xl p-4 shadow-none">
            <div className="pb-2.5 border-b border-slate-100">
              <h3 className="text-sm font-semibold text-slate-800">Account Details</h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-normal">HireShala account and access status</p>
            </div>

            <div className="space-y-2 text-xs pt-2.5">
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px] font-normal">Unique ID</span>
                <span className="font-medium text-slate-700">{recruiter.uniqueId || 'HSR001'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px] font-normal">Account Type</span>
                <span className="font-medium text-slate-700">Recruiter</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px] font-normal">Login Email</span>
                <span className="font-medium text-slate-700 truncate max-w-[180px]">{recruiter.email || 'callmemisskajal@gmail.com'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px] font-normal">Account Status</span>
                <span className={`font-medium ${isBlocked ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {isBlocked ? 'Blocked' : 'Active'}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px] font-normal">Profile Status</span>
                <span className="font-medium text-slate-700">{recruiter.status || 'Verification Pending'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400 text-[11px] font-normal">Last Login</span>
                <span className="font-medium text-slate-700">{recruiter.lastLogin || '28 Oct 2026, 11:15'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      <StatusConfirmationModal
        isOpen={localConfirmation.isOpen}
        onClose={() => setLocalConfirmation((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={localConfirmation.onConfirm}
        actionType={localConfirmation.actionType}
        recruiter={recruiter}
        targetStatus={localConfirmation.targetStatus}
      />

      {/* Edit Recruiter Profile Modal */}
      <EditRecruiterProfileModal
        isOpen={isEditProfileOpen}
        onClose={() => setIsEditProfileOpen(false)}
        profileForm={profileForm}
        setProfileForm={setProfileForm}
        onSave={handleSaveProfile}
      />

      {/* Edit Company Information Modal */}
      <EditCompanyDetailsModal
        isOpen={isEditCompanyOpen}
        onClose={() => setIsEditCompanyOpen(false)}
        companyForm={companyForm}
        setCompanyForm={setCompanyForm}
        onSave={handleSaveCompany}
      />

      {/* Custom Credit Plan Modal */}
      <CustomCreditPlanModal
        isOpen={isEditCustomModalOpen}
        onClose={() => {
          setPlanError('');
          setIsEditCustomModalOpen(false);
        }}
        customPlanForm={customPlanForm}
        setCustomPlanForm={setCustomPlanForm}
        onSave={handleSaveCustomPlan}
        isSaving={isSavingPlan}
        errorMessage={planError}
      />
    </div>
  );
}
