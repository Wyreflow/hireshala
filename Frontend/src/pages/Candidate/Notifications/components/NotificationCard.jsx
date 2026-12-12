import { useState } from "react";
import NotificationIcon from "./NotificationIcon.jsx";

const NotificationCard = ({ notification, item, onClick }) => {
  const data = notification || item;
  const [isExpanded, setIsExpanded] = useState(false);

  if (!data) return null;

  const isUnread = Boolean(data.unread);

  const handleClick = () => {
    setIsExpanded((prev) => !prev);
    if (onClick) onClick(data);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`
        w-full
        text-left
        rounded-[16px]
        border
        transition-all
        duration-200
        p-4
        flex
        items-start
        justify-between
        gap-3
        cursor-pointer
        select-none
        ${
          isUnread
            ? "bg-white border-[#D6E4FF] shadow-xs hover:shadow-md"
            : "bg-[#F8FAFC] border-[#EEF1F4] opacity-85 hover:opacity-100 hover:bg-white"
        }
      `}
    >
      {/* Icon */}
      <NotificationIcon type={data.type} />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <h3
            className={`
              font-hanken
              text-[15px]
              leading-[20px]
              tracking-[0px]
              whitespace-nowrap
              truncate
              align-middle
              flex
              items-center
              transition-all
              ${
                isUnread
                  ? "font-bold text-[#0F172A]"
                  : "font-normal text-[#64748B]"
              }
            `}
          >
            {data.title}
          </h3>
          {(data.type === "approved" ||
            data.type === "rejected" ||
            data.type === "deleted") && (
            <span
              className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                data.type === "approved"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                  : "bg-rose-50 text-rose-700 border-rose-200/80"
              }`}
            >
              {data.type === "approved"
                ? "Approved"
                : data.type === "deleted"
                  ? "Deleted"
                  : "Rejected"}
            </span>
          )}
        </div>

        <p
          className={`
            text-[13px]
            leading-[18px]
            mt-1
            transition-all
            duration-200
            ${
              isUnread
                ? "font-medium text-[#334155]"
                : "font-normal text-[#94A3B8]"
            }
            ${isExpanded ? "break-words" : "line-clamp-3"}
          `}
        >
          {data.description}
        </p>

        {data.comment && (
          <p className="mt-1.5 rounded-lg bg-rose-50/90 border border-rose-200/70 px-2.5 py-1 text-[12px] leading-[16px] text-rose-800 break-words">
            <span className="font-semibold">
              {data.type === "deleted" ? "Deletion reason:" : "Rejection reason:"}
            </span>{" "}
            {data.comment}
          </p>
        )}
      </div>

      {/* Time + Unread Indicator */}
      <div className="flex flex-col items-end shrink-0 ml-2">
        <span
          className={`
            text-[12px]
            transition-colors
            ${
              isUnread
                ? "font-semibold text-[#0A4CB5]"
                : "font-normal text-[#94A3B8]"
            }
          `}
        >
          {data.time}
        </span>

        {isUnread && (
          <span className="w-2.5 h-2.5 rounded-full bg-[#0A4CB5] mt-2.5 shrink-0 shadow-xs" />
        )}
      </div>
    </button>
  );
};

export default NotificationCard;