import CandidateNotificationDrawer from "../../../Candidate/Notifications/components/NotificationDrawer";
import {
  getRecruiterNotifications,
  getRecruiterUnreadNotificationCount,
  markRecruiterNotificationAsRead,
  markRecruiterAllNotificationsAsRead,
} from "../../../../services/recruiter/recruiter-notification";
import { recruiterProfile as getRecruiterProfile } from "../../../../services/recruiter/recruiter-profile";

export default function NotificationDrawer(props) {
  return (
    <CandidateNotificationDrawer
      {...props}
      isApiDriven={true}
      showProfilePill={true}
      fetchNotificationsFn={getRecruiterNotifications}
      fetchUnreadCountFn={getRecruiterUnreadNotificationCount}
      markAsReadFn={markRecruiterNotificationAsRead}
      markAllAsReadFn={markRecruiterAllNotificationsAsRead}
      fetchProfileFn={getRecruiterProfile}
    />
  );
}
