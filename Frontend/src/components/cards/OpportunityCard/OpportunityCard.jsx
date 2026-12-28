import { memo } from "react";
import { Link, useLocation } from "react-router-dom";
import CompanyLogo from "../../../features/internships/components/CompanyLogo";
import Badge from "../../Common_ui/Badge/Badge";

import jobIcon from "../../../assets/icons/job_blue.svg";
import locationIcon from "../../../assets/icons/location.svg";
import rsIcon from "../../../assets/icons/rs.svg";

import { formatPackageStr } from "../../../utils/helper/detailsDataHelper";

const OpportunityCard = memo(function OpportunityCard({
  opportunity,
  type = "internship",
  showTypeBadge = false,
  onClick,
}) {
  const { pathname } = useLocation();

  const {
    slug,
    title,
    company,
    location,
    workMode,
    badge,
  } = opportunity;

  const isManaged = Boolean(
    badge?.toLowerCase().includes("managed")
  );
  const isJob =
    opportunity.opportunityType === "JOB" ||
    Boolean(opportunity.package || opportunity.experience) ||
    (type === "job" && !opportunity.stipend);

  const durationOrExperience = isJob
    ? opportunity.experience || "0-1 Year"
    : opportunity.duration || "3 Months";

  const labelDurationOrExperience = isJob
    ? "Experience"
    : "Duration";

  const stipendOrPackage = isJob
    ? opportunity.package || formatPackageStr(opportunity.package, null, null)
    : formatPackageStr(opportunity.package, opportunity.stipend, opportunity.internshipType);

  const labelStipendOrPackage = isJob
    ? "Package"
    : "Stipend";

  const isStudentPortal =
    pathname.startsWith("/student") &&
    !pathname.includes("/student/opportunities/explore");
  const isPremiumPage =
    pathname.includes("premium-opportunities") ||
    pathname.includes("managed");
  const shouldShowTypeBadge = Boolean(showTypeBadge || isPremiumPage);

  const getToUrl = () => {
    const oppId = opportunity._id || opportunity.id || slug;
    if (isStudentPortal) {
      if (pathname.includes("premium-opportunities")) {
        const oppType = isJob ? "job" : "internship";
        return oppId ? `/student/premium-opportunities/${oppType}/${oppId}` : `/student/premium-opportunities`;
      }
      const basePath = isJob
        ? "/student/opportunities/job"
        : "/student/opportunities/internship";
      return oppId ? `${basePath}/${oppId}` : basePath;
    }

    if (pathname.includes("premium-opportunities")) {
      const oppType = isJob ? "job" : "internship";
      return oppId ? `/premium-opportunities/${oppType}/${oppId}` : `/premium-opportunities`;
    }

    return isJob
      ? `/jobs/${oppId || "Explore-job"}`
      : `/internships/${oppId || "explore-internship"}`;
  };

  const toUrl = getToUrl();

  const handleClick = (e) => {
    const selectedText = window.getSelection?.()?.toString().trim();
    if (selectedText) {
      e.preventDefault();
      return;
    }

    if (onClick) {
      if (window.innerWidth < 768) {
        // On mobile, bypass the modal and navigate to the details page directly
        return;
      }
      e.preventDefault();
      onClick(opportunity);
    }
  };

  const rawLocation = typeof location === "string" ? location : (location?.city || "India");
  const cleanLocation = rawLocation
    .replace(/^location:\s*/i, "")
    .split(",")
    .map((p) => p.trim())
    .filter((p, index, arr) => p && arr.findIndex((x) => x.toLowerCase() === p.toLowerCase()) === index)
    .join(", ") || "India";

  return (
    <Link
      to={toUrl}
      state={isStudentPortal ? { selectedSlug: slug } : { selectedSlug: slug, opportunity, jobData: isJob ? opportunity : undefined }}
      onClick={handleClick}
      draggable={false}
      className="
        group
        relative
        flex
        w-full
        shrink-0
        cursor-pointer
        flex-col
        rounded-[16px]
        border
        border-[#DCE7F5]
        p-4
        transition-all
        duration-300
        hover:-translate-y-1
        hover:shadow-[0_6px_14px_rgba(77,167,251,0.25)]
        hover:border-[#93C5FD]
      "
      style={{
        background:
          "linear-gradient(180deg, #BFDBFE 0%, #FFFFFF 100%)",
      }}
    >
      {/* ================= TOP ================= */}

      <div className="flex items-start justify-between shrink-0">
        {/* Company Logo */}
        <CompanyLogo
          company={company}
          logo={opportunity.logo || opportunity.companyLogo || opportunity.companyId?.logo || opportunity.companyId?.companyLogo}
          item={opportunity}
          className="
            h-[60px]
            w-[60px]
            rounded-[12px]
            object-contain
            bg-white
            shadow-sm
          "
        />

        {/* Opportunity Type (Premium Grid / Managed) & Work Mode */}
        <div className="flex items-center gap-1.5 shrink-0">
          {shouldShowTypeBadge && (
            <span
              className={`inline-flex h-[24px] items-center justify-center rounded-[6px] border px-2 text-[10px] font-bold uppercase tracking-[0.4px] whitespace-nowrap ${
                isJob
                  ? "border-indigo-200/80 bg-indigo-50/90 text-indigo-700"
                  : "border-emerald-200/80 bg-emerald-50/90 text-emerald-700"
              }`}
            >
              {isJob ? "Job" : "Internship"}
            </span>
          )}
          <span
            className="
              inline-flex
              h-[24px]
              items-center
              justify-center
              rounded-[6px]
              border
              border-white
              bg-white/60
              px-2
              text-[10px]
              font-bold
              uppercase
              tracking-[0.4px]
              text-[#2563EB]
              whitespace-nowrap
            "
          >
            {workMode || "HYBRID"}
          </span>
        </div>
      </div>

      {/* ================= BADGE ================= */}

      <div className="mt-3 mb-2 min-h-[20px] flex items-center shrink-0">
        <Badge
          type="managed"
          isManaged={isManaged}
          className=""
        />
      </div>

      {/* ================= TITLE & COMPANY ================= */}

      <div className="flex flex-col gap-0.5 w-full shrink-0">
        <h3
          title={title}
          className="
            w-full
            truncate
            text-[16px]
            sm:text-[17px]
            font-extrabold
            leading-normal
            pb-1
            text-[#0B1220]
            transition-colors
            group-hover:text-[#003270]
          "
        >
          {title}
        </h3>
        <p
          title={company}
          className="
            w-full
            truncate
            text-[13px]
            font-medium
            leading-normal
            pb-1
            text-[#9CA3AF]
          "
        >
          {company}
        </p>
      </div>

      {/* ================= DETAILS ================= */}

      <div className="mt-4 flex flex-col gap-2.5 shrink-0">

        {/* Duration / Experience */}

         <div className="flex min-w-0 items-center gap-2">
           <img
             src={jobIcon}
             loading="lazy"
             draggable={false}
             className="h-4 w-4 shrink-0 object-contain"
             alt="Duration/Experience" decoding="async" />

          <span
            className="
              truncate
              text-[13px]
              font-normal
              text-[#334155]
            "
          >
            {labelDurationOrExperience}:{" "}
            <strong className="font-bold text-[#4B5563]">
              {durationOrExperience}
            </strong>
          </span>
        </div>

        {/* Location */}

        <div className="flex min-w-0 items-center gap-2">
          <img
            src={locationIcon}
            loading="lazy"
            draggable={false}
            className="h-4 w-4 shrink-0 object-contain"
            alt="Location" decoding="async" />

          <span
            title={`Location: ${cleanLocation}`}
            className="
              truncate
              text-[13px]
              font-normal
              text-[#334155]
            "
          >
            Location:{" "}
            <strong className="font-bold text-[#4B5563]">
              {cleanLocation}
            </strong>
          </span>
        </div>

        {/* Package / Stipend */}

        <div className="flex min-w-0 items-center gap-2">
          <img
            src={rsIcon}
            loading="lazy"
            draggable={false}
            className="h-4 w-4 shrink-0 object-contain"
            alt="Stipend/Package" decoding="async" />

          <span
            className="
              truncate
              text-[13px]
              font-normal
              text-[#334155]
            "
          >
            {labelStipendOrPackage}:{" "}
            <strong className="font-bold text-[#4B5563]">
              {stipendOrPackage}
            </strong>
          </span>
        </div>
      </div>

      {/* ================= CTA ================= */}

      <div className="mt-auto pt-4 shrink-0">
        <div
          className="
            flex
            h-[46px]
            w-full
            items-center
            justify-center
            rounded-[14px]
            bg-[#F9FAFB]
          "
        >
          <span
            className="
              flex
              items-center
              justify-center
              gap-2
              text-[12px]
              font-bold
              text-[#2563EB]
            "
          >
            Explore Opportunity

            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              aria-hidden="true"
              className="
                h-4
                w-4
                shrink-0
                transition-transform
                duration-300
                group-hover:translate-x-1
              "
            >
              <path
                d="M5 12h14M12 5l7 7-7 7"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>
      </div>
    </Link>
  );
});

export default OpportunityCard;