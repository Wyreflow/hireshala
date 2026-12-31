import { useState, useEffect, lazy, Suspense } from "react";
import { sanitizeHtml } from "../../../../../utils/helper/sanitizeHtml";
import {
  BadgeCheck,
  MapPin,
  Calendar,
  Clock,
  ArrowRight,
  ArrowLeft,
  Share2,
  Briefcase,
  FileText,
  Check,
  Gift,
  Sparkles,
  Info,
  CalendarDays,
  Banknote,
  Timer,
  Users,
  Compass,
  CheckCircle2,
  Crown,
  Loader2,
} from "lucide-react";
import LogoAvatar from "./LogoAvatar";
import { safeExternalUrl } from "../../../../../utils/security/safeExternalUrl";
import PremiumOpportunityBanner from "../../../../../components/cards/OpportunityCard/PremiumOpportunityBanner";

const ShareApplyModal = lazy(() =>
  import("../../../../../components/Common_ui/Modal/ShareApplyModal"),
);
const ConfirmManagedHiringModal = lazy(() =>
  import("../../../../../components/Common_ui/Modal/ConfirmManagedHiringModal"),
);
import { Link, useNavigate, useLocation } from "react-router-dom";
import { getCandidateApplications } from "../../../../../services/candidate/applicationServices";
import {
  isDeadlineExpired,
  formatLocation,
  isManagedOpportunity,
  isJobOpportunity,
  formatStipendOrSalary,
} from "../../../../../utils/helper/opportunityFormatter";
import { formatPostedTime } from "../../../../../utils/helper/formatPostedTime";
import usePremiumOpportunityPrice from "../../../../../hooks/usePremiumOpportunityPrice";
import useCooldownClock from "../../../../../hooks/useCooldownClock";
import {
  evaluatePremiumReapplyState,
  formatReapplyCooldownLabel,
  formatReapplyCooldownShortUnit,
  getCooldownUnlockTimestampMs,
} from "../../../../../utils/helper/reapplyCooldown";

const formatSingleWorkModeDisplay = (mode) => {
  if (!mode) return "";
  const trimmed = String(mode).trim();
  const m = trimmed.toUpperCase();
  if (m === "REMOTE") return "Remote";
  if (m === "HYBRID") return "Hybrid";
  if (m === "OPEN_TO_ALL" || trimmed === "Open to all") return "Open to all";
  if (
    m === "ONSITE" ||
    m === "ON-SITE" ||
    m === "ON_SITE" ||
    m === "WORK_FROM_OFFICE" ||
    m.includes("OFFICE") ||
    trimmed === "Work From Office" ||
    trimmed === "Work from office"
  ) {
    return "On-site";
  }
  return trimmed;
};

const formatWorkModeDisplay = (mode) => {
  if (!mode) return "";
  const parts = (Array.isArray(mode) ? mode : String(mode).split(","))
    .flatMap((part) => String(part || "").split(","))
    .map(formatSingleWorkModeDisplay)
    .filter(Boolean);
  return [...new Set(parts)].join(", ");
};

const formatDisplayDate = (val, fallback = "-") => {
  if (!val) return fallback;
  if (typeof val === "string" && /^\d{2}\/\d{2}\/\d{4}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
};

const stripHtmlTags = (input) => {
  let out = "";
  let inTag = false;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === "<") {
      inTag = true;
    } else if (ch === ">") {
      if (inTag) {
        inTag = false;
        out += " ";
      } else {
        out += ch;
      }
    } else if (!inTag) {
      out += ch;
    }
  }
  return out;
};

const cleanHtmlText = (str) => {
  if (!str) return "";
  return stripHtmlTags(String(str))
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
};

