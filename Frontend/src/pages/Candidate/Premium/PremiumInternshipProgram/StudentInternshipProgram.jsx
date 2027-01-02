import { useState, useEffect } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { HelpCircle } from "lucide-react";
import useProgramPricing from "../../../../hooks/useProgramPricing";
import ProgramDisabledModal from "../../../../components/ProgramDisabledModal";
import { getInternshipProgramStatus } from "../../../../services/student/internshipProgramPayment.service";

/* Page sections */
import HeroBanner from "./components/HeroBanner";
import ProgramOverview from "./components/ProgramOverview";
import HowItWorks from "./components/HowItWorks";
import AssuranceBanner from "./components/AssuranceBanner";
import EnrollmentBar from "./components/EnrollmentBar";
import FaqSection from "./components/FaqSection";
import EnrollmentModal from "./components/EnrollmentModal";
import InternshipEnquiryModal from "./components/InternshipEnquiryModal";

export default function StudentInternshipProgram() {
  const navigate = useNavigate();
  const { internshipProgram } = useProgramPricing();
  const [helpOpen, setHelpOpen] = useState(false);
  const [enrollmentOpen, setEnrollmentOpen] = useState(false);
  const [disabledModalOpen, setDisabledModalOpen] = useState(false);

  const [isEnrolled, setIsEnrolled] = useState(false);

  useEffect(() => {
    let isMounted = true;
    getInternshipProgramStatus()
      .then((res) => {
        if (!isMounted) return;
        const statusData = res?.data?.data;
        if (statusData?.enrolled === true) {
          setIsEnrolled(true);
          try {
            localStorage.setItem("internshipProgramEnrolled", "true");
          } catch {
            // Ignore storage errors
          }
        } else if (statusData?.enrolled === false) {
          setIsEnrolled(false);
          try {
            localStorage.removeItem("internshipProgramEnrolled");
            localStorage.removeItem("internshipEnrollment");
          } catch {
            // Ignore storage errors
          }
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        if (err?.response?.status === 404 || err?.response?.status === 401) {
          setIsEnrolled(false);
          try {
            localStorage.removeItem("internshipProgramEnrolled");
            localStorage.removeItem("internshipEnrollment");
          } catch {
            // Ignore storage errors
          }
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  // When enrolled, immediately redirect to the enrolled dashboard page
  if (isEnrolled) {
    return (
      <Navigate
        to="/student/internship-program/enrolled"
        replace
      />
    );
  }

  const isAvailable = internshipProgram ? internshipProgram.isActive !== false : true;

  const handleOpenHelp = () => setHelpOpen(true);
  const handleCloseHelp = () => setHelpOpen(false);

  const handleOpenEnrollment = () => {
    if (isEnrolled) {
      navigate("/student/internship-program/enrolled");
      return;
    }
    if (!isAvailable) {
      setDisabledModalOpen(true);
      return;
    }
    setEnrollmentOpen(true);
  };
  const handleCloseEnrollment = () => setEnrollmentOpen(false);

  const handleHowItWorks = () => {
    const el = document.getElementById("how-it-works-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <main className="min-h-screen bg-[#F8FAFC] pb-16 pt-3 sm:pt-5">
      <div className="mx-auto w-full px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        <HeroBanner
          onEnroll={handleOpenEnrollment}
          onHowItWorks={handleHowItWorks}
          programData={internshipProgram}
        />
        <ProgramOverview programData={internshipProgram} />
        <div id="how-it-works-section">
          <HowItWorks programData={internshipProgram} />
        </div>
        <AssuranceBanner programData={internshipProgram} />
        <EnrollmentBar onEnroll={handleOpenEnrollment} programData={internshipProgram} />
        <FaqSection programData={internshipProgram} />
      </div>

      {/* Floating Action Button: NEED HELP */}
      <div className="fixed right-6 sm:right-10 bottom-8 z-40 pointer-events-auto">
        <button
          type="button"
          onClick={handleOpenHelp}
          className="font-hanken inline-flex items-center gap-2 bg-[#0052CC] hover:bg-[#0041a8] text-white font-bold px-5 py-3 sm:px-6 sm:py-3.5 rounded-full shadow-[0_8px_25px_rgba(0,82,204,0.35)] hover:shadow-[0_10px_30px_rgba(0,82,204,0.45)] hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer select-none text-xs sm:text-sm whitespace-nowrap"
        >
          <HelpCircle className="w-4 h-4 text-white" />
          <span>Enquire now?</span>
        </button>
      </div>

      <InternshipEnquiryModal
        isOpen={helpOpen}
        onClose={handleCloseHelp}
        programData={internshipProgram}
      />

      <EnrollmentModal
        isOpen={enrollmentOpen}
        onClose={handleCloseEnrollment}
        programData={internshipProgram}
      />

      <ProgramDisabledModal
        isOpen={disabledModalOpen}
        onClose={() => setDisabledModalOpen(false)}
        programName={internshipProgram?.name || "Internship Program"}
        message={
          internshipProgram?.disabledDescription ||
          "Internship program applications are currently closed. New batches will open soon."
        }
      />
    </main>
  );
}
