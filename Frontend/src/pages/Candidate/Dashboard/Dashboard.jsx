import { useEffect, useState, useMemo } from "react";
import { Link, useOutletContext } from "react-router-dom";
import ProfileCompletionCard from "./component/ProfileCompletionCard";
import AnimatedPromoBanner from "./component/AnimatedPromoBanner";
import OpportunityCard from "../../../components/cards/OpportunityCard/OpportunityCard";
import { getOpportunityGridConfig } from "../../../components/cards/OpportunityCard/opportunityUtils";
import { getCandidateDashboard } from "../../../services/candidate/candidateServices";
import { useCandidateProfile } from "../../../hooks/useCandidateProfile";
import { useJobs } from "../../../features/jobs/hooks/useJobs";
import { useInternships } from "../../../features/internships/hooks/useInternships";
import { isDeadlineExpired, isManagedOpportunity } from "../../../utils/helper/opportunityFormatter";
import { Briefcase, ChevronRight } from "lucide-react";


function CardWrapper({ item, type, isMobile, cardFix }) {
  // cardFix targets the card's <a> as a DIRECT child — no extra div in between
  if (isMobile) {
    return (
      <div className="w-[280px] shrink-0 snap-start flex justify-center">
        <OpportunityCard opportunity={item} type={type} />
      </div>
    );
  }

  return (
    <div className={`w-full min-w-0 flex justify-center ${cardFix}`}>
      <OpportunityCard opportunity={item} type={type} />
    </div>
  );
}

