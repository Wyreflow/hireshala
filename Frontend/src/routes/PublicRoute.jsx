import { lazy } from "react";
import { Route, Routes, Navigate } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";

import PublicLayout from "../layouts/PublicLayout";
import ProtectedRoute, { GuestRoute } from "./ProtectedRoute";
import { isTokenValid, getUserRole, getRoleDashboard } from "./authUtils";
import { FullscreenSuspenseOutlet } from "../components/Common_ui/SuspenseOutlet";
import { tokenStorage } from "../utils/helper/tokenStorage";
import { isManagerRole, normalizeRole } from "../utils/helper/roleUtils";
import Home from "../pages/landing_page/Home/Home";

const CollageTpo = lazy(() => import("../pages/landing_page/collage&tpo/CollageTpo"));
const GrievanceRedressal = lazy(() => import("../pages/landing_page/GrievanceRedressal/GrievanceRedressal"));
const PrivacyPolicy = lazy(() => import("../pages/landing_page/PrivacyPolicy/PrivacyPolicy"));
const TermsAndServices = lazy(() => import("../pages/landing_page/TermsAndServices/TermsAndServices"));

const RECRUITER_REDIRECT_ROLES = new Set([
  "recruiter",
  "employer",
  "company",
  "managed_hiring_recruiter",
  "managed-hiring",
  "managed_recruiter",
]);

const CANDIDATE_TARGET_ROUTES = {
  internships: "/student/opportunities/internship",
  jobs: "/student/opportunities/job",
};

const getPublicRedirectPath = (activeRole, targetType) => {
  if (RECRUITER_REDIRECT_ROLES.has(activeRole)) {
    return getRoleDashboard(activeRole) || "/recruiter/dashboard";
  }
  if (activeRole === "admin" || normalizeRole(activeRole) === "subadmin") {
    return "/admin/dashboard";
  }
  if (isManagerRole(activeRole)) {
    return "/premium-job-manager";
  }
  if (activeRole === "candidate" || activeRole === "student") {
    return CANDIDATE_TARGET_ROUTES[targetType] || "/student/dashboard";
  }
  return null;
};

// Helper Guard to redirect logged-in users away from landing pages directly to their portal
const PublicRouteGuard = ({ element, targetType = "dashboard", allowAdmin = false }) => {
  const token = tokenStorage.getToken();
  if (!token || !isTokenValid(token)) {
    return element;
  }

  const activeRole = String(getUserRole() || "").toLowerCase();
  if (allowAdmin && (activeRole === "admin" || normalizeRole(activeRole) === "subadmin")) {
    return element;
  }

  const redirectPath = getPublicRedirectPath(activeRole, targetType);
  return redirectPath ? <Navigate to={redirectPath} replace /> : element;
};

// 1. Landing Page Components (Home eager-loaded to avoid initial Suspense spinner)
const InternshipList = lazy(
  () => import("../pages/landing_page/Internships/InternshipList"),
);
const InternshipDetails = lazy(
  () => import("../pages/landing_page/Internships/InternshipDetails"),
);
const Jobs = lazy(() => import("../pages/landing_page/Jobs/JobsList"));
const JobDetails = lazy(() => import("../pages/landing_page/Jobs/JobDetails"));
const PremiumInternship = lazy(
  () => import("../pages/landing_page/Premium/PremiumInternship"),
);
const CorporateLaunchpadLanding = lazy(
  () =>
    import("../pages/Candidate/Premium/CorporateLaunchpad/CorporateLaunchpad"),
);
const ManagedHiringList = lazy(
  () => import("../pages/landing_page/managedhiring/ManagedHiringList"),
);
const PremiumOpportunityDetails = lazy(
  () => import("../pages/landing_page/managedhiring/PremiumOpportunityDetails"),
);
const NotFound = lazy(() => import("../components/NotFound/NotFound"));

// 2. Lazy Loaded Recruiter Auth Components
const RecruiterLogin = lazy(
  () => import("../pages/auth/RecruiterLogin/RecruiterLogin"),
);
const AdminLogin = lazy(
  () => import("../pages/auth/AdminLogin/AdminLogin"),
);
const RecruiterSignup = lazy(
  () => import("../pages/auth/RecruiterSignup/RecruiterSignup"),
);
const RecruiterEmailVerification = lazy(
  () =>
    import("../pages/auth/RecruiterEmailVerification/RecruiterEmailVerification"),
);

// 3. Lazy Loaded Candidate Auth & Verification Components
const CandidateLogin = lazy(
  () => import("../pages/auth/CandidateLogin/CandidateLogin"),
);
const CandidateSignup = lazy(
  () => import("../pages/auth/CandidateSignup/CandidateSignup"),
);
const CandidateVerification = lazy(
  () => import("../pages/auth/CandidateSignup/CandidateVerification"),
);
const StudentEmailVerification = lazy(
  () => import("../pages/auth/UpdateEmail/StudentEmailVerification"),
);

