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
const AdminCreatedRecruiters = lazy(() => import("../pages/admin/AdminCreatedRecruiters/AdminCreatedRecruiters"));
const RecruiterPlanManagement = lazy(() => import("../pages/admin/RecruiterPlanManagement/RecruiterPlanManagement"));
const PostedJobs = lazy(() => import("../pages/admin/PostedJobs/PostedJobs"));
const PostedInternships = lazy(() => import("../pages/admin/PostedInternships/PostedInternships"));
const UnderReview = lazy(() => import("../pages/admin/UnderReview/UnderReview"));
const RecruiterEnquiries = lazy(() => import("../pages/admin/RecruiterEnquiries/RecruiterEnquiries"));
const PartnerCompanies = lazy(() => import("../pages/admin/PartnerCompanies/PartnerCompanies"));
const PaymentManagement = lazy(() => import("../pages/admin/PaymentManagement/PaymentManagement"));
const PricingManagement = lazy(() => import("../pages/admin/PricingManagement/PricingManagement"));
const CouponVoucher = lazy(() => import("../pages/admin/CouponVoucher/CouponVoucher"));
const BrokerVoucher = lazy(() => import("../pages/admin/BrokerVoucher/BrokerVoucher"));
const AffiliateMarketing = lazy(() => import("../pages/admin/AffiliateMarketing/AffiliateMarketing"));
const ReferAndEarn = lazy(() => import("../pages/admin/ReferAndEarn/ReferAndEarn"));
const VoucherAnalytics = lazy(() => import("../pages/admin/VoucherAnalytics/VoucherAnalytics"));
const SubAdminManagement = lazy(() => import("../pages/admin/SubAdminManagement/SubAdminManagement"));
const SecurityLogs = lazy(() => import("../pages/admin/SecurityLogs/SecurityLogs"));
const ClearedSecurityLogs = lazy(() => import("../pages/admin/SecurityLogs/ClearedSecurityLogs"));
const BulkEmail = lazy(() => import("../pages/admin/BulkEmail/BulkEmail"));
const Settings = lazy(() => import("../pages/admin/Settings/Settings"));
const RecruiterManagement = lazy(() => import("../pages/admin/RecruiterManagement/RecruiterManagement"));
const Refund = lazy(() => import("../pages/admin/Dashboard/refund/Refund"));
const MyProfile = lazy(() => import("../pages/admin/MyProfile/MyProfile"));

const ADMIN_ROUTES = [
  { path: "dashboard", Component: Dashboard },
  { path: "dashboard/refunds", Component: Refund },

  // Student Management
  { path: "student-accounts", Component: StudentAccounts },
  { path: "career-support-enrollments", Component: CareerSupportEnrollments },
  { path: "career-support-tickets", Component: CareerSupportTickets },
  { path: "selected-students", Component: SelectedStudents },

  // Enquiries
  { path: "student-enquiries", Component: StudentEnquiries },
  { path: "college-tpo-enquiries", Component: CollegeTpoEnquiries },
  { path: "managed-hiring-enquiries", Component: ManagedHiringEnquiries },

  // Internship Program
  { path: "internship-program-enquiries", Component: InternshipProgramEnquiries },
  { path: "internship-program-enrollments", Component: InternshipProgramEnrollments },
  { path: "internship-profiles", Component: InternshipProfiles },

  // Corporate Launchpad
  { path: "corporate-launchpad-enquiries", Component: CorporateLaunchpadEnquiries },
  { path: "corporate-launchpad-enrollments", Component: CorporateLaunchpadEnrollments },
  { path: "corporate-launchpad-profiles", Component: CorporateLaunchpadProfiles },

  // Premium Jobs Controls
  { path: "premium-jobs-hr-recruiter", Component: PremiumJobsHrRecruiter },
  { path: "premium-job-manager-management", Component: PremiumJobManagerManagement },
  { path: "premium-opportunities", Component: PremiumOpportunities },

  // Recruiter Management
  { path: "total-vacancies", Component: TotalVacancies },
  { path: "recruiter-accounts", Component: RecruiterAccounts },
  { path: "admin-created-recruiters", Component: AdminCreatedRecruiters },
  { path: "recruiter-plan-management", Component: RecruiterPlanManagement },
  { path: "posted-jobs", Component: PostedJobs },
  { path: "posted-internships", Component: PostedInternships },
  { path: "under-review", Component: UnderReview },
  { path: "recruiter-enquiries", Component: RecruiterEnquiries },

  // Platform Management
  { path: "partner-companies", Component: PartnerCompanies },
  { path: "payment-management", Component: PaymentManagement },
  { path: "pricing-management", Component: PricingManagement },
  { path: "discount-coupon", Component: CouponVoucher },
  { path: "coupon-and-voucher", Component: CouponVoucher },
  { path: "broker-vouchers", Component: BrokerVoucher },
  { path: "affiliate-marketing", Component: AffiliateMarketing },
  { path: "refer-and-earn", Component: ReferAndEarn },
  { path: "voucher-analytics", Component: VoucherAnalytics },
  { path: "sub-admin-management", Component: SubAdminManagement },
  { path: "security-logs", Component: SecurityLogs },
  { path: "security-logs-cleared", Component: ClearedSecurityLogs },
  { path: "security-logs/cleared", Component: ClearedSecurityLogs },
  { path: "security", Component: SecurityLogs },
  { path: "security/cleared", Component: ClearedSecurityLogs },
  { path: "bulk-emails", Component: BulkEmail },

  // Settings & Secondary Admin Routes
  { path: "settings", Component: Settings },
  { path: "profile", Component: MyProfile },
  { path: "recruiter-account-management", Component: RecruiterManagement },
];

const ADMIN_REDIRECTS = [
  { from: "premium-opportunity", to: "/admin/premium-opportunities" },
  { from: "recruiter-enquiry", to: "/admin/recruiter-enquiries" },
  { from: "hr-manager", to: "/premium-job-manager" },
  { from: "total-sub-admin", to: "/admin/sub-admin-management" },
  { from: "coupons", to: "/admin/discount-coupon" },
  { from: "broker-voucher", to: "/admin/broker-vouchers" },
  { from: "affiliate-vouchers", to: "/admin/affiliate-marketing" },
  { from: "affiliate-voucher", to: "/admin/affiliate-marketing" },
  { from: "refer-earn", to: "/admin/refer-and-earn" },
  { from: "coupon-analytics", to: "/admin/voucher-analytics" },
];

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
        {/* Admin Layout (Pathless layout to avoid remounting on route transitions; provides Suspense boundary) */}
        <Route element={<AdminLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          {ADMIN_ROUTES.map(({ path, Component }) => (
            <Route key={path} path={path} element={<Component />} />
          ))}
          {ADMIN_ROUTES.map(({ path, Component }) => (
            <Route key={`${path}-id`} path={`${path}/:id`} element={<Component />} />
          ))}
          {ADMIN_REDIRECTS.map(({ from, to }) => (
            <Route key={from} path={from} element={<Navigate to={to} replace />} />
          ))}
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <Suspense fallback={<Loader />}>
            <NotFound />
          </Suspense>
        }
      />
    </Routes>
  );
};

export default AdminRouter;
