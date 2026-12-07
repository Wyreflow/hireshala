import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import AdminLayout from "../layouts/AdminLayout";
import ProtectedRoute from "./ProtectedRoute";
import Loader from "../components/Common_ui/Loader/Loader";

const NotFound = lazy(() => import("../components/NotFound/NotFound"));
const Dashboard = lazy(() => import("../pages/admin/Dashboard/Dashboard"));
const StudentAccounts = lazy(() => import("../pages/admin/StudentAccounts/StudentAccounts"));
const CareerSupportEnrollments = lazy(() => import("../pages/admin/CareerSupportEnrollments/CareerSupportEnrollments"));
const CareerSupportTickets = lazy(() => import("../pages/admin/CareerSupportTickets/CareerSupportTickets"));
const SelectedStudents = lazy(() => import("../pages/admin/SelectedStudents/SelectedStudents"));
const StudentEnquiries = lazy(() => import("../pages/admin/StudentEnquiries/StudentEnquiries"));
const CollegeTpoEnquiries = lazy(() => import("../pages/admin/CollegeTpoEnquiries/CollegeTpoEnquiries"));
const ManagedHiringEnquiries = lazy(() => import("../pages/admin/ManagedHiringEnquiries/ManagedHiringEnquiries"));
const InternshipProgramEnquiries = lazy(() => import("../pages/admin/InternshipProgramEnquiries/InternshipProgramEnquiries"));
const InternshipProgramEnrollments = lazy(() => import("../pages/admin/InternshipProgramEnrollments/InternshipProgramEnrollments"));
const InternshipProfiles = lazy(() => import("../pages/admin/InternshipProfiles/InternshipProfiles"));
const CorporateLaunchpadProfiles = lazy(() => import("../pages/admin/CorporateLaunchpadProfiles/CorporateLaunchpadProfiles"));
const CorporateLaunchpadEnquiries = lazy(() => import("../pages/admin/CorporateLaunchpadEnquiries/CorporateLaunchpadEnquiries"));
const CorporateLaunchpadEnrollments = lazy(() => import("../pages/admin/CorporateLaunchpadEnrollments/CorporateLaunchpadEnrollments"));
const PremiumJobsHrRecruiter = lazy(() => import("../pages/admin/PremiumJobsHrRecruiter/PremiumJobsHrRecruiter"));
const PremiumJobManagerManagement = lazy(() => import("../pages/admin/PremiumJobManagerManagement/PremiumJobManagerManagement"));
const PremiumOpportunities = lazy(() => import("../pages/admin/PremiumOpportunities/PremiumOpportunities"));
const TotalVacancies = lazy(() => import("../pages/admin/TotalVacancies/TotalVacancies"));
const RecruiterAccounts = lazy(() => import("../pages/admin/RecruiterAccounts/RecruiterAccounts"));
const RecruiterPlanManagement = lazy(() => import("../pages/admin/RecruiterPlanManagement/RecruiterPlanManagement"));
const PostedJobs = lazy(() => import("../pages/admin/PostedJobs/PostedJobs"));
const PostedInternships = lazy(() => import("../pages/admin/PostedInternships/PostedInternships"));
const UnderReview = lazy(() => import("../pages/admin/UnderReview/UnderReview"));
const RecruiterEnquiries = lazy(() => import("../pages/admin/RecruiterEnquiries/RecruiterEnquiries"));
const PartnerCompanies = lazy(() => import("../pages/admin/PartnerCompanies/PartnerCompanies"));
const PaymentManagement = lazy(() => import("../pages/admin/PaymentManagement/PaymentManagement"));
const PricingManagement = lazy(() => import("../pages/admin/PricingManagement/PricingManagement"));
const SubAdminManagement = lazy(() => import("../pages/admin/SubAdminManagement/SubAdminManagement"));
const Settings = lazy(() => import("../pages/admin/Settings/Settings"));

const RecruiterManagement = lazy(() => import("../pages/admin/RecruiterManagement/RecruiterManagement"));
const Refund = lazy(() => import("../pages/admin/Dashboard/refund/Refund"));
const MyProfile = lazy(() => import("../pages/admin/MyProfile/MyProfile"));

const withSuspense = (element) => (
  <Suspense fallback={<Loader />}>{element}</Suspense>
);