const parseListItems = (val) => {
  if (!val) return [];

  const rawList = Array.isArray(val) ? val : [val];
  const result = [];

  for (const item of rawList) {
    if (!item) continue;
    const str =
      typeof item === "object"
        ? item.label || item.name || item.title || item.point || JSON.stringify(item)
        : String(item);

    if (/<li[^>]*>/i.test(str)) {
      const parts = str.split(/<li[^>]*>/i).slice(1);
      for (const part of parts) {
        const endIdx = part.search(/<\/li>/i);
        const cleaned = cleanHtmlText(endIdx === -1 ? part : part.slice(0, endIdx));
        if (cleaned) result.push(cleaned);
      }
    } else if (/<p[^>]*>/i.test(str)) {
      const parts = str.split(/<p[^>]*>/i).slice(1);
      for (const part of parts) {
        const endIdx = part.search(/<\/p>/i);
        const cleaned = cleanHtmlText(endIdx === -1 ? part : part.slice(0, endIdx));
        if (cleaned) result.push(cleaned);
      }
    } else if (/<[a-z][^>]*>/i.test(str)) {
      const cleaned = cleanHtmlText(str);
      if (cleaned) {
        const lines = cleaned
          .split(/\r?\n|•|\u2022/)
          .map((s) => s.trim().replace(/^[-*]\s*/, ""))
          .filter(Boolean);
        result.push(...(lines.length > 0 ? lines : [cleaned]));
      }
    } else {
      const lines = str
        .split(/\r?\n|•|\u2022/)
        .map((s) => s.trim().replace(/^[-*]\s*/, ""))
        .filter(Boolean);
      if (lines.length > 0) {
        result.push(...lines);
      }
    }
  }

  return result.filter(Boolean);
};

const cleanLocStr = (val) => {
  if (!val || val === "-") return "";
  const formatted = formatLocation(val);
  return formatted || "";
};

const perkNamesMap = {
  letterofrec: "Letter of Recommendation",
  fivedaysaweek: "5 Days a Week",
  freesnacks: "Free Snacks & Beverages",
  flexiblehours: "Flexible Work Hours",
  certificate: "Certificate of Completion",
  preplacementoffer: "Pre-Placement Offer (PPO)",
  informaldresscode: "Informal Dress Code",
};

const formatPerkLabel = (b) => {
  const label = typeof b === "object" ? b.label || b.name || b.title || JSON.stringify(b) : String(b);
  const cleanKey = label.toLowerCase().replace(/[^a-z0-9]/g, "");
  return perkNamesMap[cleanKey] || label;
};

const getBenefitsList = (item) => {
  if (!item) return [];
  if (Array.isArray(item.benefits) && item.benefits.length > 0) return item.benefits;
  if (Array.isArray(item.employeeBenefits) && item.employeeBenefits.length > 0) return item.employeeBenefits;
  if (Array.isArray(item.perks) && item.perks.length > 0) return item.perks;
  if (typeof item.benefits === "string") return parseListItems(item.benefits);
  if (typeof item.perks === "string") return parseListItems(item.perks);
  return [];
};

