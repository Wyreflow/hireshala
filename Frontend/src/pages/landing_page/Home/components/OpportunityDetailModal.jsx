import { useEffect, useState, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import CompanyLogo from '../../../../features/internships/components/CompanyLogo';
import { formatPackageStr, cleanText, formatArrayText } from '../../../../utils/helper/detailsDataHelper';

const ConfirmManagedHiringModal = lazy(() =>
  import('../../../../components/Common_ui/Modal/ConfirmManagedHiringModal'),
);
import { tokenStorage } from '../../../../utils/helper/tokenStorage';
import { getPublicJobById } from '../../../../services/jobs/publicJobService';
import { getPublicInternshipById } from '../../../../services/internship/publicInternshipService';
import { buildOpportunityObject } from '../../../../utils/helper/opportunityFormatter';

const BENEFIT_LABELS = {
  healthInsurance: "Health Insurance",
  paidLeaves: "Paid Sick & Casual Leaves",
  flexibleHours: "Flexible Working Hours",
  remoteWork: "Work from Home / Remote Option",
  learningBudget: "Learning & Development Budget",
  wellnessPrograms: "Wellness & Mental Health Programs",
  gymMembership: "Gym / Fitness Membership",
  performanceBonus: "Performance Bonus",
  stockOptions: "Stock Options / ESOPs",
  freeMeals: "Free Meals & Snacks",
  commuteAssistance: "Commute / Cab Assistance",
  relocationBonus: "Relocation Assistance",
  parentalLeave: "Parental Leave",
  deviceAllowance: "Device / Laptop Allowance",
  internetReimbursement: "Internet Reimbursement",
  teamOutings: "Team Outings & Retreats",
};

const formatBenefitLabel = (val) => {
  if (!val || typeof val !== "string") return String(val || "").trim();
  const trimmed = val.trim();
  if (!trimmed) return "";
  if (BENEFIT_LABELS[trimmed]) return BENEFIT_LABELS[trimmed];
  if (/\s/.test(trimmed)) return trimmed;
  return trimmed
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();
};

const normalizeBenefitList = (rawBenefits, rawAdditional = "") => {
  let items = [];
  if (Array.isArray(rawBenefits)) {
    items = rawBenefits;
  } else if (typeof rawBenefits === "string" && rawBenefits.trim()) {
    try {
      const parsed = JSON.parse(rawBenefits);
      items = Array.isArray(parsed) ? parsed : [rawBenefits];
    } catch {
      items = rawBenefits.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }

  const normalized = items
    .map((item) => {
      const rawText =
        typeof item === "string"
          ? item
          : item?.title || item?.label || item?.name || "";
      return formatBenefitLabel(rawText);
    })
    .filter(Boolean);

  if (typeof rawAdditional === "string" && rawAdditional.trim()) {
    rawAdditional
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((extra) => normalized.push(extra));
  }

  return normalized.filter(
    (item, idx) =>
      normalized.findIndex((other) => other.toLowerCase() === item.toLowerCase()) === idx
  );
};

function formatDate(dateStr) {
  if (!dateStr) return "";

  const cleanDate = dateStr.split("T")[0];

  let separator = null;

  if (cleanDate.includes("-")) {
    separator = "-";
  } else if (cleanDate.includes("/")) {
    separator = "/";
  }

  if (!separator) return cleanDate;

  const parts = cleanDate.split(separator);

  if (parts.length < 3) return cleanDate;

  if (parts[0].length === 4) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }

  const [day, month, year] = parts;
  return `${day}/${month}/${year}`;
}

const OpportunityDetailModal = ({ isOpen, onClose, opportunity, type = "job" }) => {
  const navigate = useNavigate();
  const [fullData, setFullData] = useState(null);
  const [isConfirmManagedOpen, setIsConfirmManagedOpen] = useState(false);

  // Lock body scroll
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  // Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };

    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // API Call to fetch complete opportunity details when modal opens
  useEffect(() => {
    if (!isOpen || !opportunity) {
      let active = true;
      void Promise.resolve().then(() => {
        if (active) setFullData(null);
      });
      return () => {
        active = false;
      };
    }

    const targetId = opportunity._id || opportunity.id || opportunity.slug;
    const isInternship = Boolean(
      opportunity.stipend ||
      opportunity.internshipDuration ||
      opportunity.internshipType ||
      String(type).toLowerCase().includes("internship") ||
      String(opportunity.type || opportunity.opportunityType || "").toLowerCase().includes("internship")
    );
    const isJobType = !isInternship;

    const categoryType = isJobType ? "job" : "internship";
    const initialFormatted = buildOpportunityObject(opportunity, targetId, categoryType);
    let isMounted = true;
    void Promise.resolve().then(() => {
      if (isMounted) setFullData(initialFormatted);
    });

    if (!targetId) {
      return () => {
        isMounted = false;
      };
    }

    const fetchFn = isJobType ? getPublicJobById : getPublicInternshipById;
    fetchFn(targetId)
      .then((res) => {
        if (!isMounted) return;
        const rawObj = res?.data?.data?.job || res?.data?.data?.internship || res?.data?.data || res?.data;
        if (res?.success && rawObj) {
          const fullFormatted = buildOpportunityObject(rawObj, targetId, categoryType);
          setFullData(fullFormatted);
        }
      })
      .catch((err) => {
        console.error("Error fetching opportunity detail in modal:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, opportunity, type]);

  if (!isOpen || !opportunity) {
    return null;
  }

  const opp = fullData || opportunity;

  // Job / Internship
  const isJob = (() => {
    if (opp.stipend || opp.internshipDuration || opp.internshipType) return false;
    const rawType = String(opp.type || opp.opportunityType || "").toLowerCase();
    if (rawType.includes("internship")) return false;
    if (rawType.includes("full-time") || rawType.includes("full_time") || rawType.includes("part-time") || rawType === "job") return true;

    if (opp.internshipDuration || opp.internshipType || (opp.duration && !opp.experience)) {
      return false;
    }
    if (opp.stipend && !opp.package) {
      return false;
    }
    if (opp.package && !opp.stipend) {
      return true;
    }
    return Boolean(opp.experience && !opp.duration);
  })();

  const title = opp.title || (isJob ? "Software Development Engineer" : "Software Engineering Intern");
  const company = opp.company || "Hireshala";
  const rawLocStr = typeof opp.location === "string" ? opp.location : (opp.location?.city || "India");
  const cleanedLocStr = rawLocStr.replace(/^location:\s*/i, "").trim();
  const locParts = cleanedLocStr.split(",").map((p) => p.trim()).filter(Boolean);
  const location = locParts.filter(
    (p, index) => locParts.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === index
  ).join(", ") || "India";
  const workMode = opp.workMode || "HYBRID";
  const badge = opp.badge || (opp.isManaged ? "Managed by Hireshala" : "Posted Directly by Company");

  const numberOfOpenings = opp.numberOfOpenings || opp.openings || 1;
  const datePosted = opp.datePosted || opp.postedDate || opp.postDate || "Recently";
  const applicationEnd = opp.applicationDeadline || opp.deadline || opp.applicationEndDate || "N/A";

  const aboutRole = opp.aboutTheRole || opp.about || opp.description || opp.aboutRole || "";

  // Safe list normalizer using formatArrayText
  const toList = (val, defaultList = []) => {
    if (!val) return defaultList;
    const formatted = formatArrayText(val);
    return formatted.length > 0 ? formatted : defaultList;
  };

  const responsibilities = toList(
    opp.roleResponsibilities || opp.rolesAndResponsibilities || opp.responsibilities,
    []
  );

  const requirements = toList(
    opp.requirements || opp.qualifications || opp.skills,
    []
  );

  const preferredQualifications = toList(
    opp.preferredQualifications || opp.preferredQualification || opp.preferred,
    []
  );

  const eligibility = toList(
    opp.eligibility,
    []
  );

  const benefitItems = normalizeBenefitList(
    opp.employeeBenefits ?? opp.benefits ?? opp.perks,
    opp.additionalEmployeeBenefits || opp.additionalPerks || ""
  );

  const durationOrExperience = isJob
    ? opportunity.experience || "0-1 Year"
    : opportunity.duration || "2 Months";

  const labelDurationOrExperience = isJob
    ? "EXPERIENCE"
    : "DURATION";

  const stipendOrPackage = formatPackageStr(
    opportunity.package,
    opportunity.stipend,
    opportunity.internshipType
  );

  const labelStipendOrPackage = isJob
    ? "PACKAGE"
    : "STIPEND";

  const isManaged = Boolean(
    String(opportunity?.postedByType || "").toUpperCase() === "MANAGED_BY_HIRESHALA" ||
    String(opportunity?.postedType || "").toUpperCase() === "MANAGED_BY_HIRESHALA" ||
    opportunity?.isManaged ||
    badge?.toLowerCase().includes("managed") ||
    opp?.managedBy?.toLowerCase().includes("managed")
  );

  return (
    <div
      className="
        fixed
        inset-0
        z-50
        flex
        items-end
        sm:items-center
        justify-center
        p-2.5
        sm:p-6
        overflow-hidden
        bg-slate-900/60
        backdrop-blur-xs
        animate-fade-in
      "
    >

      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className="fixed inset-0 z-0 w-full h-full cursor-default"
      />

      {/* Modal */}
      <div
        className="
          relative
          z-10
          w-full
          max-w-3xl
          max-h-[calc(100dvh-1.25rem)]
          sm:max-h-[90vh]
          bg-white
          rounded-lg
          sm:rounded-xl
          shadow-2xl
          overflow-hidden
          flex
          flex-col
          animate-scale-up
          border
          border-slate-200/80
        "
      >

        {/* Scrollable Content */}
        <div
          className="
            overflow-y-auto
            overflow-x-hidden
            flex-1
            min-h-0
            min-w-0
            break-words
            [overflow-wrap:anywhere]
            [&::-webkit-scrollbar]:hidden
            [-ms-overflow-style:none]
            [scrollbar-width:none]
          "
        >

          {/* ================= HEADER ================= */}

          <div
            className="
              w-full
              p-4
              sm:p-6
              relative
              border-b
              border-[#BFDBFE]
            "
            style={{
              background:
                "linear-gradient(180deg, #E8F1FF 0%, #F4F8FF 100%)"
            }}
          >

            {/* Logo + Type / Work Mode + Close */}
            <div className="flex items-start justify-between gap-3 mb-3">

              <CompanyLogo
                company={company}
                logo={opportunity.logo || opportunity.companyLogo || opportunity.companyId?.logo || opportunity.companyId?.companyLogo}
                item={opportunity}
                className="
                  w-12
                  h-12
                  sm:w-16
                  sm:h-16
                  rounded-lg
                  bg-white
                  border
                  border-white/80
                  shadow-xs
                  object-contain
                  shrink-0
                "
              />

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap justify-end">
                <span
                  className={`font-inter font-bold text-[10px] sm:text-[11px] uppercase px-2 py-1 rounded-md border ${
                    isJob
                      ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]"
                      : "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]"
                  }`}
                >
                  {isJob ? "Job" : "Internship"}
                </span>

                <span
                  className="
                    font-inter
                    font-bold
                    text-[10px]
                    sm:text-[11px]
                    text-[#2563EB]
                    bg-white/90
                    border
                    border-blue-200/70
                    uppercase
                    px-2
                    py-1
                    rounded-md
                    tracking-wide
                    shrink-0
                  "
                >
                  {workMode}
                </span>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close details"
                  className="
                    w-7
                    h-7
                    sm:w-8
                    sm:h-8
                    rounded-md
                    bg-white/90
                    hover:bg-white
                    border
                    border-slate-200/80
                    text-[#475569]
                    hover:text-[#0F172A]
                    flex
                    items-center
                    justify-center
                    transition-colors
                    cursor-pointer
                    shrink-0
                  "
                >
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

            </div>

            {/* Title */}
            <h2
              className="
                font-inter
                font-bold
                text-lg
                sm:text-2xl
                text-[#0F172A]
                tracking-tight
                leading-snug
                mb-1
                wrap-anywhere
              "
            >
              {title}
            </h2>

            {/* Company & Rating */}
            <div className="flex items-center gap-2 mb-2.5 flex-wrap min-w-0">
              <p
                className="
                  font-inter
                  font-semibold
                  text-xs
                  sm:text-sm
                  text-[#475569]
                  wrap-anywhere
                  min-w-0
                "
              >
                {company}
              </p>
            </div>

            {/* Managed / Posted Directly Badge */}
            <div className="inline-flex max-w-full mb-3 sm:mb-4">
              {isManaged ? (
                <span
                  className="
                    inline-flex
                    items-center
                    gap-1.5
                    text-[#434654]
                    bg-[#E0F2FE]
                    px-2.5
                    py-1
                    rounded-md
                    text-[9px]
                    sm:text-[11px]
                    font-bold
                    tracking-wide
                    uppercase
                    max-w-full
                  "
                >
                  <svg
                    viewBox="0 0 48 48"
                    fill="none"
                    className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0"
                  >
                    <path
                      d="M20.6 34.5L18.7 31.3L15.1 30.5L15.45 26.8L13 24L15.45 21.2L15.1 17.5L18.7 16.7L20.6 13.5L24 14.95L27.4 13.5L29.3 16.7L32.9 17.5L32.55 21.2L35 24L32.55 26.8L32.9 30.5L29.3 31.3L27.4 34.5L24 33.05Z"
                      fill="#F59E0B"
                    />
                    <path
                      d="M19.5 24L22.5 27L28.5 21"
                      stroke="white"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>

                  <span className="truncate">
                    MANAGED BY Hireshala
                  </span>
                </span>
              ) : (
                <span
                  className="
                    inline-flex
                    items-center
                    gap-1.5
                    text-[#7C3AED]
                    bg-[#E0F2FE]
                    px-2.5
                    py-1
                    rounded-md
                    text-[9px]
                    sm:text-[11px]
                    font-bold
                    tracking-wide
                    uppercase
                    max-w-full
                  "
                >
                  {/* <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#7C3AED"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
                  >
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
                    <line x1="9" y1="12" x2="15" y2="12" />
                    <line x1="9" y1="16" x2="15" y2="16" />
                  </svg> */}
                  {/* <span className="truncate">
                    POSTED DIRECTLY BY COMPANY
                  </span> */}
                </span>
              )}
            </div>

            {/* ================= INFO CARD ================= */}

            <div
              className="mt-3 sm:mt-4"
            >

              <div
                className="
                  w-full
                  bg-white
                  rounded-lg
                  px-3
                  py-1
                  sm:p-3.5
                  shadow-xs
                  border
                  border-slate-200/80
                  grid
                  grid-cols-1
                  sm:grid-cols-3
                  divide-y
                  sm:divide-y-0
                  sm:divide-x
                  divide-slate-200/70
                  items-stretch
                "
              >

                {/* ================= LOCATION ================= */}

                <div
                  className="
                    flex
                    flex-row
                    items-center
                    justify-start
                    gap-3
                    min-w-0
                    w-full
                    py-2.5
                    sm:py-0
                    sm:pr-3
                  "
                >

                  <div
                    className="
                      w-9
                      h-9
                      rounded-md
                      bg-blue-50
                      flex
                      items-center
                      justify-center
                      text-[#2563EB]
                      shrink-0
                    "
                  >

                    <svg
                      className="w-4 h-4 sm:w-5 sm:h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                    >

                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                      />

                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                      />

                    </svg>

                  </div>

                  <div className="flex flex-col min-w-0 flex-1 w-full items-start text-left">

                    <span
                      className="
                        font-inter
                        font-bold
                        text-[10px]
                        sm:text-[11px]
                        tracking-wider
                        text-[#475569]
                        uppercase
                        leading-tight
                      "
                    >
                      LOCATION
                    </span>

                    <span
                      className="
                        font-inter
                        font-bold
                        text-xs
                        sm:text-sm
                        text-[#0F172A]
                        leading-snug
                        whitespace-normal
                        wrap-anywhere
                        max-w-full
                      "
                    >
                      {location}
                    </span>

                  </div>

                </div>

                {/* ================= DURATION ================= */}

                <div
                  className="
                    flex
                    flex-row
                    items-center
                    justify-start
                    gap-3
                    min-w-0
                    w-full
                    py-2.5
                    sm:py-0
                    sm:px-4
                  "
                >

                  <div
                    className="
                      w-9
                      h-9
                      rounded-md
                      bg-blue-50
                      flex
                      items-center
                      justify-center
                      text-[#2563EB]
                      shrink-0
                    "
                  >

                    <svg
                      className="w-4 h-4 sm:w-5 sm:h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5v12a2 2 0 002 2z"
                      />
                    </svg>

                  </div>

                  <div className="flex flex-col min-w-0 flex-1 w-full items-start text-left">

                    <span
                      className="
                        font-inter
                        font-bold
                        text-[10px]
                        sm:text-[11px]
                        tracking-wider
                        text-[#475569]
                        uppercase
                        leading-tight
                      "
                    >
                      {labelDurationOrExperience}
                    </span>

                    <span
                      className="
                        font-inter
                        font-bold
                        text-xs
                        sm:text-sm
                        text-[#0F172A]
                        leading-snug
                        whitespace-normal
                        wrap-anywhere
                        max-w-full
                      "
                    >
                      {durationOrExperience}
                    </span>

                  </div>

                </div>

                {/* ================= SALARY ================= */}

                <div
                  className="
                    flex
                    flex-row
                    items-center
                    justify-start
                    gap-3
                    min-w-0
                    w-full
                    py-2.5
                    sm:py-0
                    sm:pl-4
                  "
                >

                  <div
                    className="
                      w-9
                      h-9
                      rounded-md
                      bg-blue-50
                      flex
                      items-center
                      justify-center
                      text-[#2563EB]
                      shrink-0
                      font-bold
                      text-sm
                      sm:text-base
                    "
                  >
                    ₹
                  </div>

                  <div className="flex flex-col min-w-0 flex-1 w-full items-start text-left">

                    <span
                      className="
                        font-inter
                        font-bold
                        text-[10px]
                        sm:text-[11px]
                        tracking-wider
                        text-[#475569]
                        uppercase
                        leading-tight
                      "
                    >
                      {labelStipendOrPackage}
                    </span>

                    {/* IMPORTANT:
                        NO truncate
                        NO line-clamp
                        NO overflow-hidden
                    */}
                    <span
                      className="
                        font-inter
                        font-bold
                        text-xs
                        sm:text-sm
                        text-[#0F172A]
                        leading-snug
                        whitespace-normal
                        wrap-anywhere
                        max-w-full
                      "
                    >
                      {stipendOrPackage}
                    </span>

                  </div>

                </div>

              </div>

            </div>

            {/* ================= META ================= */}

            <div
              className="
                mt-3
                rounded-lg
                bg-white/85
                border
                border-blue-200/70
                px-3
                py-2
                grid
                grid-cols-1
                sm:grid-cols-3
                text-[11px]
                sm:text-xs
                font-semibold
                text-[#475569]
                gap-1.5
                sm:gap-2
              "
            >

              <div>
                Number Of Opening:{" "}
                <span className="font-bold text-[#0F172A]">
                  {numberOfOpenings}
                </span>
              </div>

              <div className="sm:text-center">
                Date Posted:{" "}
                <span className="font-bold text-[#0F172A]">
                  {formatDate(datePosted)}
                </span>
              </div>

              <div className="sm:text-right">
                Application End:{" "}
                <span className="font-bold text-[#0F172A]">
                  {formatDate(applicationEnd)}
                </span>
              </div>

            </div>

          </div>

          {/* ================= BODY ================= */}

          <div
            className="
              p-4
              sm:p-6
              space-y-5
              bg-white
              min-w-0
            "
          >

            {isJob && <div className="space-y-2 pt-1 sm:pt-2 min-w-0">

              <div className="flex items-center gap-2.5">

                <svg
                  aria-hidden="true"
                  className="w-5 h-5 text-[#2563EB] shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                  />
                </svg>

                <h3 className="font-inter font-bold text-lg text-[#0F172A]">
                  About the Role
                </h3>

              </div>

              {typeof aboutRole === 'string' && aboutRole.includes('<') ? (
                <div
                  className="font-inter text-sm sm:text-base text-[#475569] leading-relaxed min-w-0 max-w-full wrap-anywhere [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline"
                  dangerouslySetInnerHTML={{ __html: cleanText(aboutRole) }}
                />
              ) : (
                <p className="font-inter text-sm sm:text-base text-[#475569] leading-relaxed min-w-0 wrap-anywhere">
                  {aboutRole}
                </p>
              )}

            </div>}

            {/* Responsibilities */}
            <div className="space-y-3 pt-1 sm:pt-2 min-w-0">

              <div className="flex items-center gap-2.5">

                <svg
                  className="w-5 h-5 text-[#2563EB] shrink-0"
                  aria-hidden="true"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M13 10V3L4 14h7v7l9-11h-7z"
                  />
                </svg>

                <h3 className="font-inter font-bold text-lg text-[#0F172A]">
                  Role Responsibilities
                </h3>

              </div>

              <ul className="flex flex-col gap-2.5 min-w-0">

                {responsibilities.map((resp, idx) => (
                  <li
                    key={typeof resp === 'string' ? `${resp.slice(0, 30)}-${idx}` : `resp-${idx}`}
                    className="
                      flex
                      items-start
                      gap-3
                      min-w-0
                      text-sm
                      sm:text-base
                      text-[#334155]
                      leading-normal
                    "
                  >

                    <div
                      className="
                        w-4
                        h-4
                        rounded-full
                        bg-[#2563EB]
                        text-white
                        flex
                        items-center
                        justify-center
                        shrink-0
                        mt-1
                      "
                    >

                      <svg
                        className="w-2.5 h-2.5"
                        aria-hidden="true"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="3"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>

                    </div>

                    {typeof resp === 'string' && resp.includes('<') ? (
                      <span
                        className="min-w-0 flex-1 wrap-anywhere [&_p]:inline [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline"
                        dangerouslySetInnerHTML={{ __html: cleanText(resp) }}
                      />
                    ) : (
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {resp}
                      </span>
                    )}

                  </li>
                ))}

              </ul>

            </div>

            {/* Requirements */}
            <div className="space-y-3 pt-1 sm:pt-2 min-w-0">

              <div className="flex items-center gap-2.5">

                <svg
                  className="w-5 h-5 text-[#2563EB] shrink-0"
                  aria-hidden="true"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>

                <h3 className="font-inter font-bold text-lg text-[#0F172A]">
                  Requirements
                </h3>

              </div>

              <ul className="flex flex-col gap-2.5 min-w-0">
                {requirements.map((req, idx) => (
                  <li
                    key={typeof req === 'string' ? `${req.slice(0, 30)}-${idx}` : `req-${idx}`}
                    className="
                      flex
                      items-start
                      gap-3
                      min-w-0
                      text-sm
                      sm:text-base
                      text-[#334155]
                      leading-normal
                    "
                  >
                    <div
                      className="
                        w-4
                        h-4
                        rounded-full
                        bg-[#2563EB]
                        text-white
                        flex
                        items-center
                        justify-center
                        shrink-0
                        mt-1
                      "
                    >
                      <svg
                        className="w-2.5 h-2.5"
                        aria-hidden="true"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="3"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>

                    {typeof req === 'string' && req.includes('<') ? (
                      <span
                        className="min-w-0 flex-1 wrap-anywhere [&_p]:inline [&_strong]:font-bold [&_b]:font-bold [&_em]:italic [&_i]:italic [&_u]:underline"
                        dangerouslySetInnerHTML={{ __html: cleanText(req) }}
                      />
                    ) : (
                      <span className="min-w-0 flex-1 wrap-anywhere">
                        {req}
                      </span>
                    )}
                  </li>
                ))}
              </ul>

            </div>

            {/* Preferred Qualifications */}
            <div className="space-y-3 pt-1 sm:pt-2 min-w-0">

              <div className="flex items-center gap-2.5">

                <svg
                  className="w-5 h-5 text-[#2563EB] shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M12 4v16m-4-12h8m-6 4h4" />
                  <path d="M7 3h10v4l-5 5-5-5V3z" />
                </svg>

                <h3 className="font-inter font-bold text-lg text-[#0F172A]">
                  Preferred Qualifications
                </h3>

              </div>

              <ul className="flex flex-col gap-2.5 min-w-0">

                {preferredQualifications.map((item) => (
                  <li
                    key={item}
                    className="
                      flex
                      items-start
                      gap-3
                      min-w-0
                      text-sm
                      sm:text-base
                      text-[#334155]
                      leading-normal
                    "
                  >

                    <div
                      className="
                        w-4
                        h-4
                        rounded-full
                        bg-[#2563EB]
                        text-white
                        flex
                        items-center
                        justify-center
                        shrink-0
                        mt-1
                      "
                    >

                      <svg
                        className="w-2.5 h-2.5"
                        aria-hidden="true"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="3"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>

                    </div>

                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {item}
                    </span>

                  </li>
                ))}

              </ul>

            </div>

            {/* Eligibility */}
            <div className="space-y-3 pt-1 sm:pt-2 min-w-0">

              <div className="flex items-center gap-2.5">

                <svg
                  className="w-5 h-5 text-[#2563EB] shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 14l9-5-9-5-9 5 9 5z"
                  />

                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0112 20.055a11.952 11.952 0 01-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z"
                  />
                </svg>

                <h3 className="font-inter font-bold text-lg text-[#0F172A]">
                  Who Can Apply
                </h3>

              </div>

              <ul className="flex flex-col gap-2.5 min-w-0">

                {eligibility.map((item) => (
                  <li
                    key={item}
                    className="
                      flex
                      items-start
                      gap-3
                      min-w-0
                      text-sm
                      sm:text-base
                      text-[#334155]
                      leading-normal
                    "
                  >

                    <div
                      className="
                        w-4
                        h-4
                        rounded-full
                        bg-[#2563EB]
                        text-white
                        flex
                        items-center
                        justify-center
                        shrink-0
                        mt-1
                      "
                    >

                      <svg
                        className="w-2.5 h-2.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="3"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>

                    </div>

                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {item}
                    </span>

                  </li>
                ))}

              </ul>

            </div>

            {/* ================= BENEFITS / PERKS ================= */}

            {benefitItems.length > 0 && (
              <div className="space-y-3 pt-1 sm:pt-2 pb-2">

                <div className="flex items-center gap-2.5">

                  <svg
                    aria-hidden="true"
                    className="w-5 h-5 text-[#2563EB]"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                    />
                  </svg>

                  <h3 className="font-inter font-bold text-lg text-[#0F172A]">
                    {isJob ? "Employee Benefits" : "Perks & Benefits"}
                  </h3>

                </div>

                <div className="flex flex-wrap gap-2 min-w-0">
                  {benefitItems.map((benefit, index) => (
                    <span
                      key={`${benefit}-${index}`}
                      className="px-3 py-1.5 bg-[#E8F1FF] text-[#0D6EFD] border border-[#BBD9FF] text-xs font-semibold rounded-md select-none max-w-full wrap-anywhere"
                    >
                      {benefit}
                    </span>
                  ))}
                </div>

              </div>
            )}

          </div>

        </div>

        {/* ================= FOOTER ================= */}

        <div
          className="
            bg-white
            border-t
            border-slate-200/80
            p-3
            sm:px-6
            sm:py-4
            flex
            items-center
            justify-between
            gap-2.5
            sm:gap-3
            shrink-0
            shadow-sm
          "
        >

          <button
            onClick={onClose}
            className="
              w-1/2
              py-2.5
              sm:py-3
              px-3
              sm:px-6
              rounded-lg
              border
              border-slate-200
              text-[#475569]
              font-inter
              font-bold
              text-sm
              sm:text-base
              hover:bg-slate-50
              active:scale-95
              transition-all
              cursor-pointer
            "
          >
            Cancel
          </button>

          <button
            onClick={() => {
              const opp = fullData || opportunity || {};
              const token = tokenStorage.getToken();
              if (!token || !tokenStorage.hasToken()) {
                onClose?.();
                navigate("/candidate-login", {
                  state: {
                    from: window.location.pathname,
                    opportunityId: opp._id || opp.id || opp.slug,
                    opportunityType: isJob ? "job" : "internship",
                  },
                });
                return;
              }

              const workModeStr = String(opp.workMode || opp.mode || "").toLowerCase();
              const isManaged =
                workModeStr.includes("managed") ||
                Boolean(opp.isManaged) ||
                String(opp.badge || "").toLowerCase().includes("managed") ||
                String(type || "").toLowerCase().includes("managed");

              if (isManaged) {
                setIsConfirmManagedOpen(true);
                return;
              }

              onClose?.();
              const oppId = opp._id || opp.id || opp.slug;
              const applyPath = isJob
                ? (oppId ? `/student/opportunities/job/apply/${oppId}` : "/student/opportunities/job/apply")
                : (oppId ? `/student/opportunities/internship/apply/${oppId}` : "/student/opportunities/internship/apply");
              navigate(applyPath, {
                state: { selectedSlug: oppId, jobData: opp, internshipData: opp }
              });
            }}
            className="
              w-1/2
              py-2.5
              sm:py-3
              px-3
              sm:px-6
              rounded-lg
              bg-[linear-gradient(180deg,#003996_0%,#005DF6_100%)]
              hover:opacity-95
              text-white
              font-inter
              font-bold
              text-sm
              sm:text-base
              shadow-md
              hover:shadow-lg
              active:scale-95
              transition-all
              cursor-pointer
              flex
              items-center
              justify-center
              gap-2
            "
          >
            <span>Apply</span>

            <span className="text-base font-inter font-bold">
              &gt;
            </span>
          </button>

        </div>

      </div>

      {isConfirmManagedOpen && (
        <Suspense fallback={null}>
          <ConfirmManagedHiringModal
            isOpen={isConfirmManagedOpen}
            onClose={() => setIsConfirmManagedOpen(false)}
            opportunity={fullData || opportunity}
            opportunityType={isJob ? "JOB" : "INTERNSHIP"}
            onConfirmSuccess={(oppItem) => {
              onClose?.();
              const token = tokenStorage.getToken();
              if (token) {
                const applyPath = isJob
                  ? "/student/opportunities/explore-job/apply"
                  : "/student/opportunities/explore-opprtunity/apply";
                void navigate(applyPath, {
                  state: { selectedSlug: oppItem?._id || oppItem?.id || oppItem?.slug, jobData: oppItem, internshipData: oppItem }
                });
              } else {
                const explorePath = isJob
                  ? `/jobs/${oppItem?.slug || oppItem?._id || oppItem?.id}`
                  : `/internships/${oppItem?.slug || oppItem?._id || oppItem?.id}`;
                void navigate("/candidate-login", { state: { from: explorePath } });
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default OpportunityDetailModal;