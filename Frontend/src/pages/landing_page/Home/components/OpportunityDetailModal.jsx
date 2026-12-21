import React, { useEffect, useState, lazy, Suspense } from 'react';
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

import icon1intern from '../../../../assets/icons/popup-icon/icon1intern.svg';
import icon2intern from '../../../../assets/icons/popup-icon/icon2intern.svg';
import icon3intern from '../../../../assets/icons/popup-icon/icon3intern.svg';
import icon4intern from '../../../../assets/icons/popup-icon/icon4intern.svg';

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
      setFullData(null);
      return;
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
    setFullData(initialFormatted);

    if (!targetId) return;

    const fetchFn = isJobType ? getPublicJobById : getPublicInternshipById;
    fetchFn(targetId)
      .then((res) => {
        const rawObj = res?.data?.data?.job || res?.data?.data?.internship || res?.data?.data || res?.data;
        if (res?.success && rawObj) {
          const fullFormatted = buildOpportunityObject(rawObj, targetId, categoryType);
          setFullData(fullFormatted);
        }
      })
      .catch((err) => {
        console.error("Error fetching opportunity detail in modal:", err);
      });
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

  const defaultAboutRole = isJob
    ? "Join our team to build scalable, high-quality software products."
    : "Join our team for an exciting internship experience.";
  const aboutRole = opp.aboutTheRole || opp.about || opp.description || opp.aboutRole || defaultAboutRole;

  // Safe list normalizer using formatArrayText
  const toList = (val, defaultList = []) => {
    if (!val) return defaultList;
    const formatted = formatArrayText(val);
    return formatted.length > 0 ? formatted : defaultList;
  };

  const responsibilities = toList(
    opp.roleResponsibilities || opp.rolesAndResponsibilities || opp.responsibilities,
    [
      "Collaborate with developers and product teams to build impactful solutions.",
      "Write clean, efficient, and maintainable code under guidance.",
      "Assist in designing, developing, testing, and deploying software applications."
    ]
  );

  const requirements = toList(
    opp.requirements || opp.qualifications || opp.skills,
    [
      "Basics of Data Structures & Algorithms",
      "Proficiency in JavaScript / Java / Python or C++",
      "Strong problem-solving & analytical skills"
    ]
  );

  const preferredQualifications = toList(
    opp.preferredQualifications || opp.preferredQualification || opp.preferred,
    [
      "Understanding of OOPs concepts and databases",
      "Interest in emerging technologies and product development."
    ]
  );

  const eligibility = toList(
    opp.eligibility,
    [
      "Open to freshers and early-career engineers.",
      "Available for full-time commitment."
    ]
  );

  // Internship perks
  const defaultPerks = [
    {
      title: "Real-world Project Exposure",
      icon: icon1intern
    },
    {
      title: "Mentorship from Industry Experts",
      icon: icon2intern
    },
    {
      title: "Certificate of Internship",
      icon: icon3intern
    },
    {
      title: "Performance-based Stipend",
      icon: icon4intern
    }
  ];

  // Job benefits
  const defaultJobBenefits = [
    {
      title: "Health Insurance",
      icon: (
        <svg
          className="w-5 h-5 text-[#2563EB]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )
    },
    {
      title: "Paid Leaves",
      icon: (
        <svg
          className="w-5 h-5 text-[#2563EB]"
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
      )
    },
    {
      title: "Flexible Hours",
      icon: (
        <svg
          className="w-5 h-5 text-[#2563EB]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )
    },
    {
      title: "Remote Work",
      icon: (
        <svg
          className="w-5 h-5 text-[#2563EB]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5v10a2 2 0 002 2z"
          />
        </svg>
      )
    },
    {
      title: "L&D Budget",
      icon: (
        <svg
          className="w-5 h-5 text-[#2563EB]"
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
      )
    }
  ];

  const defaultHiringHighlights = [
    {
      title: "Fast Hiring",
      icon: (
        <svg
          className="w-4.5 h-4.5 text-[#2563EB]"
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
      )
    },
    {
      title: "Immediate Joiners",
      icon: (
        <svg
          className="w-4.5 h-4.5 text-[#2563EB]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )
    },
    {
      title: "Career Growth",
      icon: (
        <svg
          className="w-4.5 h-4.5 text-[#2563EB]"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
          />
        </svg>
      )
    }
  ];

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
        items-center
        justify-center
        p-2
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
          h-[calc(100dvh-1rem)]
          sm:h-auto
          sm:max-h-[90vh]
          bg-white
          rounded-[20px]
          sm:rounded-[28px]
          shadow-2xl
          overflow-hidden
          flex
          flex-col
          animate-scale-up
          border
          border-slate-100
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
              sm:p-8
              relative
              border-b
              border-[#BFDBFE]
            "
            style={{
              background:
                "linear-gradient(180deg, #DCEBFE 0%, #EFF6FE 100%)"
            }}
          >

            {/* Logo + Work Mode */}
            <div className="flex items-start justify-between gap-3 mb-3">

              <CompanyLogo
                company={company}
                logo={opportunity.logo || opportunity.companyLogo || opportunity.companyId?.logo || opportunity.companyId?.companyLogo}
                item={opportunity}
                className="
                  w-14
                  h-14
                  sm:w-20
                  sm:h-20
                  rounded-2xl
                  object-contain
                  shrink-0
                "
              />

              <span
                className="
                  font-inter
                  font-bold
                  text-[9px]
                  sm:text-[10px]
                  text-[#2563EB]
                  uppercase
                  shrink-0
                "
                style={{
                  background: "#FFFFFF80",
                  borderRadius: "4px",
                  padding: "4px 7px",
                  lineHeight: "15px",
                  letterSpacing: "0.5px"
                }}
              >
                {workMode}
              </span>

            </div>

            {/* Title */}
            <h2
              className="
                font-inter
                font-bold
                text-xl
                sm:text-[26px]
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
                  text-sm
                  sm:text-base
                  text-[#64748B]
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
              className="
                sticky
                top-0
                z-30
                -mx-1
                px-1
                py-1
                bg-[#EFF6FE]/95
                backdrop-blur-sm
              "
            >

              <div
                className="
                  w-full
                  bg-white
                  rounded-xl
                  sm:rounded-2xl
                  p-2
                  sm:p-4
                  shadow-sm
                  border
                  border-slate-200/60
                 grid
                  grid-cols-[36%_28%_36%]
                  gap-1
                  sm:gap-0
                  items-stretch
                  w-full
                "
              >

                {/* ================= LOCATION ================= */}

                <div
                  className="
                    flex
                    flex-col
                    sm:flex-row
                    items-center
                    sm:items-center
                    justify-center
                    sm:justify-start
                    gap-1
                    sm:gap-3
                    min-w-0
                    w-full
                    px-0.5
                  "
                >

                  <div
                    className="
                      w-7
                      h-7
                      sm:w-10
                      sm:h-10
                      rounded-lg
                      sm:rounded-xl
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

                  <div className="flex flex-col min-w-0 flex-1 w-full items-center sm:items-start text-center sm:text-left">

                    <span
                      className="
                        font-inter
                        font-bold
                        text-[7px]
                        sm:text-[11px]
                        tracking-wider
                        text-[#434654]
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
                        text-[8px]
                        sm:text-sm
                        text-[#0F172A]
                        leading-tight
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
                    flex-col
                    sm:flex-row
                    items-center
                    sm:items-center
                    justify-center
                    sm:justify-center
                    gap-1
                    sm:gap-3
                    min-w-0
                    w-full
                    border-l
                    border-slate-100
                    pl-1
                    sm:pl-4
                    pr-1
                  "
                >

                  <div
                    className="
                      w-7
                      h-7
                      sm:w-10
                      sm:h-10
                      rounded-lg
                      sm:rounded-xl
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

                  <div className="flex flex-col min-w-0 flex-1 w-full items-center sm:items-start text-center sm:text-left">

                    <span
                      className="
                        font-inter
                        font-bold
                        text-[7px]
                        sm:text-[11px]
                        tracking-wider
                        text-[#434654]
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
                        text-[8px]
                        sm:text-sm
                        text-[#0F172A]
                        leading-tight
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
                    flex-col
                    sm:flex-row
                    items-center
                    sm:items-center
                    justify-center
                    sm:justify-end
                    gap-1
                    sm:gap-3
                    min-w-0
                    w-full
                    border-l
                    border-slate-100
                    pl-1
                    sm:pl-4
                    pr-1
                  "
                >

                  <div
                    className="
                      w-7
                      h-7
                      sm:w-10
                      sm:h-10
                      rounded-lg
                      sm:rounded-xl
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

                  <div className="flex flex-col min-w-0 flex-1 w-full items-center sm:items-start text-center sm:text-left">

                    <span
                      className="
                        font-inter
                        font-bold
                        text-[7px]
                        sm:text-[11px]
                        tracking-wider
                        text-[#434654]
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
                        text-[8px]
                        sm:text-sm
                        text-[#0F172A]
                        leading-tight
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
                sm:mt-4
                grid
                grid-cols-1
                sm:flex
                sm:flex-wrap
                sm:justify-between
                text-[10px]
                sm:text-[13px]
                font-bold
                text-[#475569]
                gap-1.5
                sm:gap-2
                px-1
              "
            >

              <div>
                Number Of Opening:{" "}
                <span className="font-bold text-[#0F172A]">
                  {numberOfOpenings}
                </span>
              </div>

              <div>
                Date Posted:{" "}
                <span className="font-bold text-black">
                  {formatDate(datePosted)}
                </span>
              </div>

              <div>
                Application End:{" "}
                <span className="font-bold text-black">
                  {formatDate(applicationEnd)}
                </span>
              </div>

            </div>

          </div>

          {/* ================= BODY ================= */}

          <div
            className="
              p-4
              sm:p-8
              space-y-6
              bg-white
              min-w-0
            "
          >

            {/* About */}
            <div className="space-y-2 pt-1 sm:pt-2 min-w-0">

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

            </div>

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

            {/* ================= JOB ================= */}

            {isJob ? (
              <>

                {/* Employee Benefits */}
                <div className="space-y-3 pt-1 sm:pt-2">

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
                      Employee Benefits
                    </h3>

                  </div>

                  <div className="flex flex-wrap gap-2.5 min-w-0">
                    {defaultJobBenefits.map((benefit) => (
                      <span
                        key={benefit.title}
                        className="px-4 py-1.5 bg-[#E8F1FF] text-[#0D6EFD] border border-[#BBD9FF] text-xs font-semibold rounded-full select-none max-w-full wrap-anywhere"
                      >
                        {benefit.title}
                      </span>
                    ))}
                  </div>

                </div>



              </>
            ) : (

              /* ================= INTERNSHIP ================= */

              <div className="space-y-3 pt-1 sm:pt-2 pb-4">

                <div className="flex items-center gap-2.5">

                  <svg
                    className="w-5 h-5 text-[#2563EB]"
                    aria-hidden="true"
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
                    Perks & Benefits
                  </h3>

                </div>

                <div className="flex flex-wrap gap-2.5 min-w-0">
                  {defaultPerks.map((perk) => (
                    <span
                      key={perk.title}
                      className="px-4 py-1.5 bg-[#E8F1FF] text-[#0D6EFD] border border-[#BBD9FF] text-xs font-semibold rounded-full select-none max-w-full wrap-anywhere"
                    >
                      {perk.title}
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
            sm:p-5
            flex
            items-center
            justify-between
            gap-2.5
            sm:gap-4
            shrink-0
            shadow-lg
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
              rounded-xl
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
              rounded-xl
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