const AdminRouter = () => {
  return (
    <Routes>
      {/* Protected Admin Routes (admin / sub-admin / super-admin roles only) */}
      <Route
        element={
          <ProtectedRoute
            redirectTo={import.meta.env.VITE_SUPER_ADMIN_ROUTE || "/hs-secure-root-9874/login"}
            allowedRoles={["admin", "sub-admin", "subadmin", "super-admin"]}
          />
        }
      >
        {/* Admin Layout (Pathless layout to avoid remounting on route transitions) */}
        <Route element={<AdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={withSuspense(<Dashboard />)} />
          <Route path="dashboard/refunds" element={withSuspense(<Refund />)} />

          {/* Student Management */}
          <Route path="student-accounts" element={withSuspense(<StudentAccounts />)} />
          <Route path="career-support-enrollments" element={withSuspense(<CareerSupportEnrollments />)} />
          <Route path="career-support-tickets" element={withSuspense(<CareerSupportTickets />)} />
          <Route path="selected-students" element={withSuspense(<SelectedStudents />)} />

          {/* Enquiries */}
          <Route path="student-enquiries" element={withSuspense(<StudentEnquiries />)} />
          <Route path="college-tpo-enquiries" element={withSuspense(<CollegeTpoEnquiries />)} />
          <Route path="managed-hiring-enquiries" element={withSuspense(<ManagedHiringEnquiries />)} />

          {/* Internship Program */}
          <Route path="internship-program-enquiries" element={withSuspense(<InternshipProgramEnquiries />)} />
          <Route path="internship-program-enrollments" element={withSuspense(<InternshipProgramEnrollments />)} />
          <Route path="internship-profiles" element={withSuspense(<InternshipProfiles />)} />

          {/* Corporate Launchpad */}
          <Route path="corporate-launchpad-enquiries" element={withSuspense(<CorporateLaunchpadEnquiries />)} />
          <Route path="corporate-launchpad-enrollments" element={withSuspense(<CorporateLaunchpadEnrollments />)} />
          <Route path="corporate-launchpad-profiles" element={withSuspense(<CorporateLaunchpadProfiles />)} />

          {/* Premium Jobs Controls */}
          <Route path="premium-jobs-hr-recruiter" element={withSuspense(<PremiumJobsHrRecruiter />)} />
          <Route path="premium-job-manager-management" element={withSuspense(<PremiumJobManagerManagement />)} />
          <Route path="premium-opportunities" element={withSuspense(<PremiumOpportunities />)} />
          <Route path="premium-opportunity" element={<Navigate to="/admin/premium-opportunities" replace />} />

          {/* Recruiter Management */}
          <Route path="total-vacancies" element={withSuspense(<TotalVacancies />)} />
          <Route path="recruiter-accounts" element={withSuspense(<RecruiterAccounts />)} />
          <Route path="recruiter-plan-management" element={withSuspense(<RecruiterPlanManagement />)} />
          <Route path="posted-jobs" element={withSuspense(<PostedJobs />)} />
          <Route path="posted-internships" element={withSuspense(<PostedInternships />)} />



          <Route path="under-review" element={withSuspense(<UnderReview />)} />
          <Route path="recruiter-enquiry" element={withSuspense(<RecruiterEnquiries />)} />
          <Route path="recruiter-enquiry" element={withSuspense(<RecruiterEnquiries />)} />

          <Route path="recruiter-enquiries" element={withSuspense(<RecruiterEnquiries />)} />
          <Route path="recruiter-enquiry" element={<Navigate to="/admin/recruiter-enquiries" replace />} />

          {/* Platform Management */}
          <Route path="partner-companies" element={withSuspense(<PartnerCompanies />)} />
          <Route path="payment-management" element={withSuspense(<PaymentManagement />)} />
          <Route path="pricing-management" element={withSuspense(<PricingManagement />)} />
          <Route path="sub-admin-management" element={withSuspense(<SubAdminManagement />)} />

          {/* Settings & Secondary Admin Routes */}
          <Route path="settings" element={withSuspense(<Settings />)} />
          <Route path="profile" element={withSuspense(<MyProfile />)} />
          <Route path="recruiter-account-management" element={withSuspense(<RecruiterManagement />)} />

          {/* Legacy Route Redirects */}
          <Route path="hr-manager" element={<Navigate to="/premium-job-manager" replace />} />
          <Route path="total-sub-admin" element={<Navigate to="/admin/sub-admin-management" replace />} />
        </Route>
      </Route>
      <Route path="*" element={withSuspense(<NotFound />)} />
    </Routes>
  );
};

export default AdminRouter;

