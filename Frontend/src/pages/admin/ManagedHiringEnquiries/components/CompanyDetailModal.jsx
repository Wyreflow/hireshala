import {
  X,
  Building2,
  Mail,
  Phone,
  Globe,
  MapPin,
  Clock,
  Loader2,
  Briefcase,
  Users,
} from "lucide-react";
import { STATUS_BADGE_CLASSES, STATUS_LABELS } from "../constants";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

const displayValue = (value) =>
  value === null || value === undefined || value === "" ? "—" : value;

const formatWebsiteUrl = (website) => safeExternalUrl(website) || "";

function DetailField({ label, value, children, className = "" }) {
  return (
    <div className={className}>
      <span className="text-[11px] text-slate-500 font-medium block">
        {label}
      </span>
      <div className="text-xs font-semibold text-[#0F172A] mt-1 break-words">
        {children ?? displayValue(value)}
      </div>
    </div>
  );
}

export default function CompanyDetailModal({
  isOpen,
  onClose,
  enquiry,
  isLoading = false,
  error = "",
  onRetry,
}) {
  if (!isOpen || !enquiry) return null;

  const statusLabel =
    enquiry.statusLabel ||
    STATUS_LABELS[enquiry.status] ||
    enquiry.status ||
    "Unknown";

  const companyWebsite = enquiry.companyWebsite
    ? formatWebsiteUrl(enquiry.companyWebsite)
    : "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-[#F8FAFC]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center font-bold text-base border border-[#BFDBFE] shrink-0">
              <Building2 size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[#0F172A] truncate">
                  {displayValue(enquiry.companyName)}
                </h3>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                    STATUS_BADGE_CLASSES[enquiry.status] ||
                    "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Submitted {displayValue(enquiry.enquiryDate)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close enquiry details"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {isLoading && (
            <div className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-2.5 text-xs text-blue-700 flex items-center gap-2">
              <Loader2 size={14} className="animate-spin" />
              Loading the latest enquiry details…
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-100 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              {onRetry && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="px-3 py-1 rounded-lg border border-rose-200 bg-white text-rose-700 text-[11px] font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {/* COMPANY DETAILS */}
          <section className="rounded-xl border border-slate-100 bg-white">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
              <Building2 size={14} className="text-[#2563EB]" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Company Details
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 p-4">
              <DetailField
                label="Company Name"
                value={enquiry.companyName}
              />
              <DetailField
                label="Contact Person Name"
                value={enquiry.contactPerson}
              />
              <DetailField
                label="Person Designation"
                value={enquiry.designation}
              />
              <DetailField label="Work Email">
                {enquiry.workEmail && enquiry.workEmail !== "—" ? (
                  <a
                    href={`mailto:${enquiry.workEmail}`}
                    className="text-[#2563EB] hover:underline inline-flex items-center gap-1.5"
                  >
                    <Mail size={13} className="shrink-0" />
                    {enquiry.workEmail}
                  </a>
                ) : (
                  "—"
                )}
              </DetailField>
              <DetailField label="Phone Number / WhatsApp">
                <span className="inline-flex items-center gap-1.5">
                  <Phone size={13} className="text-slate-400 shrink-0" />
                  {displayValue(enquiry.mobileNo)}
                </span>
              </DetailField>
              <DetailField label="Company Website">
                {companyWebsite ? (
                  <a
                    href={companyWebsite}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2563EB] hover:underline inline-flex items-center gap-1.5"
                  >
                    <Globe size={13} className="shrink-0" />
                    {enquiry.companyWebsite}
                  </a>
                ) : (
                  displayValue(enquiry.companyWebsite)
                )}
              </DetailField>
              <DetailField label="Company Address">
                <span className="inline-flex items-start gap-1.5 font-medium text-slate-700">
                  <MapPin size={13} className="text-slate-400 shrink-0 mt-0.5" />
                  {displayValue(enquiry.companyAddress)}
                </span>
              </DetailField>
              <DetailField label="Country" value={enquiry.country} />
            </div>
          </section>

          {/* HIRING REQUIREMENTS */}
          <section className="rounded-xl border border-slate-100 bg-white">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
              <Briefcase size={14} className="text-[#2563EB]" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Hiring Requirements
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 p-4">
              <DetailField
                label="Job Role / Position"
                value={enquiry.jobRole}
              />
              <DetailField label="Hiring Type" value={enquiry.hiringType} />
              <DetailField label="Hiring Model" value={enquiry.hiringModel} />
              <DetailField
                label="Candidate Type"
                value={enquiry.candidateType}
              />
              <DetailField
                label="Number of Openings"
                value={enquiry.openings}
              />
              <DetailField
                label="Job Location"
                value={enquiry.jobLocation}
              />
              <DetailField
                label="Experience Required"
                value={enquiry.experienceRequired}
              />
              <DetailField
                label="Salary / Stipend Range"
                value={enquiry.salaryRange}
              />
              <DetailField label="Expected Hiring Timeline">
                <span className="inline-flex items-center gap-1.5">
                  <Clock size={13} className="text-[#EA580C] shrink-0" />
                  {displayValue(enquiry.timeline)}
                </span>
              </DetailField>

              <DetailField
                label="Hiring Requirement / Job Details"
                className="sm:col-span-2"
              >
                <p className="text-xs font-normal text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {displayValue(enquiry.notes)}
                </p>
              </DetailField>
            </div>
          </section>

          {/* SUBMISSION METADATA */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-1 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Users size={12} />
              Enquiry ID: {displayValue(enquiry.id)}
            </span>
            <span>Submitted: {displayValue(enquiry.enquiryDate)}</span>
          </div>
        </div>

        {/* FOOTER */}
        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
