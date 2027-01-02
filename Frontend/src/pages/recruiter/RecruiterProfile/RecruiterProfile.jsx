import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  getRecruiterBasePath,
  isManagedHiringPortalPath,
} from "../../../utils/helper/recruiterBasePath";
import { Pencil } from "lucide-react";

import RecruiterHeroCard from "./components/RecruiterHeroCard";
import RecruiterDetails from "./components/RecruiterDetails";
import IdentityVerificationCard from "./components/IdentityVerificationCard";
import ProfileVerificationCard from "./components/ProfileVerificationCard";
import CompanyDetails from "./components/CompanyDetails";
import AccountDetailsCard from "./components/AccountDetailsCard";
import NeedHelpCard from "./components/NeedHelpCard";
import Loader from "../../../components/Common_ui/Loader/Loader";
import {
  recruiterProfile,
  getMyCompany,
} from "../../../services/recruiter/recruiter-profile";
import { formatDateStr } from "../../../utils/helper/detailsDataHelper";
import { tokenStorage } from "../../../utils/helper/tokenStorage";
import { RecruiterPageHeader } from "../common";
import ConfirmModal from "../../../components/Common_ui/Modal/ConfirmModal";

// Empty, non-identifying initial state. Real data comes from the backend only.
const emptyProfileData = {
  recruiterDetails: {
    recruiterId: "",
    role: "",
    accountType: "Recruiter",
    accountStatus: "",
    isCompanyVerified: false,
    isManagedHiring: false,
    verificationStatus: "",
    profileCompletion: null,
    companyCompletion: null,
    canPostOpportunities: undefined,
    firstName: "",
    lastName: "",
    personalEmailId: "",
    contactNo: "",
    whatsappNo: "",
    linkedinUrl: "",
    companyName: "",
    companyEmailId: "",
    designation: "",
    employeeId: "",
    joiningDate: "",
    location: "",
    idProofType: "",
    idNumber: "",
    profileStatus: "",
  },
  companyDetails: {
    organizationName: "",
    officeEmail: "",
    logo: null,
    companyDescription: "",
    contactNo: "",
    whatsappNo: "",
    location: "",
    headquartersLocation: "",
    fullAddress: "",
    linkedin: "",
    instagram: "",
    twitter: "",
    facebook: "",
    websiteUrl: "",
    registrationNumber: "",
    yearFounded: "",
    companySize: "",
    industry: "",
    verificationStatus: "",
  },
};

const formatStatusLabel = (status) => {
  if (!status) return "Not available";
  return String(status)
    .replace(/[_-]+/g, " ")
    .replace(/^\w/, (char) => char.toUpperCase());
};

const mapRecruiterDetails = (data = {}) => ({
  recruiterId:
    data.managedHiringHrId ||
    data.uniqueId ||
    data.recruiterUniqueId ||
    data.recruiterId ||
    data._id ||
    "",
  role: data.role || "",
  accountType: formatStatusLabel(data.accountType) || "Recruiter",
  accountStatus: data.accountStatus || "",
  rejectionReason: data.rejectionReason || "",
  isProfileLocked: Boolean(data.isProfileLocked ?? data.isCompanyLocked),
  isCompanyVerified: Boolean(data.isCompanyVerified),
  isManagedHiring: Boolean(
    data.isManagedHiring ||
    data.isManagedHiringHr ||
    data.isAdminManaged ||
    data.portalMode === "managed_hiring"
  ),
  verificationStatus: data.verificationStatus || "",
  profileCompletion: data.profileCompletion || null,
  companyCompletion: data.companyCompletion || null,
  canPostOpportunities: data.canPostOpportunities,
  firstName: data.firstName || "",
  lastName: data.lastName || "",
  personalEmailId: data.personalEmail || data.personalEmailId || "",
  contactNo: data.contactNo || data.contactNumber || "",
  whatsappNo: data.whatsappNo || data.whatsappNumber || "",
  linkedinUrl: data.linkedinUrl || data.linkedInUrl || "",
  companyName: data.companyName || "",
  companyEmailId:
    data.email ||
    data.companyEmail ||
    data.corporateEmail ||
    data.companyEmailId ||
    "",
  loginEmail:
    data.email ||
    tokenStorage.getRecruiterLoginEmail() ||
    data.corporateEmail ||
    data.companyEmail ||
    data.companyEmailId ||
    "",
  designation: data.designation || "",
  employeeId: data.employeeId || "",
  joiningDate: formatDateStr(data.joiningDate) || "",
  location: data.workLocation || data.location || "",
  idProofType: data.idProofType || data.governmentIdType || "",
  idNumber: data.idNumber || "",
});

