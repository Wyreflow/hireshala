import { useState } from "react";
import RecruiterDashboard from "../Dashboard/component/RecruiterDashboard";
import NotificationDrawer from "./components/NotificationDrawer";

/**
 * NotificationPage (Recruiter)
 * 
 * Renders the Recruiter Dashboard in background with the Notification Drawer open on the right.
 */
export default function NotificationPage() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <div className="relative w-full min-h-screen">
      <RecruiterDashboard />
      <NotificationDrawer 
        isOpen={isOpen} 
        onClose={() => setIsOpen(false)} 
      />
    </div>
  );
}
