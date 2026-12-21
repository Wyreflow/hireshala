import { Lock } from "lucide-react";
import bellIcon from "../../../../assets/icons/bell.svg";

/**
 * Reusable notification bell button with unread count badge
 */
export default function NotificationBell({ unreadCount = 0, onClick, locked = false }) {
  const displayCount = unreadCount > 99 ? "99+" : unreadCount;

  return (
    <button
      type="button"
      onClick={locked ? undefined : onClick}
      disabled={locked}
      title={locked ? "Complete your profile setup to unlock notifications" : undefined}
      aria-label={
        locked
          ? "Notifications locked until profile setup is complete"
          : `View notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`
      }
      className={`relative transition-all duration-200 flex items-center justify-center rounded-full p-2 ${
        locked
          ? "opacity-65 cursor-not-allowed"
          : "cursor-pointer hover:bg-white/10 active:scale-[0.98]"
      }`}
    >
      <img
        src={bellIcon}
        alt="Notifications"
        className="w-5 h-6 brightness-0 invert object-contain" loading="lazy" decoding="async" />
      {locked ? (
        <span
          aria-hidden="true"
          className="absolute top-0.5 right-0.5 flex w-4 h-4 items-center justify-center rounded-full bg-slate-800/90 text-white shadow-sm ring-1 ring-white/40"
        >
          <Lock size={10} />
        </span>
      ) : (
        unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex min-w-[18px] h-[18px] px-1 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white shadow-sm leading-none">
            {displayCount}
          </span>
        )
      )}
    </button>
  );
}
