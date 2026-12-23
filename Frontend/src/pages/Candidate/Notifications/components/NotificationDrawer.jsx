import  { useState, useMemo, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useLocation } from "react-router-dom";
import { getRecruiterBasePath } from "../../../../utils/helper/recruiterBasePath";
import { ChevronDown, Menu, CheckCheck, Loader2 } from "lucide-react";

import profileImg from "../../../../assets/images/male avatar.svg";
import bellIcon from "../../../../assets/icons/bell.svg";
import HireshalaLogo from "../../../../assets/webp/hireshala_logo.webp";
import NotificationCard from "./NotificationCard.jsx";
import UserAvatar from "../../../../components/Common_ui/Avatar/UserAvatar";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";
import {
  getCandidateProfile,
  getCandidateNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../../../../services/candidate/candidateServices";

import notificationsMock from "../notificationData.js";

const MAX_STUDENT_NOTIFICATIONS = 5;

function formatNotificationTime(dateStr) {
  if (!dateStr) return "Just now";
  const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
  if (Number.isNaN(diff)) return dateStr;
  if (diff < 60) return "Just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
  return new Date(dateStr).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

const findMappedType = (typeStr) => {
  const rules = [
    [/APPROVED/, "approved"], [/RECHECK/, "recheck"], [/REJECT/, "rejected"],
    [/DELETE/, "deleted"], [/OFFER/, "offer"], [/JOB/, "job"],
    [/APPLICATION|OPPORTUNITY/, "opportunity"], [/DOCUMENT|TASK|INFO/, "document"],
    [/PROFILE/, "profile"], [/PASSWORD|SECURITY/, "security"],
  ];
  const hit = rules.find(([pattern]) => pattern.test(typeStr));
  return hit ? hit[1] : "opportunity";
};

function mapNotificationType(rawType) {
  return rawType ? findMappedType(String(rawType).toUpperCase()) : "opportunity";
}

function extractRawNotificationData(res) {
  return (
    res?.data?.data?.notifications ||
    res?.data?.data ||
    res?.data?.notifications ||
    res?.data
  );
}

function formatRawNotifications(rawData) {
  return rawData.map((item, index) => ({
    id: item._id || item.id || `notif_${index}`,
    isReal: Boolean(item._id),
    rawType: item.type || "",
    title: item.title || item.heading || "Notification",
    description: item.message || item.description || item.body || "",
    comment:
      item.metadata?.recheckReason ||
      item.metadata?.rejectionReason ||
      item.metadata?.deletionReason ||
      item.metadata?.reason ||
      item.metadata?.comment ||
      item.recheckReason ||
      item.rejectionReason ||
      item.deletionReason ||
      item.reason ||
      item.comment ||
      "",
    time: formatNotificationTime(item.createdAt || item.time),
    type: mapNotificationType(item.type),
    unread:
      item.isRead === false || item.read === false || item.unread === true,
    actionUrl: item.metadata?.actionUrl || item.actionUrl || item.link || null,
    metadata: item.metadata || {},
  }));
}

function resolveNotificationNavigation(item, currentPathname = "") {
  const basePath = getRecruiterBasePath(currentPathname);
  const meta = item.metadata || {};
  const targetId =
    meta.opportunityId ||
    meta.jobId ||
    meta.internshipId ||
    meta.entityId ||
    meta.targetId ||
    null;
  const kindRaw = String(
    meta.opportunityType ||
      meta.entityType ||
      meta.postType ||
      meta.type ||
      (meta.internshipId ? "INTERNSHIP" : meta.jobId ? "JOB" : "")
  ).toUpperCase();
  const isInternship = kindRaw.includes("INTERNSHIP") || Boolean(meta.internshipId);
  const state = targetId
    ? { [isInternship ? "internshipId" : "jobId"]: targetId }
    : undefined;

  if (item.actionUrl) {
    let url = String(item.actionUrl);
    if (url.startsWith("/recruiter/") && basePath !== "/recruiter") {
      url = `${basePath}${url.slice("/recruiter".length)}`;
    }
    const directMatch = url.match(/^(\/[^/]+\/(jobs|internships))\/([a-fA-F0-9]{24})$/);
    if (directMatch) {
      return {
        url: `${directMatch[1]}/details?id=${directMatch[3]}`,
        state: {
          [directMatch[2] === "internships" ? "internshipId" : "jobId"]:
            directMatch[3],
        },
      };
    }
    return { url, state };
  }

  const isRecruiterPortal =
    currentPathname.startsWith("/recruiter") ||
    currentPathname.startsWith("/premium-hr-recruiter");
  const isModerationAlert =
    item.type === "approved" ||
    item.type === "recheck" ||
    item.type === "rejected" ||
    item.type === "deleted";

  if (targetId && (isRecruiterPortal || isModerationAlert)) {
    return {
      url: `${basePath}/${isInternship ? "internships" : "jobs"}/details?id=${encodeURIComponent(String(targetId))}`,
      state,
    };
  }

  if (isModerationAlert) {
    return {
      url: `${basePath}/${isInternship ? "internships" : "jobs"}`,
      state: undefined,
    };
  }

  return null;
}

function applyFallbackNotifications(
  customNotifications,
  tab,
  setNotifications,
  setTotalCount
) {
  const dataToUse = customNotifications || notificationsMock;
  const formattedMock = dataToUse.slice(0, MAX_STUDENT_NOTIFICATIONS).map((item) => ({
    ...item,
    unread: item.unread ?? true,
  }));
  setNotifications(formattedMock);
  if (tab === "all") setTotalCount(formattedMock.length);
}

// Used when the drawer is API-driven and the backend fails: honest empty state
function applyEmptyNotifications(setNotifications, setTotalCount) {
  setNotifications([]);
  setTotalCount(0);
}

export default function NotificationDrawer({
  isOpen,
  onClose,
  isApiDriven = true,
  customNotifications = null,
  fetchNotificationsFn = getCandidateNotifications,
  fetchUnreadCountFn = getUnreadNotificationCount,
  markAsReadFn = markNotificationAsRead,
  markAllAsReadFn = markAllNotificationsAsRead,
  fetchProfileFn = getCandidateProfile,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("all");
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false);

  // Keep drawer mounted during closing animation
  const [shouldRender, setShouldRender] = useState(isOpen);

  // Controls drawer position
  const [isVisible, setIsVisible] = useState(isOpen);

  const { profile, isLoading: isProfileLoading } = useCandidateProfile({
    fetchProfile: fetchProfileFn,
    enabled: isApiDriven && isOpen,
  });
  const displayName = isProfileLoading
    ? "Loading..."
    : profile.firstName || "Unavailable";

  const fetchUnreadCount = useCallback(async () => {
    if (typeof fetchUnreadCountFn !== "function") return;
    try {
      const res = await fetchUnreadCountFn();
      if (res?.success) {
        const count =
          res.data?.data?.unreadCount ??
          res.data?.unreadCount ??
          res.data?.data?.count ??
          res.data?.count ??
          0;
        setUnreadCount(Number(count));
      }
    } catch (err) {
      console.error("Failed to fetch unread notification count:", err);
    }
  }, [fetchUnreadCountFn]);

  const fetchNotifications = useCallback(
    async (tab = activeTab) => {
      if (typeof fetchNotificationsFn !== "function") return;
      setLoading(true);
      setLoadError(null);
      try {
        const params =
          tab === "unread"
            ? { isRead: "false", filter: "unread" }
            : { filter: "all" };

        const res = await fetchNotificationsFn(params);
        const rawData = extractRawNotificationData(res);

        if (res?.success && Array.isArray(rawData)) {
          const formatted = formatRawNotifications(rawData).slice(
            0,
            MAX_STUDENT_NOTIFICATIONS,
          );
          setNotifications(formatted);

          const paginationTotal = res.data?.data?.pagination?.total;
          if (tab === "all") {
            setTotalCount(
              typeof paginationTotal === "number"
                ? paginationTotal
                : formatted.length
            );
          }
        } else if (isApiDriven) {
          // API-driven drawer (e.g. recruiter portal): never mask failures with mock data
          applyEmptyNotifications(setNotifications, setTotalCount);
          setLoadError(
            res?.message || "Could not load notifications from the server."
          );
        } else {
          applyFallbackNotifications(
            customNotifications,
            tab,
            setNotifications,
            setTotalCount
          );
        }
      } catch (err) {
        console.warn("Failed to load notifications:", err);
        if (isApiDriven) {
          applyEmptyNotifications(setNotifications, setTotalCount);
          setLoadError("Could not load notifications from the server.");
        } else {
          applyFallbackNotifications(
            customNotifications,
            tab,
            setNotifications,
            setTotalCount
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [activeTab, customNotifications, fetchNotificationsFn, isApiDriven]
  );

  useEffect(() => {
    if (!isOpen) return;

<<<<<<< Updated upstream
    if (!isApiDriven) {
      const dataToUse = customNotifications || notificationsMock;
      const formattedMock = dataToUse.slice(0, MAX_STUDENT_NOTIFICATIONS).map((item) => ({
        ...item,
        unread: item.unread ?? true,
      }));
      setNotifications(formattedMock);
      setUnreadCount(formattedMock.filter((n) => n.unread).length);
      setTotalCount(formattedMock.length);
      setLoading(false);
      return;
    }
=======
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      if (!isApiDriven) {
        const dataToUse = customNotifications || notificationsMock;
        const formattedMock = dataToUse.map((item) => ({
          ...item,
          unread: item.unread ?? true,
        }));
        setNotifications(formattedMock);
        setUnreadCount(formattedMock.filter((n) => n.unread).length);
        setTotalCount(formattedMock.length);
        setLoading(false);
        return;
      }
>>>>>>> Stashed changes

      void fetchNotifications(activeTab);
      void fetchUnreadCount();
    });

    return () => {
      active = false;
    };
  }, [isOpen, activeTab, isApiDriven, customNotifications, fetchNotifications, fetchUnreadCount]);

  const handleCardClick = async (item) => {
    if (item.unread && item.id) {
      // Optimistically mark as read in local state
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, unread: false } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      if (isApiDriven && typeof markAsReadFn === "function") {
        try {
          const isValid =
            typeof item.id === "string" && /^[0-9a-fA-F]{24}$/.test(item.id);
          if (isValid) {
            await markAsReadFn(item.id);
          }
          window.dispatchEvent(new CustomEvent("notification-updated"));
        } catch (err) {
          console.error("Failed to mark notification as read:", err);
        }
      }
    }

    const target = resolveNotificationNavigation(item, location.pathname);
    if (target?.url) {
      if (onClose) onClose();
      navigate(target.url, target.state ? { state: target.state } : undefined);
    }
  };

  const handleMarkAllAsRead = async () => {
    setIsMarkingAllRead(true);
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    setUnreadCount(0);
    if (isApiDriven && typeof markAllAsReadFn === "function") {
      try {
        await markAllAsReadFn();
        window.dispatchEvent(new CustomEvent("notification-updated"));
      } catch (err) {
        console.error("Failed to mark all as read:", err);
      } finally {
        setIsMarkingAllRead(false);
      }
    } else {
      setIsMarkingAllRead(false);
    }
  };

  const filteredNotifications = useMemo(() => {
    if (activeTab === "unread") {
      return notifications.filter((n) => n.unread);
    }
    return notifications;
  }, [notifications, activeTab]);

  if (isOpen && !shouldRender) {
    setShouldRender(true);
    setIsVisible(false);
  }

  useEffect(() => {
    let timer;

    if (isOpen) {
      const frame = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
      return () => cancelAnimationFrame(frame);
    } else {
      const hideTimer = setTimeout(() => {
        setIsVisible(false);
      }, 0);

      timer = setTimeout(() => {
        setShouldRender(false);
      }, 1200);
      return () => {
        clearTimeout(hideTimer);
        if (timer) {
          clearTimeout(timer);
        }
      };
    }
  }, [isOpen]);

  // Close on Escape key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && onClose) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!shouldRender) {
    return null;
  }

  return createPortal(
    <>
      {/* Backdrop overlay for closing drawer when clicking outside */}
      <button
        type="button"
        aria-label="Close notifications"
        className={`
          fixed inset-0 z-[9998] bg-black/20 transition-opacity duration-300 border-0 cursor-default
          ${isVisible ? "opacity-100" : "opacity-0 pointer-events-none"}
        `}
        onClick={onClose}
      />

      <div
        className={`
          fixed
          top-0
          right-0
          z-[9999]

          w-full
          md:max-w-[393px]
          h-screen

          bg-[#F5F7FB]

          border-l
          border-[#C4C6D3]

          shadow-[-10px_0_30px_rgba(0,0,0,0.12)]

          flex
          flex-col

          font-inter

          transform

          transition-transform
          duration-[1200ms]
          ease-[cubic-bezier(0.22,1,0.36,1)]

          ${isVisible ? "translate-x-0" : "translate-x-full"}
        `}
      >
      {/* =====================================================
          HEADER
      ===================================================== */}
      {/* Mobile Header */}
      <div className="md:hidden bg-[#012C95] h-[64px] px-3 sm:px-4 flex items-center justify-between border-b border-[#01247A] shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-white hover:bg-white/10 rounded-lg transition cursor-pointer shrink-0 flex items-center justify-center"
          aria-label="Toggle Menu"
        >
          <Menu size={24} className="text-white" />
        </button>

        <div className="flex-1 flex items-center justify-center -ml-3 sm:-ml-4">
          <img
            src={HireshalaLogo}
            alt="Hireshala"
            className="w-[145px] sm:w-[165px] h-[36px] object-contain shrink-0" loading="lazy" decoding="async" />
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="relative w-[36px] h-[36px] rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition cursor-pointer active:scale-95"
            aria-label="Notifications"
          >
            <img
              src={bellIcon}
              alt="Notifications"
              className="w-[18px] h-[21px] brightness-0 invert" loading="lazy" decoding="async" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-[7px] h-[7px] bg-[#E02B2B] rounded-full border border-[#012C95]" />
            )}
          </button>

          <UserAvatar
            src={profileImg}
            name={displayName}
            size="36px"
            className="border border-white/30"
          />
        </div>
      </div>

      {/* Desktop Header */}
      <div
        className="
          hidden
          md:flex
          bg-white
          h-[80px]
          px-6

          border-b
          border-[#C4C5D5]

          items-center
          justify-between

          shrink-0
        "
      >
        <div
          className="
            flex
            items-center
            justify-between
            gap-2

            px-3

            min-w-[130px]
            max-w-[200px]
            h-[51px]

            border
            border-[#C3C6D5]

            rounded-[20px]

            bg-[#EEF4FF]
          "
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar
              src={profileImg}
              name={displayName}
              size="32px"
            />

            <span
              className="
                text-[16px]
                font-semibold
                text-[#31373F]
                font-inter
                truncate
              "
            >
              {displayName}
            </span>
          </div>

          <ChevronDown size={18} className="text-[#4B5563] shrink-0" />
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="
            w-[44px]
            h-[44px]

            flex
            items-center
            justify-center

            rounded-[12px]

            bg-[#EEF4FF]

            border
            border-[#C3C6D5]

            hover:bg-[#E4EDFF]

            transition-colors
            duration-200

            cursor-pointer

            active:scale-[0.95]
          "
          aria-label="Close Notifications"
        >
          <img
            src={bellIcon}
            alt="Notifications"
            className="
              w-[21px]
              h-[25px]
            " loading="lazy" decoding="async" />
        </button>
      </div>

      {/* =====================================================
          FILTER TABS & ACTIONS
      ===================================================== */}
      <div
        className="
          px-6
          py-4

          flex
          items-center
          justify-between
          gap-3

          shrink-0
        "
      >
        <div className="flex items-center gap-2">
          {/* All */}
          <button
            type="button"
            onClick={() => setActiveTab("all")}
            className={`
              px-4
              py-1.5

              rounded-full

              text-[13px]

              transition-colors

              cursor-pointer

              ${activeTab === "all"
                ? "bg-[#0A4CB5] text-white font-semibold shadow-sm"
                : "bg-white text-[#434653] font-medium border border-[#E5E7EB] hover:bg-gray-50"
              }
            `}
          >
            All ({totalCount || (activeTab === "all" ? notifications.length : 0)})
          </button>

          {/* Unread */}
          <button
            type="button"
            onClick={() => setActiveTab("unread")}
            className={`
              px-4
              py-1.5

              rounded-full

              text-[13px]

              transition-colors

              cursor-pointer

              ${activeTab === "unread"
                ? "bg-[#0A4CB5] text-white font-semibold shadow-sm"
                : "bg-white text-[#434653] font-medium border border-[#E5E7EB] hover:bg-gray-50"
              }
            `}
          >
            Unread ({unreadCount})
          </button>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={isMarkingAllRead}
            className="text-[12px] font-medium text-[#0A4CB5] hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
            title="Mark all as read"
          >
            {isMarkingAllRead ? (
              <Loader2 size={14} className="animate-spin text-[#0A4CB5]" />
            ) : (
              <CheckCheck size={14} />
            )}
            <span>{isMarkingAllRead ? "Reading..." : "Read all"}</span>
          </button>
        )}
      </div>

      {/* =====================================================
          NOTIFICATIONS LIST
      ===================================================== */}
      <div
        className="
          flex-1
          overflow-y-auto

          px-6
          pb-6

          flex
          flex-col
          gap-3.5

          no-scrollbar
        "
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-[#0A4CB5]" />
            <span className="text-xs">Loading notifications...</span>
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div
            className="
              flex
              flex-col
              items-center
              justify-center

              py-20

              text-gray-500
              text-sm
            "
          >
            {loadError ? (
              <>
                <span className="text-rose-500 font-medium">{loadError}</span>
                <button
                  type="button"
                  onClick={() => fetchNotifications(activeTab)}
                  className="mt-2 text-xs font-semibold text-[#0A4CB5] hover:underline cursor-pointer"
                >
                  Try again
                </button>
              </>
            ) : activeTab === "unread" ? (
              "No unread notifications"
            ) : (
              "No notifications found"
            )}
          </div>
        ) : (
          filteredNotifications.map((item) => (
            <NotificationCard
              key={item.id}
              item={item}
              onClick={handleCardClick}
            />
          ))
        )}
      </div>
    </div>
  </>,
  document.body
);
}