export default function OpportunityDetailPanel({ item, type = "internship", onBack, isEmpty = false }) {
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const [isConfirmManagedOpen, setIsConfirmManagedOpen] = useState(false);
  const [appliedIds, setAppliedIds] = useState(() => new Set());
  const [applicationsByOppId, setApplicationsByOppId] = useState(() => new Map());
  const { reapplyCooldownValue, reapplyCooldownUnit } = usePremiumOpportunityPrice();

  useEffect(() => {
    void getCandidateApplications().then((res) => {
      if (!res?.success) return;
      const d = res.data?.data || res.data || {};
      const appsList = Array.isArray(d) ? d : d.applications || d.data?.applications || [];
      const ids = new Set();
      const byOpp = new Map();
      appsList.forEach((app) => {
        const jId = app.jobId?._id || app.jobId;
        const iId = app.internshipId?._id || app.internshipId;
        if (jId) {
          ids.add(String(jId));
          byOpp.set(String(jId), app);
        }
        if (iId) {
          ids.add(String(iId));
          byOpp.set(String(iId), app);
        }
      });
      setAppliedIds(ids);
      setApplicationsByOppId(byOpp);
    });
  }, []);

  const previewId = item ? String(item._id || item.id || item.slug || "") : "";
  const previewWorkModeStr = String(item?.workMode || item?.mode || "").toLowerCase();
  const previewIsManagedRole = Boolean(
    item &&
      (isManagedOpportunity(item) ||
        previewWorkModeStr.includes("managed") ||
        Boolean(item?.isManaged) ||
        String(item?.badge || "").toLowerCase().includes("managed") ||
        location?.pathname?.includes("premium-opportunities") ||
        location?.pathname?.includes("managed"))
  );
  const previewApplication = previewId ? applicationsByOppId.get(previewId) : null;
  const previewUnlockMs =
    previewIsManagedRole && previewApplication
      ? getCooldownUnlockTimestampMs(previewApplication, {
          value: reapplyCooldownValue,
          unit: reapplyCooldownUnit,
        })
      : null;
  const nowMs = useCooldownClock(
    previewUnlockMs,
    `${reapplyCooldownValue}:${reapplyCooldownUnit}`
  );

  if (!item) {
    if (isEmpty) {
      return (
        <div className="min-h-[320px] lg:h-full min-h-0 w-full min-w-0 flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-xs">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#0046BD] py-1.5 px-3 rounded-lg bg-blue-50/80 hover:bg-blue-100 transition-colors cursor-pointer border border-blue-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to list</span>
            </button>
          )}
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
            <Briefcase className="w-6 h-6 text-slate-400" />
          </div>
          <h3 className="text-base font-bold text-slate-800 mb-1">
            No matching opportunities
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-xs leading-relaxed">
            Try adjusting your filters or search keywords to view {type === "job" ? "job" : "internship"} details.
          </p>
        </div>
      );
    }

    return (
      <div className="min-h-[320px] lg:h-full min-h-0 w-full min-w-0 flex flex-col items-center justify-center bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-xs">
        <Loader2 className="w-8 h-8 text-[#0046BD] animate-spin mb-3 stroke-[2.2]" />
        <h3 className="text-base font-bold text-slate-800 mb-1">
          {type === "job" ? "Loading Job Details..." : "Loading Internship Details..."}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 max-w-xs leading-relaxed">
          Please wait while we retrieve the opportunity details and specifications.
        </p>
      </div>
    );
  }

  const workModeStr = String(item?.workMode || item?.mode || "").toLowerCase();
  const isManagedHiring =
    isManagedOpportunity(item) ||
    workModeStr.includes("managed") ||
    Boolean(item?.isManaged) ||
    String(item?.badge || "").toLowerCase().includes("managed");

  const isPremiumRoute =
    location?.pathname?.includes("premium-opportunities") ||
    location?.pathname?.includes("managed");
  const isManagedRole = isManagedHiring || isPremiumRoute;

  const isJob =
    type === "job" ||
    String(item?.opportunityType || "").toUpperCase() === "JOB" ||
    (type !== "internship" && isJobOpportunity(item));
  const currentId = String(item._id || item.id || item.slug || "");
  const targetRouteType = isJob ? "job" : "internship";
  const baseSection = isManagedRole
    ? "/student/premium-opportunities"
    : "/student/opportunities";
  const shareBasePath = isManagedRole
    ? `/premium-opportunities/${targetRouteType}`
    : isJob
      ? "/jobs"
      : "/internships";

  const applyPath = currentId
    ? `${baseSection}/${targetRouteType}/apply/${currentId}`
    : `${baseSection}/${targetRouteType}/apply`;
  const shareLabel = isJob ? "Share job" : "Share internship";

  const matchedApplication = currentId ? applicationsByOppId.get(currentId) : null;
  const reapplyState =
    isManagedRole && matchedApplication
      ? evaluatePremiumReapplyState(matchedApplication, new Date(nowMs), {
          value: reapplyCooldownValue,
          unit: reapplyCooldownUnit,
        })
      : null;
  const isInReapplyCooldown = Boolean(
    reapplyState?.isRejected && reapplyState.inCooldown
  );
  const canReapplyManaged = Boolean(
    reapplyState?.isRejected && reapplyState.canReapply
  );

  const isApplied =
    !isInReapplyCooldown &&
    !canReapplyManaged &&
    Boolean(
      item.isApplied ||
      item.hasApplied ||
      (appliedIds instanceof Set && currentId && appliedIds.has(currentId))
    );
  const isExpired = isDeadlineExpired(item);

  // Formatted Displays
  const positionTitle = item.title || "Untitled opportunity";
  const workModeDisplay = formatWorkModeDisplay(item.workMode) || "Not specified by company";
  const locationDisplay = cleanLocStr(item.location) || "Not specified by company";
  const durationOrExperienceLabel = isJob ? "Experience" : "Duration";
  const durationOrExperienceDisplay = isJob
    ? item.experience || item.experienceRequired || "Not specified by company"
    : item.duration || item.internshipDuration || "Not specified by company";

  // Format Stipend cleanly
  const stipendDisplay = formatStipendOrSalary(
    item.stipend || item.compensation || item.salary || item.package,
    isJob ? "" : "mo"
  );

  const deadlineDisplay = formatDisplayDate(
    item.deadline || item.applicationDeadline || item.applicationEndDate,
    "Not specified by company"
  );
  const openingsDisplay = String(
    item.openings ?? item.numberOfOpenings ?? item.vacancies ?? "Not specified by company"
  );
  const postedTime = isJob ? formatPostedTime(item.postedAt) : "";

  // Parsed sections
  const aboutText = item.about || item.aboutTheRole || item.description || "";
  const responsibilities = parseListItems(
    item.responsibilities ||
    item.roleResponsibilities ||
    item.rolesAndResponsibilities ||
    item.keyResponsibilities
  );
  const requirements = parseListItems(item.requirements);
  const preferred = parseListItems(
    item.preferredQualification ??
    item.preferredQualifications ??
    item.preferred ??
    [],
  );
  const eligibility = parseListItems(item.eligibility);
  const benefits = getBenefitsList(item);
  const skills = parseListItems(item.skills || item.tags || item.requiredSkills || item.keySkills);
  const highlights = parseListItems(item.hiringHighlights);
  const companyDescription = item.companyDescription || item.companyId?.companyDescription || "";
  const companyWebsite = safeExternalUrl(item.companyWebsite || item.companyId?.website);
  const companyLocation = item.companyLocation || item.companyId?.location || "";
  const missingDetailLabels = [
    !responsibilities.length && "Responsibilities",
    !skills.length && "Skills required",
    !requirements.length && "Requirements & qualifications",
    !eligibility.length && "Eligibility",
  ].filter(Boolean);

  return (
    <div className={`h-auto lg:h-full lg:overflow-hidden w-full min-w-0 bg-white rounded-2xl border font-sans flex flex-col ${isManagedRole
      ? "border-blue-200/90 shadow-[0_8px_30px_rgba(0,70,189,0.08)] ring-1 ring-blue-500/10"
      : "border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.04)]"
      }`}>
      {/* Subtle Top Accent Line for Premium Role */}
      {isManagedRole && (
        <div className="h-1 bg-gradient-to-r from-[#0046BD] via-indigo-600 to-amber-400 shrink-0" />
      )}

      {/* ================= FIXED HEADER SECTION (UNIFIED BRAND BLUE + CLEAN NEUTRALS) ================= */}
      <div className="shrink-0 p-4 sm:p-6 pb-4 sm:pb-5 border-b border-slate-200/80 bg-white z-10 flex flex-col gap-3.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="lg:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-[#0046BD] py-1.5 px-3 rounded-lg bg-blue-50/80 hover:bg-blue-100 transition-colors w-fit cursor-pointer border border-blue-100"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to list</span>
          </button>
        )}

        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 min-w-0">
          <div className="flex items-start gap-3.5 sm:gap-4.5 min-w-0 flex-1 w-full">
            <div className="relative shrink-0">
              <LogoAvatar item={item} size={54} className={`md:!w-[58px] md:!h-[58px] shadow-xs ${isManagedRole ? "border-amber-300 ring-2 ring-amber-100" : "border-slate-200"}`} />
              {isManagedRole && (
                <span className="absolute -top-1 -right-1 flex h-4.5 w-4.5" title="Premium Opportunity by Hireshala">
                  <span className="relative inline-flex rounded-full h-4.5 w-4.5 bg-gradient-to-br from-amber-400 to-amber-500 items-center justify-center text-[10px] text-white font-black shadow-xs">
                    <Crown className="w-2.5 h-2.5 fill-white text-white" />
                  </span>
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
                <h1 className="font-bold text-xl sm:text-2xl text-slate-950 mt-1 leading-snug tracking-tight wrap-anywhere">
                  {positionTitle}
                </h1>
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <h2 className="font-bold text-base sm:text-lg text-slate-800 leading-snug wrap-anywhere min-w-0 capitalize">
                  {item.company || item.companyId?.organizationName || item.companyId?.companyName || item.recruiterId?.companyName || "HireShala"}
                </h2>
                {isManagedRole && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-900 bg-amber-50/90 border border-amber-300/80 px-2.5 py-0.5 rounded-full shadow-2xs">
                    <Crown className="w-3 h-3 text-amber-600 fill-amber-500" />
                    <span>HireShala Verified</span>
                  </span>
                )}
                {isManagedRole && (isJob ? (item?.jobId || item?.rawJob?.jobId) : (item?.internshipId || item?.rawJob?.internshipId)) && (
                  <span className="inline-flex items-center text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                    ID: {isJob ? (item?.jobId || item?.rawJob?.jobId) : (item?.internshipId || item?.rawJob?.internshipId)}
                  </span>
                )}
                <span className="sm:ml-6 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-full">
  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
  <span>Actively Hiring</span>
</span>
              </div>


              <div className="flex flex-wrap items-center gap-3 sm:gap-4 mt-2.5 text-xs text-slate-600 min-w-0">
                {/* Work Mode */}
                {workModeDisplay && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 min-w-0 max-w-full">
                    <Compass className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.8} />
                    <span className="min-w-0 wrap-anywhere">{workModeDisplay}</span>
                  </span>
                )}

                {/* Location */}
                {locationDisplay && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 min-w-0 max-w-full">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.8} />
                    <span className="min-w-0 wrap-anywhere">{locationDisplay}</span>
                  </span>
                )}

                {/* Duration / Experience */}
                {durationOrExperienceDisplay && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 min-w-0 max-w-full">
                    {isJob ? (
                      <Briefcase className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.8} />
                    ) : (
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.8} />
                    )}
                    <span className="min-w-0 wrap-anywhere">{durationOrExperienceDisplay}</span>
                  </span>
                )}

                <div className="inline-flex items-center gap-2 min-w-0 max-w-full">
                  <Banknote
                    className="h-4 w-4 shrink-0 text-emerald-600"
                    strokeWidth={1.8}
                  />

                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className="text-xs sm:text-sm font-bold text-emerald-700 break-words"
                      title={stipendDisplay}
                    >
                      {stipendDisplay || "Not specified"}
                    </span>
                  </div>
                </div>

                {postedTime && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" strokeWidth={1.8} />
                    <span>{postedTime}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-row sm:flex-col items-center sm:items-stretch gap-2 w-full sm:w-44 shrink-0 mt-2 sm:mt-0">
            {isExpired ? (
              <button
                disabled
                type="button"
                className="flex-1 sm:w-full bg-slate-100 border border-slate-200 text-slate-400 font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center cursor-not-allowed shadow-2xs"
              >
                Closed
              </button>
            ) : isInReapplyCooldown ? (
              <button
                disabled
                type="button"
                title={formatReapplyCooldownLabel(reapplyState)}
                className="flex-1 sm:w-full bg-amber-50 border border-amber-200 text-amber-800 font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center text-center cursor-not-allowed shadow-2xs"
              >
                Re-apply in {formatReapplyCooldownShortUnit(reapplyState)}
              </button>
            ) : canReapplyManaged ? (
              <Link
                to={applyPath}
                state={{
                  selectedSlug: item.slug || item._id || item.id,
                  jobData: item,
                  internshipData: item,
                  isReapply: true,
                }}
                className="flex-1 sm:w-full bg-[#0046BD] hover:bg-[#003796] active:scale-[0.99] text-white font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-[0_4px_14px_rgba(0,70,189,0.25)] hover:shadow-[0_6px_20px_rgba(0,70,189,0.35)] transition-all cursor-pointer border border-blue-400/30"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0" />
                <span>Re-Apply</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </Link>
            ) : isApplied ? (
              <button
                disabled
                type="button"
                className="flex-1 sm:w-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 cursor-default shadow-2xs"
              >
                <Check className="w-4 h-4 text-emerald-600 stroke-[2.5]" />
                <span>Applied</span>
              </button>
            ) : isManagedRole ? (
              <Link
                to={applyPath}
                state={{ selectedSlug: item.slug || item._id || item.id, jobData: item, internshipData: item }}
                className="flex-1 sm:w-full bg-[#0046BD] hover:bg-[#003796] active:scale-[0.99] text-white font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-[0_4px_14px_rgba(0,70,189,0.25)] hover:shadow-[0_6px_20px_rgba(0,70,189,0.35)] transition-all cursor-pointer border border-blue-400/30"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300 fill-amber-300 shrink-0" />
                <span>Apply for Premium</span>
                <ArrowRight className="w-3.5 h-3.5 stroke-[2.5]" />
              </Link>
            ) : (
              <Link
                to={applyPath}
                state={{ selectedSlug: item.slug || item._id || item.id, jobData: item }}
                className="flex-1 sm:w-full bg-[#0046BD] hover:bg-[#003796] active:scale-[0.99] text-white font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-[0_2px_8px_rgba(0,70,189,0.22)] hover:shadow-[0_4px_12px_rgba(0,70,189,0.32)] transition-all"
              >
                <span>Apply Now</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="flex-1 sm:w-full bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 hover:text-[#0046BD] font-semibold text-xs sm:text-sm py-2 px-4 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-2xs"
              aria-label={shareLabel}
            >
              <Share2 className="w-4 h-4 text-slate-500" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================= SCROLLABLE BODY ================= */}
      <div className="min-w-0 lg:flex-1 lg:overflow-y-auto overflow-x-hidden p-4 sm:p-6 md:p-7 space-y-6">

        {/* HireShala Managed Highlights Card (Clean, High-Trust, Professional) */}




        {/* ================= KEY SPECIFICATIONS STRIP ================= */}
        <div className="bg-white border border-slate-200/85 rounded-2xl p-4 sm:p-5 shadow-2xs">
          <div className="grid grid-cols-2 gap-y-4 gap-x-4 sm:grid-cols-3 sm:gap-y-5 sm:gap-x-6">

            {/* 1. Duration / Experience */}
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-100/80">
                {isJob ? (
                  <Briefcase className="h-4 w-4" strokeWidth={1.8} />
                ) : (
                  <Timer className="h-4 w-4" strokeWidth={1.8} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {durationOrExperienceLabel}
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-slate-900 truncate" title={durationOrExperienceDisplay}>
                  {durationOrExperienceDisplay || "-"}
                </p>
              </div>
            </div>
            {/* 4. Deadline */}
            <div className="flex items-center gap-3">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${isExpired
                ? "bg-red-50 text-red-600 border-red-200"
                : "bg-amber-50 text-amber-600 border-amber-100/80"
                }`}>
                <CalendarDays className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Application Deadline
                </p>
                <p className={`mt-0.5 text-xs sm:text-sm font-bold truncate ${isExpired ? "text-red-600" : "text-slate-900"
                  }`} title={deadlineDisplay}>
                  {deadlineDisplay || "Open"}
                </p>
              </div>
            </div>

            {/* 5. Openings */}
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 border border-sky-100/80">
                <Users className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Openings
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-slate-900 truncate">
                  {Number.isNaN(Number(openingsDisplay))
                    ? openingsDisplay || "-"
                    : Number(openingsDisplay).toLocaleString()}
                </p>
              </div>
            </div>

            {/* 6. Work Mode / Location */}
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 border border-violet-100/80">
                <MapPin className="h-4 w-4" strokeWidth={1.8} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Work Mode
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-slate-900 truncate" title={`${workModeDisplay} • ${locationDisplay}`}>
                  {workModeDisplay}{locationDisplay ? ` • ${locationDisplay}` : ""}
                </p>
              </div>
            </div>

          </div>
        </div>

        {!isManagedRole && (
          <PremiumOpportunityBanner variant="mini" />
        )}

        {/* ================= ABOUT THE ROLE ================= */}
        <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
          <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
              <FileText className="w-4 h-4 stroke-[2]" />
            </div>
            <h3 className="font-bold text-base sm:text-lg text-slate-900">
              {isJob ? "About the Role" : "About the Internship"}
            </h3>
          </div>

          {
            aboutText ? (
              /<[a-z][^>]*>/i.test(String(aboutText)) ? (
                <div
                  className="text-xs sm:text-sm text-slate-700 leading-relaxed font-normal min-w-0 wrap-anywhere [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(String(aboutText)) }}
                />
              ) : (
                <div className="text-xs sm:text-sm text-slate-700 leading-relaxed font-normal whitespace-pre-line min-w-0 wrap-anywhere">
                  {aboutText}
                </div>
              )
            ) : (
              <p className="text-xs sm:text-sm text-slate-400 italic">Not specified by company.</p>
            )
          }
        </div>

        {missingDetailLabels.length > 0 && (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs sm:text-sm text-slate-600">
            <span className="font-semibold text-slate-800">Not specified by company: </span>
            {missingDetailLabels.join(", ")}
          </div>
        )}

        {/* ================= HIRING HIGHLIGHTS ================= */}
        {
          highlights.length > 0 && (
            <div className="bg-[#F8FAFD] border border-blue-150 rounded-2xl p-5 sm:p-6 shadow-2xs">
              <div className="flex items-center gap-2.5 mb-3.5">
                <div className="w-8 h-8 rounded-xl bg-[#0046BD] text-white flex items-center justify-center shadow-xs">
                  <Sparkles className="w-4 h-4 stroke-[2]" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 leading-tight">Hiring Highlights</h3>
                  <p className="text-[11px] text-slate-500">Key reasons to apply for this opportunity</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 min-w-0">
                {highlights.map((h, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 bg-white border border-blue-100/70 rounded-xl p-3 text-xs sm:text-sm text-slate-700 leading-relaxed shadow-2xs min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-[#0046BD] shrink-0 mt-0.5" />
                    <span className="font-medium min-w-0 flex-1 wrap-anywhere">{h}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        }

        {/* ================= ROLE RESPONSIBILITIES ================= */}
        {
          responsibilities.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
                  <Briefcase className="w-4 h-4 stroke-[2]" />
                </div>
                <h3 className="font-bold text-base sm:text-lg text-slate-900">
                  {isJob ? "Roles and Responsibility" : "Roles & Responsibilities"}
                </h3>
              </div>
              <div className="space-y-1 min-w-0">
                {responsibilities.map((resp, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 px-2 py-1 rounded-lg hover:bg-slate-50/80 transition-colors min-w-0">
                    <div className="w-5 h-5 rounded-full bg-blue-50 border border-blue-200 text-[#0046BD] flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="text-xs sm:text-sm text-slate-700 leading-snug font-normal min-w-0 flex-1 wrap-anywhere">
                      {resp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )
        }

        {/* ================= REQUIREMENTS ================= */}
        {/* ================= REQUIRED SKILLS ================= */}
        {skills.length > 0 && (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
            <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
                <BadgeCheck className="w-4 h-4 stroke-[2]" />
              </div>
              <h3 className="font-bold text-base sm:text-lg text-slate-900">Required Skills</h3>
            </div>
            <div className="space-y-1 min-w-0">
              {skills.map((skill, idx) => (
                <div key={idx} className="flex items-start gap-2.5 px-2 py-0.5 text-xs sm:text-sm text-slate-700 leading-snug min-w-0">
                  <span className="text-slate-400 leading-tight shrink-0">•</span>
                  <span className="min-w-0 flex-1 wrap-anywhere">{skill}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ================= PREFERRED QUALIFICATIONS ================= */}
        {
          preferred.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
                  <Sparkles className="w-4 h-4 stroke-[2]" />
                </div>
                <h3 className="font-bold text-base sm:text-lg text-slate-900">Preferred Qualifications</h3>
              </div>
              <div className="space-y-1 min-w-0">
                {preferred.map((pref, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 px-2 py-1 rounded-lg hover:bg-slate-50 transition-colors text-xs sm:text-sm text-slate-700 leading-snug min-w-0">
                    <div className="w-5 h-5 rounded-full bg-slate-100 border border-slate-200 text-[#0046BD] flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="min-w-0 flex-1 wrap-anywhere">{pref}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        }

        {/* ================= ELIGIBILITY ================= */}
        {
          eligibility.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
                  <CheckCircle2 className="w-4 h-4 stroke-[2]" />
                </div>
                <h3 className="font-bold text-base sm:text-lg text-slate-900">Who Can Apply?</h3>
              </div>
              <div className="space-y-1 min-w-0">
                {eligibility.map((el, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 px-2 py-1 rounded-lg hover:bg-slate-50 transition-colors text-xs sm:text-sm text-slate-700 leading-snug min-w-0">
                    <div className="w-5 h-5 rounded-full bg-blue-50 border border-blue-200 text-[#0046BD] flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                    <span className="min-w-0 flex-1 wrap-anywhere">{el}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        }

        {/* ================= BENEFITS & PERKS ================= */}
        {
          benefits.length > 0 && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
                <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
                  <Gift className="w-4 h-4 stroke-[2]" />
                </div>
                <div>
                  <h3 className="font-bold text-base sm:text-lg text-slate-900 leading-tight">Perks and Benefits</h3>
                  <p className="text-[11px] text-slate-500">Perks offered along with this opportunity</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                {benefits.map((b, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/80 hover:border-blue-200 hover:bg-[#F0F5FF]/40 transition-all min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-150 text-[#0046BD] flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                    <span className="font-semibold text-xs sm:text-sm text-slate-800 min-w-0 flex-1 wrap-anywhere">{formatPerkLabel(b)}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        }

        {/* ================= ADDITIONAL COMPENSATION ================= */}
        {
          item.additionalCompensation && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <h3 className="font-bold text-base text-slate-900 mb-2">Additional Compensation</h3>
              {/<[a-z][^>]*>/i.test(String(item.additionalCompensation)) ? (
                <div
                  className="text-xs sm:text-sm text-slate-700 min-w-0 wrap-anywhere [&_p]:mb-1 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.additionalCompensation) }}
                />
              ) : (
                <p className="text-xs sm:text-sm text-slate-700 min-w-0 wrap-anywhere">{item.additionalCompensation}</p>
              )}
            </div>
          )
        }

        {/* ================= ADDITIONAL EMPLOYEE BENEFITS ================= */}
        {
          item.additionalEmployeeBenefits && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <h3 className="font-bold text-base text-slate-900 mb-2">Additional Employee Benefits</h3>
              {/<[a-z][^>]*>/i.test(String(item.additionalEmployeeBenefits)) ? (
                <div
                  className="text-xs sm:text-sm text-slate-700 min-w-0 wrap-anywhere [&_p]:mb-1 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.additionalEmployeeBenefits) }}
                />
              ) : (
                <p className="text-xs sm:text-sm text-slate-700 min-w-0 wrap-anywhere">{item.additionalEmployeeBenefits}</p>
              )}
            </div>
          )
        }

        {/* ================= ADDITIONAL INFORMATION ================= */}
        {
          item.additionalInfo && (
            <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <Info className="w-4 h-4 text-[#0046BD] shrink-0" />
                <h3 className="font-bold text-base text-slate-900">Additional Information</h3>
              </div>
              {/<[a-z][^>]*>/i.test(String(item.additionalInfo)) ? (
                <div
                  className="text-xs sm:text-sm text-slate-700 min-w-0 wrap-anywhere [&_p]:mb-1 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(item.additionalInfo) }}
                />
              ) : (
                <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line min-w-0 wrap-anywhere">{item.additionalInfo}</p>
              )}
            </div>
          )
        }

        {/* ================= ABOUT THE COMPANY (Last section for regular opportunities) ================= */}
        {!isManagedRole && (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-2xs min-w-0">
            <div className="flex items-center gap-2.5 mb-3.5 pb-3 border-b border-slate-100">
              <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0046BD] shrink-0">
                <Info className="w-4 h-4 stroke-[2]" />
              </div>
              <h3 className="font-bold text-base sm:text-lg text-slate-900">About the Company</h3>
            </div>
            <div className="space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed min-w-0">
              <p className="min-w-0 wrap-anywhere">{companyDescription || "Not specified by company."}</p>
              <p className="min-w-0 wrap-anywhere"><span className="font-semibold">Location: </span>{companyLocation || "Not specified by company"}</p>
              <p className="min-w-0 wrap-anywhere">
                <span className="font-semibold">Website: </span>
                {(() => {
                  const safeWebsite = safeExternalUrl(companyWebsite);
                  return safeWebsite ? (
                    <a href={safeWebsite} target="_blank" rel="noopener noreferrer" className="text-[#0046BD] hover:underline wrap-anywhere break-all">{companyWebsite}</a>
                  ) : (
                    companyWebsite || "Not specified by company"
                  );
                })()}
              </p>
            </div>
          </div>
        )}

      </div >

      {/* Modals */}
      {isShareModalOpen && (
        <Suspense fallback={null}>
          <ShareApplyModal
            item={item}
            title={positionTitle}
            company={item?.company || item?.companyId?.companyName || item?.companyName}
            logo={item?.logo || item?.companyLogo}
            badge={isManagedRole ? "Managed by HireShala" : (item?.badge || "Posted Directly by Company")}
            shareUrl={
              typeof window !== "undefined" && currentId
                ? `${window.location.origin}${shareBasePath}/${currentId}`
                : (typeof window !== "undefined" ? window.location.href : "")
            }
            isOpen={isShareModalOpen}
            onClose={() => setIsShareModalOpen(false)}
          />
        </Suspense>
      )}

      {isConfirmManagedOpen && (
        <Suspense fallback={null}>
          <ConfirmManagedHiringModal
            isOpen={isConfirmManagedOpen}
            onClose={() => setIsConfirmManagedOpen(false)}
            opportunity={item}
            opportunityType={isJob ? "JOB" : "INTERNSHIP"}
            onConfirmSuccess={(oppItem) => {
              navigate(applyPath, {
                state: {
                  selectedSlug: oppItem?.slug || oppItem?._id || oppItem?.id,
                  jobData: oppItem,
                  internshipData: oppItem,
                },
              });
            }}
          />
        </Suspense>
      )}
    </div >
  );
}
