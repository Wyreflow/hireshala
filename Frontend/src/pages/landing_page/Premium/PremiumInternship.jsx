import  { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import useProgramPricing from "../../../hooks/useProgramPricing";
import { resolveSelectionTimelineDays } from "../../Candidate/Premium/PremiumInternshipProgram/utils/selectionTimeline";
import {
  formatDiscountPercentage,
  formatOfferDaysLeft,
  resolveInternshipPriceDisplay,
} from "../../../utils/internshipPricing";


import goldenHat from "../../../assets/icons/golden-hat.svg";
import goldenProfileSimple from "../../../assets/icons/golden-profile-simple.svg";
import goldenJobTime from "../../../assets/icons/golden-job-time.svg";
import goldenJob from "../../../assets/icons/golden-job.svg";

import docIcon from "../../../assets/icons/doc.svg";
import groupPeopleIcon from "../../../assets/icons/group-people.svg";
import opportunityIcon from "../../../assets/icons/opportunity.svg";
import medalIcon from "../../../assets/icons/medal.svg";

import PremiumHero from "./components/PremiumHero";
import FeatureCardsSection from "./components/FeatureCardsSection";
import PricingBanner from "./components/PricingBanner";
import AudienceSection from "./components/AudienceSection";
import HelpModal from "./components/HelpModal";

// Constants for Data-Driven mapping
const INTERNSHIP_FEATURES = [
  {
    icon: docIcon,
    title: "Live Project",
    subtitle: "Real World Learning",
  },
  {
    icon: groupPeopleIcon,
    title: "Personalized Guidance",
    subtitle: "Expert Mentoring",
  },
  {
    icon: opportunityIcon,
    title: "Internship opportunities",
    subtitle: "Industry Exposure",
  },
  {
    icon: medalIcon,
    title: "Minimum 3 months internship experience",
    subtitle: "Achieve your goals",
  },
];

const getPricingBenefits = (selectionTimeline) => [
  "Select the domains as per your interest",
  `100% refund if not placed within ${selectionTimeline} days`,
  "Industry relevant work",
  "Verified Partnered companies",
];

const AUDIENCE_CARDS = [
  {
    icon: goldenHat,
    title: "College Students or Fresh Graduates",
    subtitle: "Transition smoothly from college to working professional.",
  },
  {
    icon: goldenProfileSimple,
    title: "Career Starters & Internship Seekers",
    subtitle: "Gain initial momentum to kickstart your corporate path.",
  },
  {
    icon: goldenJobTime,
    title: "Struggling to Get Interview Calls",
    subtitle: "Stand out with a verified profile and strong portfolio.",
  },
  {
    icon: goldenJob,
    title: "Lacking Practical Experience",
    subtitle: "Bridge the gap with real production work experience.",
  },
];

const PremiumInternship = () => {
  const navigate = useNavigate();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { internshipProgram } = useProgramPricing();
  const selectionTimeline = resolveSelectionTimelineDays(internshipProgram);
  const pricingBenefits = getPricingBenefits(selectionTimeline);

  const pricingInfo = resolveInternshipPriceDisplay(internshipProgram);
  const internshipPrice =
    pricingInfo.effectivePrice != null
      ? `₹${Number(pricingInfo.effectivePrice).toLocaleString("en-IN")}`
      : "₹10,000";
  const internshipActualPrice =
    pricingInfo.hasActiveDiscount && pricingInfo.actualPrice != null
      ? `₹${Number(pricingInfo.actualPrice).toLocaleString("en-IN")}`
      : null;
  const internshipDiscountBadge = pricingInfo.hasActiveDiscount
    ? formatDiscountPercentage(pricingInfo.discountPercentage)
    : null;
  const internshipOfferLabel = pricingInfo.hasActiveDiscount
    ? formatOfferDaysLeft(pricingInfo.discountDaysLeft)
    : null;

  // Set document metadata for SEO
  useEffect(() => {
    document.title = "Premium Internship Program | Hireshala";
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute(
        "content",
        "Join the Hireshala Premium Internship Program to get real work experience on live projects, expert mentorship, and verified internship opportunities."
      );
    }
  }, []);

  const handleOpenHelp = () => {
    setIsModalOpen(true);
  };

  const handleCloseHelp = () => {
    setIsModalOpen(false);
  };

  const handleExploreClick = () => {
    navigate("/student-signup");
  };

  return (
    <div className="relative bg-[#F5F9FD] pb-5 min-h-screen overflow-x-clip font-sans">
      {/* 1. Hero Banner */}
      <PremiumHero
        badgeText="TRUSTED BY STUDENTS PREFERRED BY COMPANIES."
        titleText="Real Outcome comes from Real Work"
        highlightText={
          <>
            <span style={{ fontStyle: "italic" }} className="italic font-bold">
              Premium
            </span>{" "}
            Internship Program.
          </>
        }
        description={
          <>
            Gain Premium access to internships, guided learning, and Real work opportunities
            <br className="hidden sm:inline" /> that create real career impact
          </>
        }
        onHelpClick={handleOpenHelp}
      />

      {/* 2. Struggles feature section */}
      <FeatureCardsSection
        theme="light"
        headingPrefix="Struggling to Find"
        headingHighlight="an Internship?"
        description={
          <>
            Join the Hireshala Internship Program and get<br className="hidden md:inline" />
            dedicated support throughout your internship<br className="hidden md:inline" />
            selection process. Our team helps you connect with<br className="hidden md:inline" />
            partner companies and guides you at every step,<br className="hidden md:inline" />
            increasing your chances of securing an{" "}
            <span className="text-[#0049C5]">
              internship<br className="hidden md:inline" />
              opportunity within {selectionTimeline} days.
            </span>
          </>
        }
        ctaText="WE'RE HERE TO HELP"
        ctaOnClick={handleExploreClick}
        cards={INTERNSHIP_FEATURES}
      />

      {/* 3. Pricing Banner Section */}
      <PricingBanner
        sectionTitle="UNLOCK YOUR FUTURE"
        priceLabel="PREMIUM ACCESS"
        priceValue={internshipPrice}
        originalPriceValue={internshipActualPrice}
        discountBadge={internshipDiscountBadge}
        offerLabel={internshipOfferLabel}
        features={pricingBenefits}
        ctaText="Explore More"
        ctaOnClick={handleExploreClick}
      />

      {/* 4. Who This Is For Section (Side Layout for Internship) */}
      <AudienceSection
        layout="side"
        heading="Who This Is For?"
        description={
          <>
            <span className="sm:hidden">
              The Internship Program is designed for students,<br />
              fresh graduates, and career starters looking to<br />
              build their practical skills and land their major<br />
              career break. .
            </span>
            <span className="hidden sm:inline">
              The Internship Program is<br className="hidden md:inline" />
              designed for students, fresh<br className="hidden md:inline" />
              graduates, and career starters<br className="hidden md:inline" />
              looking to build their practical<br className="hidden md:inline" />
              skills and land their major<br className="hidden md:inline" />
              career break.
            </span>
          </>
        }
        cards={AUDIENCE_CARDS}
      />

      {/* Single Floating Action Button: NEED HELP */}
      <div className="fixed right-6 sm:right-10 md:right-16 bottom-16 sm:bottom-24 md:bottom-32 z-50 pointer-events-auto">
        <button
          type="button"
          onClick={handleOpenHelp}
          className="inline-flex items-center justify-center bg-[#e3b224] hover:bg-[#f0c33a] text-[#00174B] font-hanken font-extrabold px-6 sm:px-8 py-3.5 sm:py-4 rounded-[14px] sm:rounded-[16px] shadow-[0_8px_25px_rgba(227,178,36,0.5)] border border-amber-300/40 hover:scale-[1.05] active:scale-[0.97] transition-all duration-200 cursor-pointer select-none focus:outline-none text-sm sm:text-base whitespace-nowrap"
        >
          Need Help ?
        </button>
      </div>

      {/* 5. Form Submission Modal */}
      <HelpModal
        isOpen={isModalOpen}
        onClose={handleCloseHelp}
        defaultProgram="Internship Program"
      />
    </div>
  );
};

export default PremiumInternship;