/* ── Responsive Card Section Component ── */
function CardCarouselSection({
  title,
  subtitle,
  viewAllLink,
  items,
  type,
  isSidebarOpen,
  isLoading = false,
  error = null,
}) {
  // Same columns / gap / card styling the internships page uses
  const { gridCols, gridGap, cardFix } = getOpportunityGridConfig(isSidebarOpen);

  const safeItems = Array.isArray(items) ? items : [];
  const opportunityLabel =
    { internship: "internships", job: "jobs" }[type] || "opportunities";

  // Always show up to 4 opportunity cards on desktop (Internships, Jobs, Premium)
  const cardCount = 4;
  const desktopItems = safeItems.slice(0, cardCount);

  return (
    <section className="mt-6 md:mt-8 w-full flex flex-col shrink-0 transition-all duration-300">
      {/* Header */}
      <div className="mb-4 md:mb-6 w-full shrink-0">
        <div className="flex items-center justify-between w-full">
          <h2 className="text-[18px] sm:text-[22px] font-bold leading-[28px] text-[#1E293B]">
            {title}
          </h2>
          <Link
            to={viewAllLink}
            className="text-[14px] sm:text-[16px] font-semibold leading-[28px] text-[#003366] hover:text-[#002244] flex items-center gap-1 transition-colors shrink-0"
          >
            <span>View All</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
        <p className="text-[12px] sm:text-[14px] font-normal leading-[16px] text-[#64748B] mt-1">
          {subtitle}
        </p>
      </div>

      {isLoading ? (
        <div aria-label={`Loading ${opportunityLabel}`} className="w-full bg-[#F8FAFC] border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 animate-pulse text-center">
          <p className="text-[14px] font-semibold text-[#64748B]">Loading {opportunityLabel}...</p>
        </div>
      ) : error ? (
        <div role="alert" className="w-full bg-red-50/30 border border-red-100 rounded-2xl p-6 sm:p-8 text-center">
          <p className="text-[14px] font-semibold text-[#334155]">Unable to load {opportunityLabel}</p>
          <p className="text-[12px] text-[#64748B] mt-1">{error}</p>
        </div>
      ) : safeItems.length === 0 ? (
        <div className="w-full bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center my-2">
          <div className="w-10 h-10 rounded-full bg-[#EFF6FF] flex items-center justify-center mb-2.5">
            <Briefcase className="w-5 h-5 text-[#2563EB]" />
          </div>
          <p className="text-[14px] sm:text-[15px] font-semibold text-[#334155]">
            No {opportunityLabel} available right now
          </p>
          <p className="text-[12px] sm:text-[13px] text-[#64748B] mt-1 max-w-[340px]">
            We're constantly updating our listings. Please check back soon or explore our other opportunities.
          </p>
          <Link
            to={viewAllLink}
            className="mt-3.5 inline-flex items-center gap-1.5 text-[12px] sm:text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
          >
            <span>Explore all {opportunityLabel}</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Mobile View (< sm): Horizontal scroll snap with next-card peek */}
          <div
            className="flex sm:hidden w-full items-stretch justify-start gap-3.5 px-0.5 overflow-x-auto snap-x snap-mandatory [&::-webkit-scrollbar]:hidden py-2 pb-3"
            style={{
              scrollbarWidth: "none",
              msOverflowStyle: "none",
            }}
          >
            {safeItems.slice(0, 4).map((item, idx) => (
              <CardWrapper
                key={`${type}-mobile-${item.id || item._id || item.slug || item.title || idx}-${idx}`}
                item={item}
                type={type}
                isMobile
              />
            ))}
          </div>
          {safeItems.length > 1 && (
            <div className="flex sm:hidden items-center justify-end gap-1 text-[11px] font-medium text-slate-400 pr-0.5 pb-1 select-none">
              <span>Swipe for more</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#005DF6]" aria-hidden="true" />
            </div>
          )}

          {/* Tablet & Desktop View (sm+): 4-column row on xl+ so all 4 cards fit */}
          <div
            className={`hidden sm:grid w-full py-2 pb-4 ${gridCols.replace(
              "xl:grid-cols-3 2xl:grid-cols-4",
              "xl:grid-cols-4"
            )} ${gridGap}`}
          >
            {desktopItems.map((item, idx) => (
              <CardWrapper
                key={`${type}-desktop-${item.id || item._id || item.slug || item.title || idx}-${idx}`}
                item={item}
                type={type}
                isMobile={false}
                cardFix={cardFix}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * StudentPostLoginDashboard
 */
export default function StudentPostLoginDashboard() {
  const context = useOutletContext();
  const isSidebarOpen = context?.isSidebarOpen ?? true;

  const { allJobs, isLoading: jobsLoading, error: jobsError } = useJobs();
  const { allInternships, isLoading: internshipsLoading, error: internshipsError } = useInternships();

  const activeJobs = useMemo(() => {
    return (Array.isArray(allJobs) ? allJobs : []).filter((j) => !isDeadlineExpired(j));
  }, [allJobs]);

  const activeInternships = useMemo(() => {
    return (Array.isArray(allInternships) ? allInternships : []).filter((j) => !isDeadlineExpired(j));
  }, [allInternships]);

  const candidateInternships = useMemo(() => {
    return activeInternships.filter((j) => !isManagedOpportunity(j));
  }, [activeInternships]);

  const candidateJobs = useMemo(() => {
    return activeJobs.filter((j) => !isManagedOpportunity(j));
  }, [activeJobs]);

  const candidateManaged = useMemo(() => {
    return [...activeInternships, ...activeJobs].filter(isManagedOpportunity);
  }, [activeInternships, activeJobs]);

  const [dashboardData, setDashboardData] = useState(null);
  const { profile, isLoading: isProfileLoading, error: profileError } =
    useCandidateProfile();
  const completionPercentage = profile.completionPercentage;

  useEffect(() => {
    const fetchProgress = async () => {
      try {
        const dashRes = await getCandidateDashboard();
        const dashObj = dashRes?.success
          ? dashRes.data?.data || dashRes.data
          : null;

        if (dashObj) {
          setDashboardData(dashObj);
        }
      } catch (error) {
        console.error("Failed to fetch candidate dashboard:", error);
      }
    };
    void fetchProgress();
  }, []);

  const firstName = isProfileLoading
    ? "Loading..."
    : profileError || !profile.firstName
      ? "Profile unavailable"
      : profile.firstName;



  return (
    <div className="flex-1 min-h-screen bg-white py-4 sm:py-8 px-4 sm:px-8 lg:px-[48px] w-full flex flex-col items-center overflow-x-hidden">
      {/* Separate Full-Width Stretched Container for Welcome Heading */}
      <div className="w-full mb-4 sm:mb-6">
        <div className="w-full flex flex-col gap-1.5 shrink-0">
          <h1 className="w-full text-left text-[24px] sm:text-[36px] font-bold leading-[1.2] tracking-[-0.01em] text-[#0F172A]">
            Welcome back, {firstName} 👋
          </h1>
          <p className="w-full text-left text-[14px] sm:text-[17px] font-normal leading-[1.5] text-[#64748B]">
            We're excited to have you here. Let's take the next step toward
            building your career.
          </p>
        </div>
      </div>

      {/* Separate Full-Width Stretched Container for Complete Your Profile Card */}
      <div className="w-full">
        <ProfileCompletionCard
          percentage={completionPercentage}
          dashboardData={dashboardData}
        />
      </div>

      {/* Separate Full-Width Stretched Container for Promotional Banner */}
      <div className="w-full mb-6">
        <AnimatedPromoBanner />
      </div>
      {!isProfileLoading && completionPercentage === null && (
        <p role="status" className="w-full text-sm text-slate-600">
          Profile completion is unavailable.
        </p>
      )}

      {/* Separate Full-Width Stretched Container for Complete Your Profile Card */}
{/* <div className={`w-full mb-6 ${isProfileComplete ? "order-last mt-6" : ""}`}>
  <ProfileCompletionCard
    percentage={completionPercentage}
    dashboardData={dashboardData}
  />
</div> */}

      {/* Internships Row */}
      <div className="w-full">
        <CardCarouselSection
          title="Internships for you"
          subtitle="Explore All Opportunities"
          viewAllLink="/student/opportunities/internships"
          items={candidateInternships}
          type="internship"
          isSidebarOpen={isSidebarOpen}
          isLoading={internshipsLoading}
          error={internshipsError}
        />
      </div>

      {/* Jobs Row */}
      <div className="w-full mb-6">
        <CardCarouselSection
          title="Jobs for you"
          subtitle="Explore All Opportunities"
          viewAllLink="/student/opportunities/job-openings"
          items={candidateJobs}
          type="job"
          isSidebarOpen={isSidebarOpen}
          isLoading={jobsLoading}
          error={jobsError}
        />
      </div>

      {/* Premium Opportunities Row */}
      <div className="w-full mb-12">
        <CardCarouselSection
          title="Premium Opportunities for you"
          subtitle="Explore All Opportunities"
          viewAllLink="/student/premium-opportunities"
          items={candidateManaged}
          type="managed"
          isSidebarOpen={isSidebarOpen}
          isLoading={jobsLoading || internshipsLoading}
          error={jobsError || internshipsError || null}
        />
      </div>

 
    </div>
  );
}