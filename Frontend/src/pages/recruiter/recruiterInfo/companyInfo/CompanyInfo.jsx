import { useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import RecruiterNavbar from "../../Navbar/RecruiterNavbar";
import BackgroundDesign from "../recruiterInfo/BackgroundDesign";
import CompanyForm from "./CompanyForm";
import { CheckCircle2, Check } from "lucide-react";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

/**
 * CompanyInfo Page Component
 * Renders Step 2 (Company details) matching the Figma 2-step profile setup stepper.
 * Top heading and left sidebar stay fixed ("ruka rahe"), only the form card scrolls up and down.
 */
const CompanyInfo = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = location.pathname.startsWith('/premium-hr-recruiter')
    ? '/premium-hr-recruiter'
    : location.pathname.startsWith('/recruiter-manage-hiring')
    ? '/recruiter-manage-hiring'
    : '/recruiter';

  const formContainerRef = useRef(null);
  const [submittedData, setSubmittedData] = useState(null);

  const handleSuccess = (data) => {
    setSubmittedData(data);
    const currentUser = tokenStorage.getVerifiedUser();
    if (currentUser) {
      tokenStorage.setVerifiedUser({
        ...currentUser,
        profileCompleted: true,
        companyProfileCompleted: true,
        companyCompletion: {
          ...(currentUser.companyCompletion || {}),
          completed: true,
        },
      });
    }
    navigate(`${basePath}/dashboard`);
  };

  const handleCancel = () => {
    navigate(`${basePath}/info`);
  };

  const handleAsideWheel = (e) => {
    if (formContainerRef.current) {
      formContainerRef.current.scrollTop += e.deltaY;
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col font-inter relative bg-[#F8FAFC] text-[#101828] selection:bg-blue-100">
      {/* Recruiter Navbar */}
      <RecruiterNavbar />

      {/* Abstract Background Artwork */}
      <BackgroundDesign />

      {/* Main Content Area */}
      <main className="relative z-10 grow flex justify-center pt-3 pb-4 sm:pt-4 sm:pb-6 px-4 sm:px-6 lg:px-8 lg:overflow-hidden">
        <div className="w-full max-w-[1240px] flex flex-col h-full">
          {/* Page Header - Stays Fixed at Top */}
          <div className="mb-3 sm:mb-4 shrink-0">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#101828] tracking-tight">
              Complete your profile
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#475467]">
              Add your details and company information to continue setting up your recruiter account.
            </p>
          </div>

          {/* 2-Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start grow lg:min-h-0 lg:overflow-hidden pb-1">
            {/* Left Sidebar - Stays Fixed in Place */}
            <aside
              onWheel={handleAsideWheel}
              className="lg:col-span-4 xl:col-span-3 space-y-4 shrink-0 select-none"
            >
              {/* Stepper Card */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-5 shadow-xs">
                <p className="text-[11px] font-bold tracking-wider text-[#94A3B8] uppercase mb-4">
                  PROFILE SETUP
                </p>

                {/* Step 1: Completed */}
                <button
                  type="button"
                  onClick={() => navigate(`${basePath}/info`)}
                  className="flex items-start gap-3 text-left w-full cursor-pointer group"
                >
                  <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    <Check size={14} strokeWidth={2.5} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#101828] group-hover:text-[#155EEF] transition leading-tight">
                      Recruiter details
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                      Contact and professional information
                    </p>
                  </div>
                </button>

                {/* Connecting Line */}
                <div className="w-[2px] h-6 bg-[#E2E8F0] ml-3.5 my-1.5" />

                {/* Step 2: Active (Highlighted in blue container) */}
                <div className="bg-[#EFF4FF] rounded-xl p-3 flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    2
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#101828] leading-tight">
                      Company details
                    </h3>
                    <p className="text-xs text-[#475467] mt-0.5 leading-snug">
                      Organization and business information
                    </p>
                  </div>
                </div>
              </div>

              {/* Helper Card */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
                <h4 className="text-xs font-bold text-[#101828]">
                  Why is this needed?
                </h4>
                <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                  Accurate recruiter and company details help Hireshala review your account.
                </p>
              </div>
            </aside>

            {/* Right Main Form Card - Scrolls Up & Down Only */}
            <div
              ref={formContainerRef}
              className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 md:p-9 shadow-xs lg:h-full lg:max-h-full lg:overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
            >
              {submittedData ? (
                /* Success State */
                <div className="text-center py-10 space-y-4">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-100 shadow-xs">
                    <CheckCircle2 size={36} />
                  </div>
                  <h2 className="text-2xl font-bold text-[#101828]">
                    Company Registration Saved!
                  </h2>
                  <p className="text-[#475467] max-w-md mx-auto text-[15px]">
                    Thank you! Details for{" "}
                    <span className="font-semibold text-[#101828]">
                      {submittedData.organizationName || "your company"}
                    </span>{" "}
                    have been submitted successfully.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedData(null)}
                    className="mt-4 px-6 h-11 bg-[#155EEF] text-white rounded-lg font-semibold hover:bg-[#004AC6] transition cursor-pointer text-sm"
                  >
                    Edit Details
                  </button>
                </div>
              ) : (
                /* Company Details Form */
                <CompanyForm
                  onSubmitSuccess={handleSuccess}
                  onCancel={handleCancel}
                />
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default CompanyInfo;
