import { useState, useEffect, Suspense, lazy } from "react";
import { useNavigate } from "react-router-dom";
import { useSEO } from "../../../hooks/useSEO";

import BackButton from "./components/BackButton";
import HeroSection from "./components/HeroSection";
import MetaInformation from "./components/MetaInformation";
import TimelinesBlock from "./components/TimelinesBlock";
import DescriptionSection from "./components/DescriptionSection";
import BenefitsSection from "./components/BenefitsSection";
import ApplyModal from "./components/ApplyModal";
import Button from "../../Common_ui/Button/Button";
import { formatPackageStr } from "../../../utils/helper/detailsDataHelper";
import { resolvePreferredOrSkills } from "../../Common_ui/richTextUtils";
import { isDeadlineExpired } from "../../../utils/helper/opportunityFormatter";
import { isTokenValid, getUserRole } from "../../../routes/authUtils";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import { normalizeRole } from "../../../utils/helper/roleUtils";

const isAuthenticatedAdmin = () => {
  const token = tokenStorage.getToken();
  if (!token || !isTokenValid(token)) return false;
  const activeRole = String(getUserRole() || "").toLowerCase();
  return activeRole === "admin" || normalizeRole(activeRole) === "subadmin";
};

const resolveFallbackListingUrl = (isJob) => {
  if (isAuthenticatedAdmin()) {
    return "/admin/total-vacancies";
  }
  const isPremium =
    typeof window !== "undefined" &&
    window.location.pathname.includes("premium-opportunities");
  if (isPremium) return "/premium-opportunities";
  return isJob ? "/jobs" : "/internships";
};

const ShareApplyModal = lazy(() => import("../../Common_ui/Modal/ShareApplyModal"));


function formatDateForSchema(dateStr) {
  if (!dateStr) return "";
  const cleanDate = dateStr.split("T")[0];
  const parts = cleanDate.split("-");
  if (parts.length !== 3) return dateStr;
  if (parts[0].length === 4) return cleanDate;
  if (parts[2].length === 4) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return cleanDate;
}

function getJobSchema(opportunity, isJob, origin) {
  if (!opportunity) return null;
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    "title": opportunity.title,
    "description": opportunity.description,
    "datePosted": opportunity.datePosted ? formatDateForSchema(opportunity.datePosted) : "",
    "validThrough": opportunity.applicationDeadline ? formatDateForSchema(opportunity.applicationDeadline) : "",
    "employmentType": isJob ? "FULL_TIME" : "INTERN",
    "hiringOrganization": {
      "@type": "Organization",
      "name": opportunity.company,
      "sameAs": origin
    },
    "jobLocation": {
      "@type": "Place",
      "address": {
        "@type": "PostalAddress",
        "addressLocality": opportunity.location,
        "addressCountry": "IN"
      }
    },
    "baseSalary": {
      "@type": "MonetaryAmount",
      "currency": "INR",
      "value": {
        "@type": "QuantitativeValue",
        "value": isJob ? opportunity.package : opportunity.stipend,
        "unitText": isJob ? "YEAR" : "MONTH"
      }
    }
  };
}

function getSEOConfig(opportunity, isJob, href, jobSchema) {
  if (!opportunity) {
    return {
      title: "Opportunity Details | Hireshala",
      description: "Opportunity details and requirements.",
      canonical: href,
      ogTitle: "Opportunity Details",
      ogDescription: "Details for active openings.",
      ogType: "article",
      schema: null
    };
  }

  const roleText = isJob ? "Job" : "Internship";
  const salaryText = isJob ? "Package" : "Stipend";
  const salaryVal = isJob ? opportunity.package : opportunity.stipend;
  const timeText = isJob ? "Experience" : "Duration";
  const timeVal = isJob ? opportunity.experience : opportunity.duration;

  return {
    title: `${opportunity.title} ${roleText} at ${opportunity.company} | Hireshala`,
    description: `Apply for ${opportunity.title} at ${opportunity.company} in ${opportunity.location}. ${salaryText}: ${salaryVal}, ${timeText}: ${timeVal}.`,
    canonical: href,
    ogTitle: `${opportunity.title} - ${opportunity.company}`,
    ogDescription: `Join ${opportunity.company} as a ${opportunity.title}. Review role details and submit your application today.`,
    ogType: "article",
    schema: jobSchema
  };
}

