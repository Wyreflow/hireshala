import { lazy } from "react";
import {
  Route,
  Routes,
  Navigate,
  useParams,
  useSearchParams,
  useLocation,
} from "react-router-dom";

import CandidateLayout from "../layouts/CandidateLayout";
import ProtectedRoute from "./ProtectedRoute";

// Lazy-loaded Student Post-Login Pages
const StudentPostLoginDashboard = lazy(
  () => import("../pages/Candidate/Dashboard/Dashboard"),
);
const Settings = lazy(() => import("../pages/Candidate/Settings/Settings"));
const CareerGuidance = lazy(
  () => import("../pages/Candidate/CareerGuidance/CareerGuidance"),
);
const CareerSupportDashboard = lazy(
  () => import("../pages/Candidate/CareerGuidance/CareerSupportDashboard"),
);
const PlaceholderBlankPage = lazy(
  () => import("../pages/Candidate/Dashboard/component/PlaceholderBlankPage"),
);
const StudentInternshipList = lazy(
  () => import("../pages/Candidate/Internships/StudentInternshipList"),
);
const NotFound = lazy(() => import("../components/NotFound/NotFound"));
const ManagedHiring = lazy(
  () => import("../pages/Candidate/managedhiring/ManagedHiring"),
);
const PremiumOpportunitiesBrowse = lazy(
  () => import("../pages/Candidate/managedhiring/PremiumOpportunitiesBrowse"),
);
const CorporateLaunchpad = lazy(
  () =>
    import("../pages/Candidate/Premium/CorporateLaunchpad/CorporateLaunchpad"),
);
const StudentJobOpenings = lazy(
  () => import("../pages/Candidate/Jobs/StudentJobOpenings"),
);
const InternshipsBrowse = lazy(
  () =>
    import("../pages/Candidate/Internships/ExploreInternship/InternshipsBrowse"),
);
const Job = lazy(() => import("../pages/Candidate/Jobs/ExploreJob/Job"));
const StudentInternshipProgram = lazy(
  () =>
    import(
      "../pages/Candidate/Premium/PremiumInternshipProgram/StudentInternshipProgram"
    ),
);
const InternshipEnrollmentDashboard = lazy(
  () =>
    import(
      "../pages/Candidate/Premium/PremiumInternshipProgram/InternshipEnrollmentDashboard"
    ),
);

const MyProfile = lazy(() => import("../pages/Candidate/Profile/MyProfile"));
const NotificationPage = lazy(
  () => import("../pages/Candidate/Notifications/NotificationPage"),
);
const ApplyInternship = lazy(
  () =>
    import("../pages/Candidate/Internships/ApplyInternship/ApplyInternship"),
);
const ApplyJobs = lazy(
  () => import("../pages/Candidate/Jobs/ApplyJobs/ApplyJobs"),
);
const Application = lazy(
  () => import("../pages/Candidate/Applications/Application"),
);
const ApplicationDetail = lazy(
  () => import("../pages/Candidate/Applications/ApplicationDetail"),
);

// Helper Redirect Components with query and parameter support
const ExploreOpportunityRedirect = () => {
  const { slug, id } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const target =
    id ||
    slug ||
    searchParams.get("id") ||
    searchParams.get("slug") ||
    location.state?.selectedSlug;

  return (
    <Navigate
      to={
        target
          ? `/student/opportunities/internship/${target}`
          : "/student/opportunities/internship"
      }
      replace
      state={{ selectedSlug: target, ...(location.state || {}) }}
    />
  );
};

const ExploreJobRedirect = () => {
  const { slug, id } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const target =
    id ||
    slug ||
    searchParams.get("id") ||
    searchParams.get("slug") ||
    location.state?.selectedSlug;

  return (
    <Navigate
      to={
        target
          ? `/student/opportunities/job/${target}`
          : "/student/opportunities/job"
      }
      replace
      state={{ selectedSlug: target, ...(location.state || {}) }}
    />
  );
};

const ExploreOpportunityApplyRedirect = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const target = id || searchParams.get("id") || searchParams.get("slug");

  return (
    <Navigate
      to={
        target
          ? `/student/opportunities/internship/${target}/apply`
          : "/student/opportunities/internship/apply"
      }
      replace
      state={{ selectedSlug: target }}
    />
  );
};

const ExploreJobApplyRedirect = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const target = id || searchParams.get("id") || searchParams.get("slug");

  return (
    <Navigate
      to={
        target
          ? `/student/opportunities/job/${target}/apply`
          : "/student/opportunities/job/apply"
      }
      replace
      state={{ selectedSlug: target }}
    />
  );
};

