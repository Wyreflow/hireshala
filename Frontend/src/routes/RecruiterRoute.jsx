import { lazy } from "react";
import { Route, Routes, Navigate } from "react-router-dom";

import RecruiterLayout from "../layouts/RecruiterLayout";
import ProtectedRoute from "./ProtectedRoute";
import { FullscreenSuspenseOutlet } from "../components/Common_ui/SuspenseOutlet";

// Lazy-loaded pages
const Selected = lazy(() => import("../pages/recruiter/selected/Selected"));
const Setings = lazy(() => import("../pages/recruiter/Settings/Setings"));
const InternshipDetails = lazy(() => import("../pages/recruiter/Internships/InternshipDetails/InternshipDetails"));
const PostInternshipOpportunity = lazy(() => import("../pages/recruiter/PostOpportunity/PostInternshipOpportunity"));
const PostOpportunity = lazy(
  () => import("../pages/recruiter/PostOpportunity/PostOpportunity"),
);
const RecruiterDashboard = lazy(
  () => import("../pages/recruiter/Dashboard/component/RecruiterDashboard"),
);
const Applications = lazy(
  () => import("../pages/recruiter/Applications/Applications"),
);
const Shortlisted = lazy(
  () => import("../pages/recruiter/Shortlisted/Shortlisted"),
);
const NotFound = lazy(() => import("../components/NotFound/NotFound"));
const PostInternship = lazy(
  () => import("../pages/recruiter/PostOpportunity/PostInternship"),
);
const PostJob = lazy(
  () => import("../pages/recruiter/PostOpportunity/PostJob"),
);
const RecruiterProfile = lazy(
  () => import("../pages/recruiter/RecruiterProfile/RecruiterProfile"),
);
const RecruiterInfo = lazy(
  () => import("../pages/recruiter/recruiterInfo/recruiterInfo/RecruiterInfo"),
);
const CompanyInfo = lazy(
  () => import("../pages/recruiter/recruiterInfo/companyInfo/CompanyInfo"),
);

const UnderReviewListings = lazy(
  () => import("../pages/recruiter/Jobs/UnderReviewListings"),
);
const JobDetails = lazy(
  () => import("../pages/recruiter/Jobs/JobDetails/JobDetails"),
);
const NotificationPage = lazy(
  () => import("../pages/recruiter/Notifications/NotificationPage"),
);
const HelpSupport = lazy(
  () => import("../pages/recruiter/HelpSupport/HelpSupport"),
);
const Pricing = lazy(
  () => import("../pages/recruiter/Pricing/Pricing"),
);

const RecruiterRoute = () => {
  return (
    <Routes>
      {/* Protected Recruiter Routes (recruiter / employer / company roles only) */}
      <Route element={<ProtectedRoute redirectTo="/recruiter-login" allowedRoles={["recruiter", "employer", "company"]} />}>
        <Route element={<FullscreenSuspenseOutlet />}>
          {/* Recruiter Details Routes */}
          <Route path="info" element={<RecruiterInfo />} />
          <Route path="company-info" element={<CompanyInfo />} />

          {/* Post-opportunity pages - Outside RecruiterLayout */}
          <Route path="post-internship" element={<PostInternship />} />
          <Route path="post-job" element={<PostJob />} />
        </Route>

          {/* Protected Recruiter Layout Routes */}
          <Route element={<RecruiterLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="profile" element={<RecruiterProfile />} />
            <Route path="dashboard" element={<RecruiterDashboard />} />
            <Route path="notifications" element={<NotificationPage />} />
            <Route path="jobs" element={<PostOpportunity listType="all" />} />
            <Route path="jobs/details" element={<JobDetails />} />
            <Route path="jobs/details/:id" element={<JobDetails />} />

            <Route path="internships" element={<PostInternshipOpportunity />} />
            <Route path="internships/details" element={<InternshipDetails />} />
            <Route path="internships/details/:id" element={<InternshipDetails />} />

            {/* UnderReview Jobs PAGE ROUTE */}
            <Route path="jobs/under-review" element={<UnderReviewListings />} />
            <Route path="selected" element={<Selected />} />
            <Route path="selected/:id" element={<Selected />} />
            <Route path="shortlisted" element={<Shortlisted />} />
            <Route path="shortlisted/:id" element={<Shortlisted />} />
            <Route path="candidates" element={<Navigate to="/recruiter/shortlisted" replace />} />
            <Route path="applications" element={<Applications />} />
            <Route path="help-support" element={<HelpSupport />} />
            <Route path="pricing" element={<Pricing />} />
            <Route path="settings" element={<Setings />} />

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
    </Routes>
  );
};

export default RecruiterRoute;

