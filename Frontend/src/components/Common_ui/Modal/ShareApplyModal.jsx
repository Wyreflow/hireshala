
import { useState } from "react";
import { useSafeTimeout } from "../../../hooks/useSafeTimeout";
import toast from "react-hot-toast";
import CompanyLogo from "../../../features/internships/components/CompanyLogo";
import Modal from "./Modal";
import { Check, Copy } from "lucide-react";

export default function ShareApplyModal({
  title,
  company,
  logo,
  badge,
  shareUrl,
  item,
  opportunity,
  isOpen,
  onClose,
}) {
  const scheduleTimeout = useSafeTimeout();
  const [copied, setCopied] = useState(false);

  const targetItem = item || opportunity || {};

  const resolvedTitle =
    title ||
    targetItem?.title ||
    targetItem?.roleTitle ||
    targetItem?.jobTitle ||
    targetItem?.internshipTitle ||
    targetItem?.positionTitle ||
    targetItem?.role ||
    "Opportunity";

  const resolvedCompany =
    company ||
    targetItem?.company ||
    targetItem?.companyId?.companyName ||
    targetItem?.companyId?.organizationName ||
    targetItem?.companyName ||
    targetItem?.companyDetails?.companyName ||
    targetItem?.recruiterId?.companyName ||
    "HireShala Partner";

  const extractUrl = (val) => {
    if (!val) return null;
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "object") return val.url || val.secure_url || val.src || null;
    return null;
  };

  const resolvedLogo =
    logo ||
    extractUrl(targetItem?.logo) ||
    extractUrl(targetItem?.companyLogo) ||
    extractUrl(targetItem?.companyId?.logo) ||
    extractUrl(targetItem?.companyId?.companyLogo) ||
    extractUrl(targetItem?.companyDetails?.logo) ||
    extractUrl(targetItem?.recruiterId?.companyLogo) ||
    null;

  const isManaged =
    Boolean(badge && badge.toLowerCase().includes("managed")) ||
    Boolean(targetItem?.isManaged) ||
    String(targetItem?.postedByType || "").toLowerCase().includes("managed") ||
    String(targetItem?.badge || "").toLowerCase().includes("managed") ||
    (typeof window !== "undefined" && window.location.pathname.includes("premium-opportunities"));

  const displayBadgeText = isManaged ? "MANAGED BY HIRESHALA" : "POSTED DIRECTLY BY COMPANY";

  // Dynamic canonical URL generation
  const currentId = String(targetItem?._id || targetItem?.id || targetItem?.slug || "");
  const isJob =
    targetItem?.opportunityType === "JOB" ||
    targetItem?.type === "Job" ||
    Boolean(targetItem?.package || targetItem?.salary);
  const targetRouteType = isJob ? "job" : "internship";
  const baseSection = isManaged ? "/premium-opportunities" : isJob ? "/jobs" : "/internships";
  const targetPath = isManaged ? `${baseSection}/${targetRouteType}` : baseSection;

  const resolvedUrl =
    shareUrl ||
    (currentId && typeof window !== "undefined"
      ? `${window.location.origin}${targetPath}/${currentId}`
      : typeof window !== "undefined"
        ? window.location.href
        : "");

  const encodedUrl = encodeURIComponent(resolvedUrl);
  const whatsAppMessage = `Check out this opportunity on HireShala!\n\n*${resolvedTitle}* at *${resolvedCompany}*\n\nApply here: ${resolvedUrl}`;
  const xShareText = `Check out this opportunity: ${resolvedTitle} at ${resolvedCompany} on HireShala!`;

  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
  const whatsAppShareUrl = `https://wa.me/?text=${encodeURIComponent(whatsAppMessage)}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(xShareText)}&url=${encodedUrl}`;

  const openShareWindow = (url) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopyLink = () => {
    if (!resolvedUrl) return;
    navigator.clipboard
      .writeText(resolvedUrl)
      .then(() => {
        setCopied(true);
        scheduleTimeout(() => setCopied(false), 2500);
        toast.success("Opportunity link copied to clipboard", {
          duration: 3000,
          style: {
            background: "#0046BD",
            color: "#fff",
            borderRadius: "12px",
            fontWeight: "bold",
            fontSize: "14px",
          },
          iconTheme: {
            primary: "#fff",
            secondary: "#0046BD",
          },
        });
      })
      .catch((err) => {
        console.error("Failed to copy URL: ", err);
      });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-[460px]"
      className="border border-[#BBD9FF]/40"
      ariaLabelledby="modal-title"
    >
      {/* Content Container */}
      <div className="flex gap-4 sm:gap-5 p-6 sm:p-8 pb-4 items-start">
        {resolvedLogo ? (
          <img
            src={resolvedLogo}
            alt={resolvedCompany}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shrink-0 object-contain border border-slate-100 shadow-2xs" loading="lazy" decoding="async" />
        ) : (
          <CompanyLogo
            company={resolvedCompany}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl shrink-0 object-contain shadow-2xs"
          />
        )}
        <div className="flex flex-col gap-1 text-left min-w-0">
          {/* Badge */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {isManaged ? (
              <>
                <svg viewBox="0 0 20 20" fill="none" className="w-3.5 h-3.5 shrink-0">
                  <path
                    d="M10 2.5C5.83 3.61 3.33 7.5 3.33 10.83C3.33 14.17 5.83 18.06 10 19.17C14.17 18.06 16.67 14.17 16.67 10.83C16.67 7.5 14.17 3.61 10 2.5Z"
                    fill="#F4B400"
                  />
                  <path
                    d="M7.5 10L9.17 11.67L12.5 8.33"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span
                  style={{
                    fontFamily: "'Hanken Grotesk', sans-serif",
                    lineHeight: "15px",
                    letterSpacing: "0.5px",
                  }}
                  className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full uppercase"
                >
                  {displayBadgeText}
                </span>
              </>
            ) : (
              <>
                <svg viewBox="0 0 24 24" fill="none" className="w-3.5 h-3.5 shrink-0">
                  <rect x="4" y="5" width="16" height="15" rx="2" stroke="#7C59E3" strokeWidth="2" />
                  <path d="M16 3H8V6H16V3Z" fill="#7C59E3" />
                  <path d="M8 10H16" stroke="#7C59E3" strokeWidth="2" strokeLinecap="round" />
                  <path d="M8 14H14" stroke="#7C59E3" strokeWidth="2" strokeLinecap="round" />
                </svg>
                <span className="text-[10px] font-bold text-[#7C59E3] bg-purple-50 border border-purple-200/80 px-2 py-0.5 rounded-full uppercase tracking-wide">
                  {displayBadgeText}
                </span>
              </>
            )}
          </div>

          {/* Title */}
          <h3
            id="modal-title"
            className="text-[17px] sm:text-[19px] font-extrabold text-[#0D1B3E] leading-snug break-words mt-0.5"
          >
            {resolvedTitle}
          </h3>

          {/* Company */}
          <p className="text-xs sm:text-sm font-semibold text-[#8B9AA8] capitalize truncate">
            {resolvedCompany}
          </p>
        </div>
      </div>

      {/* Divider */}
      <div className="px-6 sm:px-8 my-3">
        <div className="border-t border-dashed border-[#C1DEFF]/65"></div>
      </div>

      {/* Share Action Block */}
      <div className="px-6 sm:px-8 pb-7 flex flex-col gap-3.5 items-start w-full">
        <span className="text-xs sm:text-sm font-bold text-[#334155]">Share with</span>

        <div className="flex justify-center items-center gap-4 sm:gap-5 w-full mt-0.5">
          {/* WhatsApp */}
          <button
            type="button"
            onClick={() => openShareWindow(whatsAppShareUrl)}
            className="focus:outline-none focus:ring-2 focus:ring-[#25D366] focus:ring-offset-2 rounded-xl transition-all duration-150 active:scale-95 flex-shrink-0 hover:brightness-95 cursor-pointer shadow-xs"
            aria-label="Share on WhatsApp"
            title="Share via WhatsApp"
          >
            <svg className="w-11 h-11" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="24" height="24" rx="6" fill="#25D366" />
              <path
                d="M12.012 5c-3.86 0-7 3.14-7 7 0 1.23.32 2.39.88 3.4l-.94 3.43 3.51-.92c.97.53 2.08.83 3.25.83 3.86 0 7-3.14 7-7s-3.14-7-7-7zm4.27 9.9c-.19.54-.93.98-1.27 1.04-.33.06-.66.19-2.14-.39-1.78-.7-2.9-2.52-2.99-2.64-.09-.12-.72-.96-.72-1.82 0-.87.45-1.3 1.04-1.52.16-.06.35-.08.47-.08h.33c.11 0 .25-.04.39.3.14.34.48 1.16.52 1.25.04.09.07.18.01.3-.06.11-.09.18-.18.28-.09.11-.19.23-.27.32-.09.1-.18.21-.08.39.11.18.47.77 1 1.25.69.61 1.26.8 1.44.89.18.09.28.08.39-.04.11-.12.45-.53.58-.71.12-.18.25-.15.41-.09.17.06 1.08.51 1.26.6.18.09.31.14.35.22.05.08.05.44-.14.98z"
                fill="white"
              />
            </svg>
          </button>

          {/* LinkedIn */}
          <button
            type="button"
            onClick={() => openShareWindow(linkedInShareUrl)}
            className="focus:outline-none focus:ring-2 focus:ring-[#0A66C2] focus:ring-offset-2 rounded-xl transition-all duration-150 active:scale-95 flex-shrink-0 hover:brightness-95 cursor-pointer shadow-xs"
            aria-label="Share on LinkedIn"
            title="Share on LinkedIn"
          >
            <svg className="w-11 h-11" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="24" height="24" rx="6" fill="#0A66C2" />
              <path
                d="M7.75 9h-2.5v8h2.5V9zM6.5 8.1c.8 0 1.5-.7 1.5-1.5s-.7-1.5-1.5-1.5-1.5.7-1.5 1.5.7 1.5 1.5 1.5zM17.75 13.5v3.5h-2.5v-3.5c0-1.2-.5-1.8-1.4-1.8-1 0-1.6.7-1.6 1.8v3.5h-2.5V9h2.5v1.1c.4-.7 1.2-1.3 2.3-1.3 2 0 3.2 1.3 3.2 3.7z"
                fill="white"
              />
            </svg>
          </button>

          {/* X (Twitter) */}
          <button
            type="button"
            onClick={() => openShareWindow(xShareUrl)}
            className="focus:outline-none focus:ring-2 focus:ring-black focus:ring-offset-2 rounded-xl transition-all duration-150 active:scale-95 flex-shrink-0 hover:brightness-95 cursor-pointer shadow-xs"
            aria-label="Share on X"
            title="Share on X (Twitter)"
          >
            <svg className="w-11 h-11" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="24" height="24" rx="6" fill="black" />
              <path
                d="M18.244 5.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 24.75H1.68l7.73-8.835L1.254 5.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 7.126H5.117z"
                fill="white"
              />
            </svg>
          </button>

          {/* Copy Link Icon Button */}
          <button
            type="button"
            onClick={handleCopyLink}
            className={`focus:outline-none focus:ring-2 focus:ring-[#0046BD] focus:ring-offset-2 rounded-xl transition-all duration-150 active:scale-95 flex-shrink-0 hover:brightness-95 cursor-pointer shadow-xs flex items-center justify-center w-11 h-11 ${
              copied ? "bg-emerald-600 text-white" : "bg-[#64748B] text-white"
            }`}
            aria-label="Copy opportunity link"
            title="Copy link"
          >
            {copied ? (
              <Check className="w-5 h-5 stroke-[2.5]" />
            ) : (
              <svg className="w-11 h-11" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="24" height="24" rx="6" fill="#64748B" />
                <path
                  d="M16 7h-8c-1.1 0-2 .9-2 2v10h2V9h8V7zm3 4h-8c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2v-8c0-1.1-.9-2-2-2zm0 10h-8v-8h8v8z"
                  fill="white"
                />
              </svg>
            )}
          </button>
        </div>

        {/* Dynamic URL Copy Bar */}
        <div className="w-full mt-2 flex items-center gap-2 p-1.5 pl-3 bg-slate-50 border border-slate-200/90 rounded-xl">
          <input
            type="text"
            readOnly
            value={resolvedUrl}
            onFocus={(e) => e.target.select()}
            className="flex-1 bg-transparent text-xs text-slate-600 outline-none truncate font-mono select-all"
            aria-label="Opportunity URL"
          />
          <button
            type="button"
            onClick={handleCopyLink}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all shrink-0 cursor-pointer shadow-xs flex items-center gap-1.5 ${
              copied
                ? "bg-emerald-600 text-white"
                : "bg-[#0046BD] hover:bg-[#003896] text-white"
            }`}
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}