export default function StudentPortalRoute() {
  return (
    <Routes>
      {/* Protected Candidate / Student Routes */}
        <Route
          element={
            <ProtectedRoute
              redirectTo="/candidate-login"
              allowedRoles={["candidate", "student"]}
            />
          }
        >
          <Route element={<CandidateLayout />}>
            {/* 1. Dashboard */}
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<StudentPostLoginDashboard />} />

            {/* 2. Career Support */}
            <Route path="career-support" element={<CareerGuidance />} />
            <Route
              path="career-support/dashboard"
              element={<CareerSupportDashboard />}
            />
            <Route
              path="career-support/enrolled"
              element={<Navigate to="../dashboard" replace />}
            />
            <Route
              path="career-support/booking"
              element={<Navigate to="../dashboard" replace />}
            />

            {/* 3. Applications */}
            <Route path="applications" element={<Application />} />
            <Route path="applications/:id" element={<ApplicationDetail />} />

            {/* 4. Profile, Notifications & Settings */}
            <Route path="profile" element={<MyProfile />} />
            <Route path="notifications" element={<NotificationPage />} />
            <Route path="settings" element={<Settings />} />

            {/* 5. Premium Programs */}
            <Route
              path="internship-program"
              element={<StudentInternshipProgram />}
            />
            <Route
              path="internship-program/enrolled"
              element={<InternshipEnrollmentDashboard />}
            />
            <Route
              path="internship-enrollment"
              element={<Navigate to="../internship-program/enrolled" replace />}
            />
            <Route
              path="premium/internship-program/apply"
              element={<Navigate to="../internship-program/enrolled" replace />}
            />
            <Route
              path="corporate-launchpad"
              element={<CorporateLaunchpad />}
            />
            <Route
              path="premium/corporate-launchpad/apply"
              element={<Navigate to="/student/corporate-launchpad" replace />}
            />

            <Route
              path="go-premium"
              element={<Navigate to="internship-program" replace />}
            />
            <Route
              path="go-premium/internship-program"
              element={<Navigate to="../internship-program" replace />}
            />
            <Route
              path="go-premium/internship-program/enrolled"
              element={<Navigate to="../internship-program/enrolled" replace />}
            />
            <Route
              path="go-premium/corporate-launchpad"
              element={<Navigate to="../corporate-launchpad" replace />}
            />

            {/* 6. Canonical Opportunities Routes */}
            {/* Internships Browse */}
            <Route
              path="opportunities/internship"
              element={<InternshipsBrowse />}
            />
            <Route
              path="opportunities/internship/:id"
              element={<InternshipsBrowse />}
            />
            <Route
              path="opportunities/internship/:id/apply"
              element={<ApplyInternship />}
            />
            <Route
              path="opportunities/internship/apply"
              element={<ApplyInternship />}
            />
            <Route
              path="opportunities/internship/apply/:id"
              element={<ApplyInternship />}
            />

            {/* Jobs Browse */}
            <Route path="opportunities/job" element={<Job />} />
            <Route path="opportunities/job/:id" element={<Job />} />
            <Route
              path="opportunities/job/:id/apply"
              element={<ApplyJobs />}
            />
            <Route path="opportunities/job/apply" element={<ApplyJobs />} />
            <Route
              path="opportunities/job/apply/:id"
              element={<ApplyJobs />}
            />

            {/* 7. Premium Opportunities (Managed Hiring) */}
            <Route
              path="premium-opportunities"
              element={<ManagedHiring />}
            />
            <Route
              path="premium-opportunities/:id"
              element={<PremiumOpportunitiesBrowse />}
            />
            <Route
              path="premium-opportunities/:type/:id"
              element={<PremiumOpportunitiesBrowse />}
            />
            <Route
              path="premium-opportunities/internship/:id/apply"
              element={<ApplyInternship />}
            />
            <Route
              path="premium-opportunities/internship/apply"
              element={<ApplyInternship />}
            />
            <Route
              path="premium-opportunities/internship/apply/:id"
              element={<ApplyInternship />}
            />
            <Route
              path="premium-opportunities/job/:id/apply"
              element={<ApplyJobs />}
            />
            <Route
              path="premium-opportunities/job/apply"
              element={<ApplyJobs />}
            />
            <Route
              path="premium-opportunities/job/apply/:id"
              element={<ApplyJobs />}
            />
            <Route
              path="premium-opportunities/apply/:id"
              element={<ApplyJobs />}
            />
            <Route
              path="premium-opportunities/:id/apply"
              element={<ApplyJobs />}
            />

            {/* 8. Backward Compatibility Redirects */}
            <Route
              path="opportunities/internships"
              element={<StudentInternshipList />}
            />
            <Route
              path="opportunities/internships/:slug"
              element={<ExploreOpportunityRedirect />}
            />
            <Route
              path="opportunities/explore-opprtunity"
              element={<ExploreOpportunityRedirect />}
            />
            <Route
              path="opportunities/explore-opprtunity/apply"
              element={<ExploreOpportunityApplyRedirect />}
            />
            <Route
              path="opportunities/explore-opprtunity/apply/:id"
              element={<ExploreOpportunityApplyRedirect />}
            />

            <Route
              path="opportunities/job-openings"
              element={<StudentJobOpenings />}
            />
            <Route
              path="opportunities/job-openings/:slug"
              element={<ExploreJobRedirect />}
            />
            <Route
              path="opportunities/explore-job"
              element={<ExploreJobRedirect />}
            />
            <Route
              path="opportunities/explore-job/apply"
              element={<ExploreJobApplyRedirect />}
            />
            <Route
              path="opportunities/explore-job/apply/:id"
              element={<ExploreJobApplyRedirect />}
            />

            <Route
              path="placeholder"
              element={<PlaceholderBlankPage pageName="placeholder" />}
            />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
    </Routes>
  );
}

