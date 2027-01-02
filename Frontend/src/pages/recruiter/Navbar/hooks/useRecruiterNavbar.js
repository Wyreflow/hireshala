import { useState, useCallback } from "react";

import { getRecruiterUnreadNotificationCount } from "../../../../services/recruiter/recruiter-notification";
import { useUnreadNotificationCount } from "../../../../hooks/useUnreadCount";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import { useLogout } from "../../../../hooks/useLogout";

/**
 * Custom hook to encapsulate recruiter navbar logic:
 * - Recruiter signup information
 * - Unread notification count (when enabled for the current portal)
 * - Notification drawer state
 * - Logout modal and sign-out handler via useLogout
 */
export function useRecruiterNavbar({ showNotifications = true } = {}) {
  const unreadCount = useUnreadNotificationCount(
    showNotifications ? getRecruiterUnreadNotificationCount : null
  );
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);

  // Safely initialize recruiter info from tokenStorage
  const [recruiterInfo] = useState(() => tokenStorage.getRecruiterSignupInfo());

  // Universal logout hook
  const {
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleSignOut,
  } = useLogout("recruiter");

  const openNotifications = useCallback(() => setIsNotificationOpen(true), []);
  const closeNotifications = useCallback(() => setIsNotificationOpen(false), []);

  return {
    recruiterInfo,
    unreadCount,
    isNotificationOpen,
    openNotifications,
    closeNotifications,
    isLogoutModalOpen,
    openLogoutModal,
    closeLogoutModal,
    handleSignOut,
  };
}

export default useRecruiterNavbar;
