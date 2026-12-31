import { useState } from 'react';
import { X, Check, ExternalLink, Eye, EyeOff } from 'lucide-react';
import StatusConfirmationModal from './StatusConfirmationModal';
import { maskAadhaarNumber } from '../../../../utils/helper/governmentIdValidator';
import { safeExternalUrl } from '../../../../utils/security/safeExternalUrl';
import { getRecruiterVerificationChecklist } from '../utils/recruiterMapper';

export default function ViewRecruiterModal({
  recruiter,
  isOpen,
  onClose,
  onUpdateStatus,
  onDelete,
  onRequestConfirmation,
}) {
  const [activeSectionTab, setActiveSectionTab] = useState('all');
  const [showIdNumber, setShowIdNumber] = useState(false);
  const [localConfirmation, setLocalConfirmation] = useState({
    isOpen: false,
    actionType: 'approve',
    targetStatus: '',
    onConfirm: () => { },
  });

  if (!isOpen || !recruiter) return null;

  // 1. Personal Information (Matching Image 1)
  const personalInfoFields = [
    {
      label: 'First Name',
      value:
        recruiter.firstName ||
        recruiter.name?.split(' ')[0] ||
        '—',
    },
    {
      label: 'Last Name',
      value:
        recruiter.lastName ||
        recruiter.name?.split(' ').slice(1).join(' ') ||
        '—',
    },
    {
      label: 'Personal / Work Email',
      value: recruiter.personalEmail || recruiter.email || '—',
    },
    {
      label: 'Phone Number',
      value: recruiter.contactNo || recruiter.mobile || '—',
    },
    {
      label: 'WhatsApp Number',
      value: recruiter.whatsappNo || recruiter.mobile || '—',
    },
    {
      label: 'Designation',
      value: recruiter.designation || 'Recruiter',
    },
    {
      label: 'Employee ID',
      value:
        recruiter.employeeId ||
        `EMP-${recruiter.uniqueId?.replace(/^HSR-?/, '') || '743579'}`,
    },
    {
      label: 'LinkedIn Profile',
      value:
        recruiter.linkedinProfile ||
        recruiter.linkedInUrl ||
        'https://www.linkedin.com/in/recruiter',
      isLink: true,
    },
    {
      label: 'Work Location',
      value: recruiter.workLocation || recruiter.location || '—',
    },
  ];

  // 2. Identity Verification (Matching Image 2)
  const govIdType =
    recruiter.governmentIdType ||
    recruiter.idProofType ||
    'Aadhaar Card';
  const rawIdValue = recruiter.idNumber || '234565433456';
  const displayIdValue = govIdType.toLowerCase().includes('aadhaar')
    ? maskAadhaarNumber(rawIdValue)
    : rawIdValue;

  const identityFields = [
    {
      label: 'Government ID Type',
      value: govIdType,
    },
    {
      label: 'ID Number',
      value: displayIdValue,
      isMaskable: true,
    },
  ];

  // 3. Company Information (Matching Image 3)
  const companyInfoFields = [
    {
      label: 'Company Name',
      value: recruiter.organizationName || recruiter.company || '—',
    },
    {
      label: 'Official Company Email',
      value:
        recruiter.officialCompanyEmail ||
        recruiter.officeEmail ||
        `contact@${(recruiter.company || 'company').toLowerCase().replace(/\s+/g, '')}.com`,
    },
    {
      label: 'Company Contact Number',
      value:
        recruiter.companyContactNumber ||
        recruiter.companyContactNo ||
        '+91 22 6789 0000',
    },
    {
      label: 'Company WhatsApp',
      value:
        recruiter.companyWhatsapp ||
        recruiter.whatsappNo ||
        '+91 98765 43210',
    },
    {
      label: 'LinkedIn Company Page',
      value:
        recruiter.linkedinCompanyPage ||
        recruiter.companyLinkedin ||
        `https://www.linkedin.com/company/${(recruiter.company || 'company').toLowerCase().replace(/\s+/g, '')}`,
      isLink: true,
    },
    {
      label: 'Instagram Profile',
      value:
        recruiter.instagramProfile ||
        recruiter.instagram ||
        `https://instagram.com/${(recruiter.company || 'company').toLowerCase().replace(/\s+/g, '')}`,
      isLink: true,
    },
    {
      label: 'Company Website',
      value: recruiter.websiteUrl || recruiter.website || '—',
      isLink: true,
    },
  ];

  // 4. Business & Registration Details (Matching Image 4)
  const businessDetailsFields = [
    {
      label: 'CIN/REGISTRATION NUMBER',
      value: recruiter.registrationNumber || recruiter.cinNumber || '—',
    },
    {
      label: 'Year Founded',
      value: recruiter.yearFounded || '2018',
    },
    {
      label: 'Company Size',
      value: recruiter.companySize || '1–10 employees',
    },
    {
      label: 'Headquarters Location',
      value:
        recruiter.headquartersLocation ||
        recruiter.headquarters ||
        recruiter.location ||
        '—',
    },
    {
      label: 'Full Company Address',
      value:
        recruiter.fullCompanyAddress ||
        recruiter.fullAddress ||
        `${recruiter.headquarters || recruiter.location || 'Nesco IT Park'}, India`,
      fullWidth: true,
    },
  ];

  // 5. Account & Verification Status (Metadata from Image 5)
  const accountStatusFields = [
    { label: 'Unique ID', value: recruiter.uniqueId },
    { label: 'Account Creation Date', value: recruiter.accountCreationDate },
    { label: 'Account Status', value: recruiter.status, isStatusBadge: true },
    { label: 'Access Status', value: recruiter.accessStatus || 'Not blocked' },
    { label: 'Last Login', value: recruiter.lastLogin },
    { label: 'Profile Complete', value: recruiter.profileComplete || 'Yes' },
    { label: 'First Job Submitted', value: recruiter.firstJobSubmitted || 'Yes' },
  ];

  const allSections = [
    {
      id: 'personal',
      num: '01',
      title: 'Personal Information',
      subtitle: 'Your contact details for hiring communication',
      fields: personalInfoFields,
    },
    {
      id: 'identity',
      num: '02',
      title: 'Identity Verification',
      subtitle: 'Complete this section only if identity verification is required',
      fields: identityFields,
    },
    {
      id: 'company',
      num: '01',
      title: 'Company Information',
      subtitle: 'Official contact details and online profiles',
      fields: companyInfoFields,
    },
    {
      id: 'business',
      num: '02',
      title: 'Business & Registration Details',
      subtitle: 'Help us identify and verify your organization',
      fields: businessDetailsFields,
    },
    {
      id: 'account',
      num: '05',
      title: 'Account & Verification Status',
      subtitle: 'Recruiter account credentials and verification overview',
      fields: accountStatusFields,
    },
  ];

  const visibleSections =
    activeSectionTab === 'all'
      ? allSections
      : allSections.filter((sec) => sec.id === activeSectionTab);

  const triggerConfirmation = (actionType, onConfirm, targetStatus = '') => {
    if (onRequestConfirmation) {
      onRequestConfirmation({
        actionType,
        recruiter,
        targetStatus,
        onConfirm,
      });
    } else {
      setLocalConfirmation({
        isOpen: true,
        actionType,
        targetStatus,
        onConfirm,
      });
    }
  };

  const normStatus = (recruiter.status || '').toLowerCase();
  const isVerified = normStatus.includes('verified') || normStatus.includes('approved');
  const isRejected = normStatus.includes('rejected');
  const isBlacklisted = normStatus.includes('blacklist');
  const isBlocked = recruiter.accessStatus === 'Blocked' || recruiter.accessBlocked || isBlacklisted;
  const { canApprove } = getRecruiterVerificationChecklist(recruiter);

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px] font-['Inter',sans-serif]">
        <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-150">
          {/* HEADER */}
          <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-slate-100 bg-[#FAFBFD]">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#005DF6]/10 text-[#005DF6] flex items-center justify-center font-bold text-base border border-[#005DF6]/20 shrink-0 shadow-2xs">
                {recruiter.companyInitials ||
                  (recruiter.company || 'CO').slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">
                  {recruiter.company}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 font-medium">
                  {recruiter.name} · {recruiter.uniqueId} ·{' '}
                  <span className="font-semibold text-slate-700">
                    {recruiter.status}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* SECTION NAVIGATION PILLS */}
          <div className="px-6 py-2.5 border-b border-slate-100 bg-white flex items-center gap-2 overflow-x-auto scrollbar-none">
            {[
              { id: 'all', label: 'All Sections' },
              { id: 'personal', num: '01', label: 'Personal Info' },
              { id: 'identity', num: '02', label: 'Identity Verification' },
              { id: 'company', num: '01', label: 'Company Info' },
              { id: 'business', num: '02', label: 'Business Details' },
              { id: 'account', num: '05', label: 'Account Status' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSectionTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition whitespace-nowrap cursor-pointer flex items-center gap-1.5 active:scale-95 ${
                  activeSectionTab === tab.id
                    ? 'bg-[#005DF6] text-white shadow-2xs'
                    : 'bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                }`}
              >
                {tab.num && (
                  <span
                    className={`text-[10px] px-1 py-0.2 rounded font-bold ${
                      activeSectionTab === tab.id
                        ? 'bg-white/20 text-white'
                        : 'bg-white border border-slate-200 text-slate-500'
                    }`}
                  >
                    {tab.num}
                  </span>
                )}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* SCROLLABLE BODY */}
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
            {visibleSections.map((sec) => (
              <div key={sec.id} className="space-y-3">
                {/* SECTION TITLE & SUBTITLE (Matching Images 1-4) */}
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-md bg-blue-50 text-blue-600 font-bold text-xs flex items-center justify-center border border-blue-200/70 shrink-0">
                    {sec.num}
                  </span>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-800 leading-tight">
                      {sec.title}
                    </h3>
                    <p className="text-[11px] text-slate-400 font-normal">
                      {sec.subtitle}
                    </p>
                  </div>
                </div>

                {/* 3-COLUMN INFO TILES GRID (Matching Image 5) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {sec.fields.map((field) => (
                    <div
                      key={field.label}
                      className={`${
                        field.fullWidth
                          ? 'col-span-1 sm:col-span-2 md:col-span-3'
                          : ''
                      } bg-white border border-slate-200/80 rounded-xl px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition hover:border-slate-300`}
                    >
                      <p className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                        {field.label}
                      </p>

                      {/* Maskable ID Field with Eye Toggle */}
                      {field.isMaskable ? (
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-xs font-semibold text-slate-900 tracking-wider font-mono">
                            {showIdNumber ? field.value : '••••••••••••'}
                          </p>
                          <button
                            type="button"
                            onClick={() => setShowIdNumber(!showIdNumber)}
                            className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer transition"
                            title={showIdNumber ? 'Hide ID' : 'Show ID'}
                          >
                            {showIdNumber ? (
                              <EyeOff size={14} />
                            ) : (
                              <Eye size={14} />
                            )}
                          </button>
                        </div>
                      ) : field.isLink && field.value && field.value !== '—' ? (
                        /* Clickable Link when safe http/https, otherwise non-clickable text */
                        (() => {
                          const safeLink = safeExternalUrl(field.value);
                          return safeLink ? (
                            <a
                              href={safeLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline mt-0.5 inline-flex items-center gap-1 truncate max-w-full"
                              title={field.value}
                            >
                              <span className="truncate">{field.value}</span>
                              <ExternalLink
                                size={11}
                                className="shrink-0 opacity-70"
                              />
                            </a>
                          ) : (
                            <p className="text-xs font-semibold text-slate-900 mt-0.5 truncate" title={field.value}>
                              {field.value}
                            </p>
                          );
                        })()
                      ) : field.isStatusBadge ? (
                        /* Status Badge */
                        <div className="mt-1">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200/60 inline-block">
                            {field.value}
                          </span>
                        </div>
                      ) : (
                        /* Standard Field Value */
                        <p
                          className={`text-xs font-semibold text-slate-900 mt-0.5 ${
                            field.fullWidth
                              ? 'leading-relaxed break-words'
                              : 'truncate'
                          }`}
                          title={field.value}
                        >
                          {field.value}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* COMPANY OVERVIEW */}
            <div>
              <h4 className="text-xs font-semibold text-slate-900 mb-2">
                Company overview
              </h4>
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed">
                {recruiter.overview ||
                  `${recruiter.company || 'The company'} provides business operations, staffing and technology services to growing companies.`}
              </div>
            </div>

            {/* ADMIN REVIEW NOTES */}
            <div>
              <h4 className="text-xs font-semibold text-slate-900 mb-2">
                Admin review notes
              </h4>
              <div className="bg-[#F8FAFC] border border-slate-200/80 rounded-xl p-3.5 text-xs text-slate-700 leading-relaxed">
                {recruiter.adminNotes ||
                  'First job submitted and awaiting admin review before it can go live.'}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 font-normal">
                Approval should only be available once all required details and the first job submission have been reviewed.
              </p>
            </div>
          </div>

          {/* Footer Actions with Pill Buttons matching Reference Design */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-white border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              {/* Approve & Verify / Re-Approve Button */}
              {!isVerified && (
                <button
                  type="button"
                  disabled={!canApprove}
                  title={!canApprove ? 'Complete both recruiter and company details before approving' : undefined}
                  onClick={() => {
                    if (!canApprove) return;
                    triggerConfirmation(
                      isRejected ? 'reapprove' : 'approve',
                      () => {
                        onUpdateStatus?.(recruiter.id, 'Verified', 'Not blocked');
                      },
                      'Verified'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 bg-[#0066FF] hover:bg-blue-600 text-white font-semibold px-5 py-2 rounded-full text-xs shadow-sm transition-all cursor-pointer disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed disabled:hover:bg-slate-200"
                >
                  <Check size={14} strokeWidth={2.5} />
                  {isRejected ? 'Re-Approve' : 'Approve & Verify'}
                </button>
              )}

              {/* Reject Button */}
              {!isRejected && (
                <button
                  type="button"
                  onClick={() =>
                    triggerConfirmation(
                      'reject',
                      () => {
                        onUpdateStatus?.(recruiter.id, 'Rejected');
                      },
                      'Rejected'
                    )
                  }
                  className="border border-rose-300 text-rose-500 hover:bg-rose-50 hover:border-rose-400 px-5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
                >
                  Reject
                </button>
              )}

              {/* Block / Unblock Access Button */}
              <button
                type="button"
                onClick={() =>
                  triggerConfirmation(
                    isBlocked ? 'unblock' : 'block',
                    () => {
                      onUpdateStatus?.(
                        recruiter.id,
                        isBlacklisted && isBlocked ? 'Verified' : recruiter.status,
                        isBlocked ? 'Not blocked' : 'Blocked'
                      );
                    },
                    isBlocked ? 'Not blocked' : 'Blocked'
                  )
                }
                className="border border-amber-400 text-[#B45309] hover:bg-amber-50 hover:border-amber-500 px-5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
              >
                {isBlocked ? 'Unblock Access' : 'Block Access'}
              </button>

              {/* Blacklist Button */}
              <button
                type="button"
                onClick={() =>
                  triggerConfirmation(
                    'blacklist',
                    () => {
                      onUpdateStatus?.(recruiter.id, 'Blacklist', 'Blocked');
                    },
                    'Blacklist'
                  )
                }
                className="border border-purple-300 text-purple-600 hover:bg-purple-50 hover:border-purple-400 px-5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
              >
                Blacklist
              </button>

              {/* Delete Button */}
              <button
                type="button"
                onClick={() =>
                  triggerConfirmation('delete', () => {
                    onDelete?.(recruiter.id);
                    onClose();
                  })
                }
                className="border border-rose-300 text-rose-500 hover:bg-rose-50 hover:border-rose-400 px-5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
              >
                Delete
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="border border-slate-300 text-slate-700 hover:bg-slate-50 px-5 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>

      {/* Local Confirmation Modal Fallback */}
      {!onRequestConfirmation && (
        <StatusConfirmationModal
          isOpen={localConfirmation.isOpen}
          onClose={() =>
            setLocalConfirmation((prev) => ({ ...prev, isOpen: false }))
          }
          onConfirm={localConfirmation.onConfirm}
          actionType={localConfirmation.actionType}
          recruiter={recruiter}
          targetStatus={localConfirmation.targetStatus}
        />
      )}
    </>
  );
}

