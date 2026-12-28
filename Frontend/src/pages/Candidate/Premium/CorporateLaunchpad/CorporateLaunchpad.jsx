import { useState } from "react";
import { HelpCircle } from "lucide-react";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";
import { readLaunchpadPricing } from "./utils/launchpadPricing";

/* Modal components matching exact preview screenshots */
import CorporateHelpModal from "./components/CorporateHelpModal";
import CorporateRegistrationModal from "./components/CorporateRegistrationModal";
import LaunchpadStatusCard from "./components/LaunchpadStatusCard";

/* Page sections */
import CorporateHeroBanner from "./components/CorporateHeroBanner";
import WhatYouBuild from "./components/WhatYouBuild";
import TwelveMonthJourney from "./components/TwelveMonthJourney";
import ProgramInvestment from "./components/ProgramInvestment";
import CorporateCtaBar from "./components/CorporateCtaBar";
import CorporateFaqSection from "./components/CorporateFaqSection";

export default function CorporateLaunchpad() {
  const { corporateLaunchpad } = useProgramPricing();
  const [helpOpen, setHelpOpen] = useState(false);
  const [regOpen, setRegOpen] = useState(false);
  const [disabledModalOpen, setDisabledModalOpen] = useState(false);
  const [disabledMessage, setDisabledMessage] = useState("");
  // True once the student has registered; the register buttons are hidden then.
  const [isRegistered, setIsRegistered] = useState(false);

  const isAvailable = corporateLaunchpad ? corporateLaunchpad.isActive !== false : true;
  const isPricingConfigured = readLaunchpadPricing(corporateLaunchpad).isConfigured;

  const handleOpenHelp = () => setHelpOpen(true);
  const handleCloseHelp = () => setHelpOpen(false);

  const handleOpenReg = () => {
    if (isRegistered) return;
    if (!isAvailable) {
      setDisabledMessage(
        corporateLaunchpad?.disabledDescription ||
          "Corporate Launchpad registrations are currently paused for this cohort."
      );
      setDisabledModalOpen(true);
      return;
    }
    if (!isPricingConfigured) {
      setDisabledMessage(
        "Corporate Launchpad pricing is not available right now. Please try again later or contact the admissions team."
      );
      setDisabledModalOpen(true);
      return;
    }
    setRegOpen(true);
  };
  const handleCloseReg = () => setRegOpen(false);

  const handleScrollToExplore = () => {
    const el = document.getElementById("program-benefits");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] pb-14 pt-3 sm:pt-5">
      <div className="mx-auto w-full px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        {/* 1. Hero Banner */}
        <CorporateHeroBanner
          onExplore={handleScrollToExplore}
          onQuestion={handleOpenHelp}
          onApply={handleOpenReg}
          programData={corporateLaunchpad}
          isRegistered={isRegistered}
        />

        {/* Registration status and history (only once the candidate has registered) */}
        <LaunchpadStatusCard onRegisteredChange={setIsRegistered} />

        {/* 2. Deployment Commitment & Program Benefits */}
        <div id="program-benefits" className="scroll-mt-6">
          <WhatYouBuild programData={corporateLaunchpad} />
        </div>

        {/* 3. After You Register - 4 Steps */}
        <div id="next-steps-section" className="scroll-mt-6">
          <TwelveMonthJourney programData={corporateLaunchpad} />
        </div>

        {/* 4. Transparent Pricing & Fee Summary */}
        <ProgramInvestment
          onEnroll={handleOpenReg}
          onAsk={handleOpenHelp}
          programData={corporateLaunchpad}
          isRegistered={isRegistered}
        />

        {/* 5. Frequently Asked Questions */}
        <CorporateFaqSection programData={corporateLaunchpad} />

        {/* 6. Ready to Take Your Next Career Step CTA & Disclaimer */}
        <CorporateCtaBar
          onRegister={handleOpenReg}
          onTalk={handleOpenHelp}
          programData={corporateLaunchpad}
          isRegistered={isRegistered}
        />
      </div>

      {/* Floating Action Button: NEED HELP */}
      <div className="fixed right-6 sm:right-10 bottom-8 z-40 pointer-events-auto">
        <button
          type="button"
          onClick={handleOpenHelp}
          className="inline-flex items-center gap-2 bg-[#0052CC] hover:bg-[#0041a8] text-white font-bold px-5 py-3 sm:px-6 sm:py-3.5 rounded-full shadow-[0_8px_25px_rgba(0,82,204,0.35)] hover:shadow-[0_10px_30px_rgba(0,82,204,0.45)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer select-none text-xs sm:text-sm whitespace-nowrap"
        >
          <HelpCircle className="w-4 h-4 text-white" />
          <span>Enquire now?</span>
        </button>
      </div>

      {/* Corporate Launchpad Registration Modal */}
      <CorporateRegistrationModal
        isOpen={regOpen}
        onClose={handleCloseReg}
        programData={corporateLaunchpad}
      />

      {/* Help & Enquiry Modal */}
      <CorporateHelpModal
        isOpen={helpOpen}
        onClose={handleCloseHelp}
        programData={corporateLaunchpad}
      />

      {/* Disabled Notification Modal */}
      <ProgramDisabledModal
        isOpen={disabledModalOpen}
        onClose={() => setDisabledModalOpen(false)}
        programName={corporateLaunchpad?.name || "Corporate Launchpad"}
        message={
          disabledMessage ||
          corporateLaunchpad?.disabledDescription ||
          "Corporate Launchpad registrations are currently paused for this cohort."
        }
      />
    </main>
  );
}