function OpportunityNotFound({ isJob, onBackClick }) {
  const titleText = isJob ? "Job Opportunity Not Found" : "Internship Opportunity Not Found";
  const descText = isJob
    ? "The job link you clicked may have expired, or the listing has been taken down by the company."
    : "The internship link you clicked may have expired, or the listing has been taken down by the company.";

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F9FD]">
      <main className="grow flex flex-col items-center justify-center pt-24 px-6 text-center">
        <svg viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" className="w-16 h-16 mb-4" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">{titleText}</h2>
        <p className="text-slate-500 mb-6 max-w-sm">{descText}</p>
        <button
          type="button"
          onClick={onBackClick}
          className="px-6 h-12 bg-[#012C95] hover:bg-[#002275] text-white rounded-xl font-bold shadow-md cursor-pointer transition-all"
        >
          Back to Listing
        </button>
      </main>
    </div>
  );
}

  export default function OpportunityDetailsLayout({
  opportunity,
  type = "internship",
  isLoading = false
}) {
  const navigate = useNavigate();
  const isJob = type === "job";
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isShareApplyModalOpen, setIsShareApplyModalOpen] = useState(false);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [opportunity?.slug]);

  const jobSchema = getJobSchema(opportunity, isJob, window.location.origin);
  useSEO(getSEOConfig(opportunity, isJob, window.location.href, jobSchema));

 if (isLoading) {
  return (
    <div className="flex flex-col min-h-screen bg-[#F5F9FD]">
      <main className="grow flex items-center justify-center pt-24 px-6">
        <p className="text-slate-500">
          Loading opportunity details...
        </p>
      </main>
    </div>
  );
}

