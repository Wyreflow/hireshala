import { lazy } from "react";
import { Route, Routes, Navigate } from "react-router-dom";

import RecruiterManageHiringLayout from "../layouts/RecruiterManageHiringLayout";
import ProtectedRoute from "./ProtectedRoute";
import { FullscreenSuspenseOutlet } from "../components/Common_ui/SuspenseOutlet";
import { ADMIN_LOGIN_ROUTE } from "../utils/helper/recruiterBasePath";

// Lazy-loaded pages
const Selected = lazy(() => import("../pages/recruiter-manage-hiring/selected/Selected"));
const Setings = lazy(() => import("../pages/recruiter-manage-hiring/Settings/Setings"));
const InternshipDetails = lazy(
  () => import("../pages/recruiter-manage-hiring/Internships/InternshipDetails/InternshipDetails"),
);
const PostInternshipOpportunity = lazy(
  () => import("../pages/recruiter-manage-hiring/PostOpportunity/PostInternshipOpportunity"),
);
const PostOpportunity = lazy(
  () => import("../pages/recruiter-manage-hiring/PostOpportunity/PostOpportunity"),
);
const RecruiterDashboard = lazy(
  () => import("../pages/recruiter-manage-hiring/Dashboard/component/RecruiterDashboard"),
);
const Applications = lazy(
  () => import("../pages/recruiter-manage-hiring/Applications/Applications"),
);
const Shortlisted = lazy(
  () => import("../pages/recruiter-manage-hiring/Shortlisted/Shortlisted"),
);
const NotFound = lazy(() => import("../components/NotFound/NotFound"));
const PostInternship = lazy(
  () => import("../pages/recruiter-manage-hiring/PostOpportunity/PostInternship"),
);
const PostJob = lazy(
  () => import("../pages/recruiter-manage-hiring/PostOpportunity/PostJob"),
);
const RecruiterProfile = lazy(
  () => import("../pages/recruiter-manage-hiring/RecruiterProfile/RecruiterProfile"),
);
const RecruiterInfo = lazy(
  () => import("../pages/recruiter-manage-hiring/recruiterInfo/recruiterInfo/RecruiterInfo"),
);
const UnderReviewListings = lazy(
  () => import("../pages/recruiter-manage-hiring/Jobs/UnderReviewListings"),
);
const JobDetails = lazy(
  () => import("../pages/recruiter-manage-hiring/Jobs/JobDetails/JobDetails"),
);

const RecruiterManageHiringRoute = () => {
  return (
    <Routes>
      <Route
        element={
          <ProtectedRoute
            redirectTo={ADMIN_LOGIN_ROUTE}
            allowedRoles={[
              "recruiter",
              "employer",
              "company",
              "managed_hiring_recruiter",
              "managed_recruiter",
            ]}
          />
        }
      >
        <Route element={<FullscreenSuspenseOutlet />}>
          <Route path="info" element={<RecruiterInfo />} />
          <Route path="post-job" element={<PostJob />} />
          <Route path="post-internship" element={<PostInternship />} />
        </Route>
        <Route path="company-info" element={<Navigate to="../profile" replace />} />
        <Route path="job-post" element={<Navigate to="../post-job" replace />} />
        <Route path="internship-post" element={<Navigate to="../post-internship" replace />} />

          {/* Protected Recruiter Manage Hiring Layout Routes */}
          <Route element={<RecruiterManageHiringLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="profile" element={<RecruiterProfile />} />
            <Route path="dashboard" element={<RecruiterDashboard />} />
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
            <Route path="candidates" element={<Navigate to="/premium-hr-recruiter/shortlisted" replace />} />
            <Route path="applications" element={<Applications />} />
            <Route path="settings" element={<Setings />} />

            {/* Explicit redirect away from excluded routes */}
            <Route path="notifications" element={<Navigate to="../dashboard" replace />} />
            <Route path="help-support" element={<Navigate to="dashboard" replace />} />
            <Route path="pricing" element={<Navigate to="dashboard" replace />} />

            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
    </Routes>
  );
};

export default RecruiterManageHiringRoute;