// 4. Lazy Loaded Candidate Onboarding Components
const PersonalInfo = lazy(
  () => import("../pages/Candidate/Onboarding/steps/PersonalInfo"),
);
const AcademicCredentials = lazy(
  () => import("../pages/Candidate/Onboarding/steps/AcademicCredentials"),
);
const ResumeUpload = lazy(
  () => import("../pages/Candidate/Onboarding/steps/ResumeUpload"),
);
const WorkExperience = lazy(
  () => import("../pages/Candidate/Onboarding/steps/WorkExperience"),
);
const CareerPreferences = lazy(
  () => import("../pages/Candidate/Onboarding/steps/CareerPreferences"),
);

const PublicRoute = () => {
  return (
    <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID || "missing_client_id"}>
      <Routes>
      {/* ================= SECTION 1: PUBLIC LANDING PAGES ================= */}
      <Route element={<PublicLayout />}>
          <Route
            path="/"
            element={<PublicRouteGuard element={<Home />} targetType="dashboard" />}
          />
          <Route
            path="/internships"
            element={<PublicRouteGuard element={<InternshipList />} targetType="internships" />}
          />
          <Route
            path="/internships/explore-internship"
            element={<PublicRouteGuard element={<InternshipDetails />} targetType="internships" />}
          />
          <Route
            path="/internships/:slug"
            element={<PublicRouteGuard element={<InternshipDetails />} targetType="internships" allowAdmin />}
          />
          <Route
            path="/premium-opportunities"
            element={<ManagedHiringList />}
          />
          <Route
            path="/premium-opportunities/job/:slug"
            element={<PremiumOpportunityDetails />}
          />
          <Route
            path="/premium-opportunities/internship/:slug"
            element={<PremiumOpportunityDetails />}
          />
          <Route
            path="/premium-opportunities/:type/:slug"
            element={<PremiumOpportunityDetails />}
          />
          <Route
            path="/premium-opportunities/:slug"
            element={<PremiumOpportunityDetails />}
          />
          <Route
            path="/jobs"
            element={<PublicRouteGuard element={<Jobs />} targetType="jobs" />}
          />
          <Route
            path="/jobs/explore-job"
            element={<PublicRouteGuard element={<JobDetails />} targetType="jobs" />}
          />
          <Route
            path="/jobs/Explore-job"
            element={<Navigate to="/jobs/explore-job" replace />}
          />
          <Route
            path="/jobs/:slug"
            element={<PublicRouteGuard element={<JobDetails />} targetType="jobs" allowAdmin />}
          />
          <Route
            path="/colleges&tpos"
            element={<PublicRouteGuard element={<CollageTpo />} targetType="dashboard" />}
          />

          <Route path="/grievance-redressal" element={<GrievanceRedressal />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/terms&services" element={<TermsAndServices />} />

          <Route
            path="/premium"
            element={<Navigate to="/premium/internship" replace />}
          />
          <Route path="/premium/internship" element={<PremiumInternship />} />
          <Route
            path="/premium/corporate-launchpad"
            element={<CorporateLaunchpadLanding />}
          />
        </Route>

        <Route element={<FullscreenSuspenseOutlet />}>
          {/* ================= SECTION 2: AUTHENTICATION PAGES ================= */}
          <Route element={<GuestRoute />}>
            {/* Super Admin Secret Route */}
            <Route
              path={import.meta.env.VITE_SUPER_ADMIN_ROUTE || "/hs-secure-root-9874/login"}
              element={<AdminLogin />}
            />

            {/* Recruiter Auth */}
            <Route path="/recruiter-login" element={<RecruiterLogin />} />
            <Route path="/recruiter-signup" element={<RecruiterSignup />} />
            <Route
              path="/recruiter-email-verification"
              element={<RecruiterEmailVerification />}
            />

            {/* Student Auth (Canonical /student-login & /student-signup) */}
            <Route path="/student-login" element={<CandidateLogin />} />
            <Route path="/candidate-login" element={<Navigate to="/student-login" replace />} />
            <Route path="/student-signup" element={<CandidateSignup />} />
            <Route path="/candidate-signup" element={<Navigate to="/student-signup" replace />} />
            <Route
              path="/student-signup/verify"
              element={<CandidateVerification />}
            />
            <Route
              path="/candidate-signup/verify"
              element={<Navigate to="/student-signup/verify" replace />}
            />
            <Route
              path="/student-email-verification"
              element={<StudentEmailVerification />}
            />
          </Route>

          {/* ================= SECTION 3: CANDIDATE ONBOARDING STEPS ================= */}
          <Route
            element={
              <ProtectedRoute
                redirectTo="/candidate-login"
                allowedRoles={["candidate", "student"]}
              />
            }
          >
            <Route path="/personal-info" element={<PersonalInfo />} />
            <Route path="/academic-credentials" element={<AcademicCredentials />} />
            <Route path="/work-experience" element={<WorkExperience />} />
            <Route path="/resume-upload" element={<ResumeUpload />} />
            <Route path="/career-preferences" element={<CareerPreferences />} />
          </Route>

          {/* ================= SECTION 4: 404 NOT FOUND ROUTE ================= */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </GoogleOAuthProvider>
  );
};

export default PublicRoute;