const mapCompanyDetails = (data = {}) => ({
  organizationName: data.organizationName || data.companyName || "",
  officeEmail: data.officialEmail || data.officeEmail || data.companyEmail || data.email || "",
  logo: data.logo || data.logoUrl || null,
  companyDescription: data.companyDescription || data.description || "",
  contactNo: data.contactNumber || data.contactNo || "",
  whatsappNo: data.whatsappNumber || data.whatsappNo || "",
  location: data.headquartersLocation || data.location || data.address || "",
  headquartersLocation: data.headquartersLocation || data.location || "",
  fullAddress: data.fullAddress || data.address || "",
  linkedin: data.linkedin || data.linkedinUrl || "",
  instagram: data.instagram || data.instagramUrl || "",
  twitter: data.twitter || data.twitterUrl || "",
  facebook: data.facebook || data.facebookUrl || "",
  websiteUrl: data.website || data.websiteUrl || "",
  registrationNumber: data.registrationNumber || data.cinNumber || "",
  companyRegistrationDate: formatDateStr(data.registrationDate || data.companyRegistrationDate) || "",
  yearFounded: data.yearFounded || data.foundedYear || "",
  companySize: data.companySize || data.numberOfEmployees || "",
  industry: data.industry || data.domain || "",
  verificationStatus: data.verificationStatus || "Under Review",
});

