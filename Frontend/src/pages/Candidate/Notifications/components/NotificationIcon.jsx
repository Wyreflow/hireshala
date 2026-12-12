
import {
  Briefcase,
  GraduationCap,
  Flag,
  Clock,
  CheckCircle2,
  FileText,
  User,
  AlertCircle,
  Trash2,
} from "lucide-react";

const NotificationIcon = ({ type }) => {
  const iconClass = "w-[20px] h-[20px]";

  switch (type) {
    case "opportunity":
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#EAF7F1] flex items-center justify-center shrink-0">
          <GraduationCap className={`${iconClass} text-[#0B8B61]`} />
        </div>
      );

    case "job":
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#F3EEFF] flex items-center justify-center shrink-0">
          <Briefcase className={`${iconClass} text-[#8B5CF6]`} />
        </div>
      );

    case "offer":
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#EEF4FF] flex items-center justify-center shrink-0">
          <Flag className={`${iconClass} text-[#2563EB]`} />
        </div>
      );

    case "profile":
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#FFF3E8] flex items-center justify-center shrink-0">
          <Clock className={`${iconClass} text-[#F97316]`} />
        </div>
      );

    case "security":
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#EEF4FF] flex items-center justify-center shrink-0">
          <CheckCircle2 className={`${iconClass} text-[#2563EB]`} />
        </div>
      );

    case "approved":
      return (
        <div
          data-testid="notification-icon-approved"
          className="w-[44px] h-[44px] rounded-[12px] bg-[#EAF7F1] flex items-center justify-center shrink-0"
        >
          <CheckCircle2 className={`${iconClass} text-[#16A34A]`} />
        </div>
      );

    case "rejected":
      return (
        <div
          data-testid="notification-icon-rejected"
          className="w-[44px] h-[44px] rounded-[12px] bg-[#FEE2E2] flex items-center justify-center shrink-0"
        >
          <AlertCircle className={`${iconClass} text-[#DC2626]`} />
        </div>
      );

    case "deleted":
      return (
        <div
          data-testid="notification-icon-deleted"
          className="w-[44px] h-[44px] rounded-[12px] bg-[#FFE4E6] flex items-center justify-center shrink-0"
        >
          <Trash2 className={`${iconClass} text-[#E11D48]`} />
        </div>
      );

    case "document":
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#EAF7F1] flex items-center justify-center shrink-0">
          <FileText className={`${iconClass} text-[#0B8B61]`} />
        </div>
      );

    default:
      return (
        <div className="w-[44px] h-[44px] rounded-[12px] bg-[#EEF4FF] flex items-center justify-center shrink-0">
          <User className={`${iconClass} text-[#2563EB]`} />
        </div>
      );
  }
};

export default NotificationIcon;