if (!opportunity || isDeadlineExpired(opportunity)) {
    const listUrl = resolveFallbackListingUrl(isJob);
    return <OpportunityNotFound isJob={isJob} onBackClick={() => navigate(listUrl)} />;
  }

  const {
    title,
    company,
    location,
    workMode,
    badge,
    description,
    responsibilities,
    qualifications,
    preferredQualifications,
    preferred,
    skills,
    benefits,
    datePosted,
    applicationDeadline,
    numberOfOpenings
  } = opportunity;

  const primaryPreferred =
    (Array.isArray(qualifications) && qualifications.length > 0 && qualifications) ||
    (Array.isArray(preferredQualifications) && preferredQualifications.length > 0 && preferredQualifications) ||
    (Array.isArray(preferred) && preferred.length > 0 && preferred) ||
    [];
  const resolvedQualifications = resolvePreferredOrSkills(
    primaryPreferred.length > 0 && Array.isArray(skills) && skills.length > 0
      ? [...primaryPreferred, ...skills.filter((s) => !primaryPreferred.includes(s))]
      : primaryPreferred,
    skills
  );

  const isManaged = badge?.toLowerCase().includes("managed");
  const durationOrExperience = isJob ? opportunity.experience : opportunity.duration;
  const labelDurationOrExperience = isJob ? "Experience" : "Duration";
  const stipendOrPackage = formatPackageStr(
    opportunity.package,
    opportunity.stipend,
    opportunity.internshipType
  );
  const labelStipendOrPackage = isJob ? "Package" : "Stipend";

  const handleBackClick = () => {
    if (window.history.state?.idx > 0) {
      void navigate(-1);
    } else {
      void navigate(resolveFallbackListingUrl(isJob));
    }
  };
  const handleApplyClick = () => {
    void navigate("/candidate-login", {
      state: { from: window.location.pathname },
    });
//   const token = localStorage.getItem("token"); // use your real token key
//   if (!token) {
//     void navigate("/candidate-login", {
//       state: { from: window.location.pathname },
//     });
//   } else {
//     setIsApplyModalOpen(true); // your existing ApplyModal
//   }
   };

  let shareUrl = "";
  if (typeof window !== "undefined") {
    const opportunityId = opportunity._id || opportunity.id;
    const opportunityType = type === "job" ? "job" : "internship";
    const isPremium = window.location.pathname.includes("premium-opportunities");
    const basePath = isPremium
      ? `/premium-opportunities/${opportunityType}`
      : opportunityType === "job"
        ? "/jobs"
        : "/internships";
    shareUrl = opportunityId
      ? `${window.location.origin}${basePath}/${opportunityId}`
      : window.location.href;
  }

  return (
    <div className="flex flex-col min-h-screen bg-[#F5F9FD] pb-20 select-none overflow-x-hidden">
      <main className="relative grow max-w-6xl w-full mx-auto px-4 sm:px-6 md:px-8 pt-8 pb-12 flex flex-col gap-4">
        {/* Back button: above the container by default, beside it on very wide screens */}
        <div className="2xl:absolute 2xl:-left-28 2xl:top-10">
          <BackButton onClick={handleBackClick} />
        </div>

        {/* Main Details Container */}
        <div
          className="w-full min-w-0 border border-[#B4D5FF] rounded-2xl sm:rounded-3xl p-5 sm:p-8 md:p-10 shadow-sm relative mt-2"
          style={{ background: 'linear-gradient(180deg, #BFDBFE 0%, #C4DEFE 7.14%, #C8E0FE 14.29%, #CDE3FE 21.43%, #D1E5FF 28.57%, #D6E8FF 35.71%, #DAEBFF 42.86%, #DFEDFF 50%, #E3F0FF 57.14%, #E8F2FF 64.29%, #EDF5FF 71.43%, #F1F7FF 78.57%, #F6FAFF 85.71%, #FAFCFF 92.86%, #FFFFFF 100%)' }}
        >
          <HeroSection
            company={company}
            logo={opportunity.logo || opportunity.companyLogo || opportunity.companyId?.logo || opportunity.companyId?.companyLogo}
            item={opportunity}
            title={title}
            isManaged={isManaged}
            workMode={workMode}
            onShareClick={() => setIsShareApplyModalOpen(true)}
          />

          <div className="flex flex-col lg:flex-row items-stretch gap-5 mt-1 sm:mt-0 min-w-0">
            <div className="lg:w-[80%] min-w-0">
              <MetaInformation
                labelDurationOrExperience={labelDurationOrExperience}
                durationOrExperience={durationOrExperience}
                location={location}
                labelStipendOrPackage={labelStipendOrPackage}
                stipendOrPackage={stipendOrPackage}
                numberOfOpenings={numberOfOpenings}
              />
            </div>

            <div className="lg:w-[20%] hidden sm:flex items-center justify-center">
              <Button
                variant="custom"
                onClick={handleApplyClick}
                className="w-full h-15 mt-5 text-white rounded-lg hover:scale-[1.02]"
                style={{
                  background: 'linear-gradient(180deg, #003996 0%, #005DF6 100%)',
                  fontFamily: '"Hanken Grotesk", sans-serif',
                  fontWeight: 700,
                  fontSize: '20px',
                  lineHeight: '28px',
                  letterSpacing: '0px',
                  textAlign: 'center',
                  verticalAlign: 'middle'
                }}
              >
                Apply
              </Button>
            </div>
          </div>

          <div className="mt-4 sm:mt-6 mb-6">
            <TimelinesBlock
              datePosted={datePosted}
              applicationDeadline={applicationDeadline}
            />
          </div>

          {/* Mobile Apply & Share Buttons */}
          <div className="sm:hidden flex flex-col gap-3 mt-5">
            <Button
              variant="custom"
              onClick={handleApplyClick}
              className="w-full h-[46px] text-white rounded-[8px] hover:scale-[1.02] flex items-center justify-center"
              style={{
                background: 'linear-gradient(180deg, #003996 0%, #005DF6 100%)',
                fontFamily: '"Hanken Grotesk", sans-serif',
                fontWeight: 600,
                fontSize: '16px',
                textAlign: 'center',
              }}
            >
              Apply
            </Button>
            <Button
              variant="custom"
              onClick={() => setIsShareApplyModalOpen(true)}
              className="w-full h-[46px] rounded-[8px] font-['Hanken_Grotesk'] font-bold text-[16px] text-[#0D6EFD] bg-white border-0 flex items-center justify-center"
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="#0D6EFD" strokeWidth="2.5" className="w-4 h-4 mr-1" aria-hidden="true">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                  <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
              }
            >
              Share
            </Button>
          </div>

          {/* Desktop Content Details */}
          <div className="hidden sm:block mt-8 min-w-0">
            <DescriptionSection
              description={description}
              responsibilities={responsibilities}
              qualifications={resolvedQualifications}
            />
            <BenefitsSection
              isJob={isJob}
              benefits={benefits}
            />

            {/* Bottom Apply Button */}
            <div className="mt-12 pt-8 border-t border-slate-200/80 flex items-center justify-center">
              <Button
                variant="custom"
                onClick={handleApplyClick}
                className="w-full sm:w-64 h-14 text-white rounded-xl hover:scale-[1.02] shadow-md transition-all flex items-center justify-center cursor-pointer"
                style={{
                  background: 'linear-gradient(180deg, #003996 0%, #005DF6 100%)',
                  fontFamily: '"Hanken Grotesk", sans-serif',
                  fontWeight: 700,
                  fontSize: '20px',
                  lineHeight: '28px',
                  letterSpacing: '0px',
                  textAlign: 'center',
                  verticalAlign: 'middle',
                }}
              >
                Apply
              </Button>
            </div>
          </div>
        </div>

        {/* Mobile Content Details (White background) */}
        <div className="sm:hidden w-full min-w-0 px-1 mt-4">
          <DescriptionSection
            description={description}
            responsibilities={responsibilities}
            qualifications={resolvedQualifications}
          />
          <BenefitsSection
            isJob={isJob}
            benefits={benefits}
          />

          {/* Bottom Mobile Apply Button */}
          <div className="mt-8 pt-4 pb-6 flex flex-col gap-3">
            <Button
              variant="custom"
              onClick={handleApplyClick}
              className="w-full h-[46px] text-white rounded-[8px] hover:scale-[1.02] flex items-center justify-center cursor-pointer shadow-md"
              style={{
                background: 'linear-gradient(180deg, #003996 0%, #005DF6 100%)',
                fontFamily: '"Hanken Grotesk", sans-serif',
                fontWeight: 600,
                fontSize: '16px',
                textAlign: 'center',
              }}
            >
              Apply
            </Button>
          </div>
        </div>
      </main>

      <ApplyModal
        isOpen={isApplyModalOpen}
        onClose={() => setIsApplyModalOpen(false)}
        title={title}
        company={company}
        opportunityId={opportunity._id || opportunity.id}
        type={type}
      />

      {isShareApplyModalOpen && (
        <Suspense fallback={null}>
          <ShareApplyModal
            item={opportunity}
            title={title}
            company={company}
            logo={opportunity?.logo || opportunity?.companyLogo}
            badge={badge}
            shareUrl={shareUrl}
            isOpen={isShareApplyModalOpen}
            onClose={() => setIsShareApplyModalOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}