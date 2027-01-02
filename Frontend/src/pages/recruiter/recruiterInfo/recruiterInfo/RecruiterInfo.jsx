import { useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import RecruiterNavbar from "../../Navbar/RecruiterNavbar";
import BackgroundDesign from "./BackgroundDesign";
import RecruiterForm from "./RecruiterForm";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../../utils/helper/recruiterBasePath";
import { maskGovernmentIdNumber } from "../../../../utils/helper/governmentIdValidator";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

/**
 * RecruiterInfo Page
 * Recruiter details form page matching Image 2 design specs.
 * Top heading and left sidebar stay fixed ("ruka rahe"), only the form card scrolls up and down.
 */
const RecruiterInfo = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);

  const formContainerRef = useRef(null);

  const handleSuccess = (data) => {
    const safeData =
      data && data.idNumber
        ? {
            ...data,
            idNumber: maskGovernmentIdNumber(
              data.governmentIdType || data.idProofType,
              data.idNumber
            ),
          }
        : data;
    try {
      sessionStorage.setItem("recruiterFormData", JSON.stringify(safeData));
    } catch {
      // ignore storage errors
    }
    if (isManagedPortal) {
      navigate(`${basePath}/profile`, { state: { recruiterData: safeData } });
      return;
    }
    const currentUser = tokenStorage.getVerifiedUser();
    if (currentUser) {
      tokenStorage.setVerifiedUser({
        ...currentUser,
        firstName: safeData?.firstName || currentUser.firstName,
        lastName: safeData?.lastName || currentUser.lastName,
        name:
          `${safeData?.firstName || currentUser.firstName || ""} ${
            safeData?.lastName || currentUser.lastName || ""
          }`.trim() || currentUser.name,
        accountStatus:
          String(currentUser.accountStatus || "").toLowerCase() === "rejected"
            ? "under_review"
            : currentUser.accountStatus,
        rejectionReason:
          String(currentUser.accountStatus || "").toLowerCase() === "rejected"
            ? ""
            : currentUser.rejectionReason,
        profileCompleted: true,
      });
    }
    const resolvedAccountStatus = String(
      data?.accountStatus || currentUser?.accountStatus || ""
    ).toLowerCase();
    if (resolvedAccountStatus === "approved") {
      navigate(`${basePath}/profile`, { state: { recruiterData: safeData } });
      return;
    }
    navigate(`${basePath}/company-info`, { state: { recruiterData: safeData } });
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
              {isManagedPortal
                ? "Add your recruiter details to continue setting up your account."
                : "Add your details and company information to continue setting up your recruiter account."}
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

                {/* Step 1: Active */}
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-[#155EEF] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                    1
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#101828] leading-tight">
                      Recruiter details
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 leading-snug">
                      Contact and professional information
                    </p>
                  </div>
                </div>

                {!isManagedPortal && (
                  <>
                    {/* Connecting Line */}
                    <div className="w-[2px] h-6 bg-[#E2E8F0] ml-3.5 my-1.5" />

                    {/* Step 2: Inactive */}
                    <div className="flex items-start gap-3">
                      <div className="w-7 h-7 rounded-full border border-[#CBD5E1] text-[#94A3B8] bg-white flex items-center justify-center font-semibold text-xs shrink-0">
                        2
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-[#64748B] leading-tight">
                          Company details
                        </h3>
                        <p className="text-xs text-[#94A3B8] mt-0.5 leading-snug">
                          Organization and business information
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Helper Card */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
                <h4 className="text-xs font-bold text-[#101828]">
                  Why is this needed?
                </h4>
                <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                  {isManagedPortal
                    ? "Accurate recruiter details help Hireshala review your account."
                    : "Accurate recruiter and company details help Hireshala review your account."}
                </p>
              </div>
            </aside>

            {/* Right Main Form Card - Scrolls Up & Down Only */}
            <div
              ref={formContainerRef}
              className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 md:p-9 shadow-xs lg:h-full lg:max-h-full lg:overflow-y-auto [scrollbar-width:thin] [scrollbar-color:#CBD5E1_transparent]"
            >
              <RecruiterForm
                onSubmitSuccess={handleSuccess}
                isManagedPortal={isManagedPortal}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default RecruiterInfo;
