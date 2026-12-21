import { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import Loader from "../components/Common_ui/Loader/Loader";
import ProtectedRoute from "./ProtectedRoute";

const ManagerPortalLayout = lazy(
  () => import("../pages/hrmanagerportal/ManagerPortalLayout")
);
const ManagerDashboard = lazy(
  () => import("../pages/hrmanagerportal/ManagerDashboard")
);
const ManagerOpportunityDetails = lazy(
  () => import("../pages/hrmanagerportal/ManagerOpportunityDetails")
);
const NotFound = lazy(() => import("../components/NotFound/NotFound"));

export default function ManagedHiringPortalRoute() {
  return (
    <Routes>
      <Route
        element={
          <ProtectedRoute
            redirectTo={
              import.meta.env.VITE_SUPER_ADMIN_ROUTE ||
              "/hs-secure-root-9874/login"
            }
            allowedRoles={[
              "admin",
              "sub-admin",
              "subadmin",
              "super-admin",
              "manager",
              "hr-manager",
              "hr_manager",
              "premium-job-manager",
              "premium_job_manager",
            ]}
          />
        }
      >
        <Route
          element={
            <Suspense fallback={<Loader fullscreen />}>
              <ManagerPortalLayout />
            </Suspense>
          }
        >
          <Route index element={<ManagerDashboard />} />
          <Route path="opportunities/:type/:id" element={<ManagerOpportunityDetails />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}