const RecruiterProfile = () => {
  const [profileData, setProfileData] = useState(emptyProfileData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();
  const basePath = getRecruiterBasePath(location.pathname);
  const isManagedPortal = isManagedHiringPortalPath(location.pathname);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setError(null);
        setLoading(true);

        // Fetch recruiter profile (and company details only for non-managed portals)
        const [recruiterResponse, myCompanyResponse] = await Promise.allSettled([
          recruiterProfile(),
          isManagedPortal ? Promise.resolve(null) : getMyCompany(),
        ]);

        let recruiterData = null;
        let companyData = null;

        // Process recruiter profile response
        if (recruiterResponse.status === "fulfilled" && recruiterResponse.value?.success) {
          const raw =
            recruiterResponse.value.data?.data?.recruiter ||
            recruiterResponse.value.data?.data ||
            recruiterResponse.value.data?.recruiter ||
            recruiterResponse.value.data;
          if (raw && typeof raw === "object") {
            recruiterData = mapRecruiterDetails(raw);
          }
        }

        // Process company details response
        if (myCompanyResponse.status === "fulfilled" && myCompanyResponse.value?.success) {
          const rawComp =
            myCompanyResponse.value.data?.data ||
            myCompanyResponse.value.data;
          let target = null;
          if (Array.isArray(rawComp)) {
            target = rawComp[0];
          } else if (rawComp && Array.isArray(rawComp.companies)) {
            target = rawComp.companies[0];
          } else if (rawComp && typeof rawComp === "object") {
            target = rawComp;
          }
          if (target) {
            companyData = mapCompanyDetails(target);
          }
        }

        if (!recruiterData && !companyData) {
          setError("Could not load your profile from the server. Please try again later.");
          return;
        }

        // Merge API fields into state (no empty-string overwrite of nothing)
        setProfileData(() => {
          const cleanRecruiter = recruiterData
            ? Object.fromEntries(Object.entries(recruiterData).filter(([, v]) => Boolean(v)))
            : {};
          const cleanCompany = companyData
            ? Object.fromEntries(Object.entries(companyData).filter(([, v]) => Boolean(v)))
            : {};
          const effectiveLoginEmail =
            cleanRecruiter.loginEmail || tokenStorage.getRecruiterLoginEmail() || "";
          if (effectiveLoginEmail) {
            cleanCompany.officeEmail = effectiveLoginEmail;
          }

          return {
            recruiterDetails: { ...emptyProfileData.recruiterDetails, ...cleanRecruiter },
            companyDetails: { ...emptyProfileData.companyDetails, ...cleanCompany },
          };
        });
      } catch (err) {
        console.error("Error fetching profile:", err);
        setError("Could not fetch your profile from the server. Please try again later.");
      } finally {
        setLoading(false);
      }
    };

    void fetchData();

    let lastSyncAt = Date.now();
    const handleVisibilityOrFocus = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      const now = Date.now();
      if (now - lastSyncAt < 5000) return;
      lastSyncAt = now;
      void fetchData();
    };

    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [isManagedPortal]);

  const [pendingEditTarget, setPendingEditTarget] = useState(null);

  const handleEditRecruiterDetails = () => {
    setPendingEditTarget("recruiter");
  };

  const handleEditCompanyDetails = () => {
    setPendingEditTarget("company");
  };

  const handleConfirmEdit = () => {
    if (pendingEditTarget === "recruiter") {
      void navigate(`${basePath}/info`);
    } else if (pendingEditTarget === "company") {
      void navigate(`${basePath}/company-info`);
    }
    setPendingEditTarget(null);
  };

  const handleHelpSupport = () => {
    void navigate(`${basePath}/help-support`);
    window.scrollTo(0, 0);
    const mainEl = document.querySelector("main");
    if (mainEl) {
      mainEl.scrollTop = 0;
    }
  };

  const recruiter = profileData.recruiterDetails;
  const company = profileData.companyDetails;
  const isManagedRecruiter = isManagedPortal || recruiter.isManagedHiring;
  const isProfileLocked = Boolean(
    !isManagedRecruiter &&
      (recruiter.isProfileLocked ||
        String(recruiter.accountStatus || "").toLowerCase() === "approved")
  );
  const isCompanyLocked = isProfileLocked;
  const isVerified =
    recruiter.accountStatus === "approved" ||
    recruiter.isCompanyVerified ||
    company.verificationStatus === "VERIFIED";
  const normalizedRecruiterStatus = String(recruiter.accountStatus || "").toLowerCase();
  const normalizedCompanyStatus = String(company.verificationStatus || "").toLowerCase();
  const isUnderReviewStatus =
    normalizedRecruiterStatus === "under_review" ||
    normalizedRecruiterStatus === "pending" ||
    normalizedCompanyStatus === "pending" ||
    normalizedCompanyStatus === "under_review";
  const verificationLabel = isVerified
    ? "Verified"
    : isUnderReviewStatus
      ? "Under Review"
      : formatStatusLabel(company.verificationStatus || recruiter.accountStatus);
  const accountStatusLabel = formatStatusLabel(recruiter.accountStatus);
  const profileStatusLabel = recruiter.profileCompletion?.completed
    ? "Completed"
    : "Action needed";

  return (
    <div className="w-full flex flex-col gap-6 max-w-[1240px] mx-auto pb-10">
      {/* Page Header */}
      <RecruiterPageHeader
        title="My Profile"
        subtitle={
          isManagedRecruiter
            ? "View and manage your recruiter account information."
            : "View and manage your recruiter account and company information."
        }
        action={
          isManagedRecruiter || isProfileLocked
            ? undefined
            : {
                onClick: handleEditRecruiterDetails,
                label: "Edit Profile",
                icon: Pencil,
              }
        }
      />

      {/* Error Message */}
      {error && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
          <p className="text-yellow-800 text-sm">{error}</p>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="flex justify-center items-center py-20">
          <Loader size="large" text="Loading recruiter profile..." />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Top Hero Card */}
          <RecruiterHeroCard
            recruiterData={recruiter}
            companyData={company}
            verificationLabel={verificationLabel}
            isVerified={isVerified}
            showVerification={!isManagedRecruiter}
            onEdit={isManagedRecruiter || isProfileLocked ? undefined : handleEditRecruiterDetails}
          />

          {/* 2-Column Grid Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column (Recruiter Details & Verification) */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              <RecruiterDetails
                data={profileData.recruiterDetails}
                isManagedRecruiter={isManagedRecruiter}
              />

              {!isManagedRecruiter && (
                <IdentityVerificationCard
                  data={profileData.recruiterDetails}
                />
              )}

              {!isManagedRecruiter && (
                <ProfileVerificationCard
                  recruiterCompletion={recruiter.profileCompletion}
                  companyCompletion={recruiter.companyCompletion}
                  accountStatus={recruiter.accountStatus}
                  rejectionReason={recruiter.rejectionReason}
                  accountStatusLabel={accountStatusLabel}
                  verificationLabel={verificationLabel}
                  canPostOpportunities={recruiter.canPostOpportunities}
                  onEditRecruiter={isProfileLocked ? undefined : handleEditRecruiterDetails}
                  onEditCompany={isCompanyLocked ? undefined : handleEditCompanyDetails}
                  onUpdateDetails={isProfileLocked ? undefined : handleEditRecruiterDetails}
                />
              )}
            </div>

            {/* Right Column (Company Information & Account Details) */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              {!isManagedRecruiter && (
                <CompanyDetails
                  data={profileData.companyDetails}
                  loginEmail={recruiter.loginEmail}
                  onEdit={isCompanyLocked ? undefined : handleEditCompanyDetails}
                />
              )}

              <AccountDetailsCard
                data={recruiter}
                accountStatusLabel={accountStatusLabel}
                profileStatusLabel={profileStatusLabel}
              />

              {!isManagedRecruiter && (
                <NeedHelpCard
                  onHelpClick={handleHelpSupport}
                />
              )}
            </div>
          </div>

          {/* Bottom Footer Note */}
          <p className="text-center text-[11px] sm:text-xs text-slate-400 mt-4 leading-normal">
            Hireshala Recruiter Portal · Keep your account information accurate and up to date.
          </p>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingEditTarget)}
        onClose={() => setPendingEditTarget(null)}
        onConfirm={handleConfirmEdit}
        title={
          pendingEditTarget === "company"
            ? "Edit Company Details"
            : "Edit Recruiter Details"
        }
        message={
          pendingEditTarget === "company"
            ? "Are you sure you want to edit your company details?"
            : "Are you sure you want to edit your recruiter profile details?"
        }
        confirmLabel="Yes, Edit"
      />
    </div>
  );
};

export default RecruiterProfile;
