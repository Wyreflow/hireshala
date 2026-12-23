import React from "react";
import { ChevronDown, Check, Link2, ExternalLink } from "lucide-react";
import { sanitizeAndValidateUrl } from "../../../../../utils/helper/resumeUrlValidator";

// Flat replacements for the nested ternaries Sonar flagged
const fieldBorder = (hasError, isLink) => {
  if (hasError) return "border-[#DC2626]";
  return isLink ? "border-[#E2E8F0]" : "border-[#CCCCCC]";
};

const dropdownBorder = (hasError, isCompact) => {
  if (hasError) return "border-[#DC2626]";
  return isCompact ? "border-[#E2E8F0]" : "border-[#CCCCCC]";
};

export function TextField({ label, placeholder, type = "text", icon = null, className = "", error = "", disabled = false, required = false, ...props }) {
  const id = React.useId();
  const isLink = type === "link";
  const height = isLink ? "h-[42px]" : "h-[46px]";
  const borderClass = fieldBorder(error, isLink);
  const ringClass = error ? "focus:ring-red-500/30" : "focus:ring-[#2563EB]/30";
  return (
    <div className={`flex flex-col gap-1.5 w-full ${className}`}>
      <label htmlFor={id} className="font-inter font-medium text-[14px] leading-5 text-[#0F172A]">{label}{required && <span className="text-[#DC2626]"> *</span>}</label>
      <div className="relative">
        <input id={id} type={isLink ? "text" : type} placeholder={placeholder} disabled={disabled} {...props}
          className={`w-full ${height} px-3 ${isLink ? "pr-10" : ""} py-2.5 rounded-lg border ${borderClass} ${disabled ? "bg-[#F1F5F9] text-[#94A3B8] cursor-not-allowed" : "bg-white text-[#6B7280]"} text-[14px] font-inter focus:outline-none focus:ring-2 ${ringClass}`} />
        {icon && <img src={icon} alt="" className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4" loading="lazy" decoding="async" width="16" height="16" />}
      </div>
      {error && <p className="font-inter font-normal text-[12px] leading-4 text-[#DC2626]">{error}</p>}
    </div>
  );
}

export function SelectField({ label, placeholder, className = "" }) {
  const id = React.useId();
  return (
    <div className={`flex flex-col gap-1.5 w-full ${className}`}>
      <label htmlFor={id} className="font-inter font-medium text-[14px] leading-5 text-[#0F172A]">{label}</label>
      <div className="relative">
        <select id={id} defaultValue="" className="w-full h-[46px] pl-3 pr-10 rounded-lg border border-[#CCCCCC] bg-white text-[14px] font-inter text-[#6B7280] appearance-none focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30">
          <option value="" disabled>{placeholder}</option>
        </select>
        <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] pointer-events-none" />
      </div>
    </div>
  );
}

export function Dropdown({ label, placeholder, options, headerLabel = "Select an option", isCompact = false, className = "", value = "", onChange, error, required = false }) {
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const wrapperRef = React.useRef(null);

  React.useEffect(() => {
    const onClickOutside = (e) => {
      if (!wrapperRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const btnBorder = dropdownBorder(error, isCompact);
  const btnClass = isCompact ? `h-[38px] text-[#475569] bg-[#F8FAFC] ${btnBorder}` : `h-[46px] text-[#6B7280] bg-white ${btnBorder}`;

  return (
    <div className={`flex flex-col  gap-1.5 ${isCompact ? "flex-1 min-w-0 sm:min-w-[130px]" : "w-full"} relative ${className}`} ref={wrapperRef}>
      {label && <label htmlFor={id} className={`font-inter font-${isCompact ? "semibold text-[12px]" : "medium text-[14px]"} leading-${isCompact ? "4" : "5"} text-[#0F172A]`}>{label}{required && <span className="text-[#DC2626]"> *</span>}</label>}
      <button id={id} type="button" onClick={() => setOpen(!open)}
        className={`w-full ${btnClass} pl-3 ${isCompact ? "pr-2.5" : "pr-3"} rounded-lg border flex items-center justify-between gap-2 text-left focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 transition-colors ${open ? "border-[#2563EB]" : ""}`}>
        <span className={`truncate ${!value ? "opacity-60" : ""}`}>{value || placeholder}</span>
        <ChevronDown size={isCompact ? 14 : 16} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className={`absolute z-30 top-full left-0 mt-2 bg-white border border-[#334155] shadow-[0px_10px_30px_rgba(15,23,42,0.12)] overflow-hidden ${isCompact ? "w-[min(163px,80vw)] h-[250px] rounded-[14px]" : "w-[min(330px,90vw)] rounded-2xl"}`}>
         <div className={`w-full h-[47px] flex items-center gap-2 ${isCompact ? "px-3" : "px-4"} border-b border-[#334155]`}>
              <Check strokeWidth={2.5} style={{ width: 15, height: 15 }} className="shrink-0" color="rgba(138,147,168,1)" />
              <span className="font-inter font-normal text-[14px] leading-5 whitespace-nowrap text-[rgba(138,147,168,1)]">{headerLabel}</span>
          </div>
          <div className="flex flex-col w-full py-1 max-h-[234px] overflow-y-auto">
            {options.map((opt) => (
              <button key={opt} type="button" onClick={() => { onChange?.(opt); setOpen(false); }}
                className="w-full h-[40px] flex items-center gap-3 px-4 py-2.5 text-left font-inter font-normal text-[14px] leading-5 text-black hover:bg-[#F8FAFC]">
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <p className="font-inter font-normal text-[12px] leading-4 text-[#DC2626]">{error}</p>}
    </div>
  );
}

export function Checkbox({ children, checked, onChange, error }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={onChange}
        className={`mt-0.5 w-4 h-4 rounded border ${error ? "border-[#DC2626]" : "border-[#C3CADB]"} accent-[#2563EB] shrink-0`} />
      <span className="font-inter font-normal text-[14px] leading-5 text-[#0F172A]">{children}</span>
    </label>
  );
}

export function StepCard({ stepNumber, title, badge, description, headerRight, children, panelSize = "base" }) {
  const panelSizes = { base: "lg:w-[383px]", program: "lg:w-[383px] h-auto lg:h-[311px]", consent: "lg:w-[383px] h-auto lg:h-[176px]" };
  return (
    <div className="w-full rounded-xl border border-[#E2E8F0] bg-white shadow-[0px_1px_2px_0px_rgba(0,0,0,0.05)] flex flex-col lg:flex-row">
      <div className={`w-full ${panelSizes[panelSize]} shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] ${panelSize === "consent" ? "bg-[rgba(248,250,252,0.5)]" : "bg-[#F8FAFC]/50"} p-4 sm:p-6`}>
        <div className="flex items-start gap-4">
          <span className="hidden lg:flex w-8 h-8 mt-1 rounded-full bg-[#2563EB] items-center justify-center shrink-0 text-white text-[14px] font-medium">{stepNumber}</span>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-2 sm:gap-[25px] w-full">
              <h3 className="font-inter font-semibold text-[18px] leading-7 text-[#0F172A] min-w-0">{title}</h3>
              {badge && <span className="h-[28px] px-3 rounded-full bg-[#ECFDF5] flex items-center justify-center font-inter font-bold text-[10px] leading-7 tracking-[0.25px] uppercase text-[#059669] shrink-0 whitespace-nowrap">{badge}</span>}
            </div>
            <p className="mt-1 font-inter font-normal text-[14px] leading-[22.75px] text-[#64748B]">{description}</p>
          </div>
        </div>
      </div>
      <div className="flex-1 p-4 sm:p-6 flex flex-col gap-4 min-w-0">
        {headerRight && <div className="flex justify-end">{headerRight}</div>}
        {children}
      </div>
    </div>
  );
}

export function ResumeUpload({ onFileSelect, initialResumeUrl }) {
  const [url, setUrl] = React.useState("");
  const [error, setError] = React.useState("");
  const onFileSelectRef = React.useRef(onFileSelect);

  React.useEffect(() => {
    onFileSelectRef.current = onFileSelect;
  }, [onFileSelect]);

  React.useEffect(() => {
    const saved = initialResumeUrl || "";
    if (!saved) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const v = sanitizeAndValidateUrl(saved);
      if (v.isValid) {
        setUrl(v.formatted);
        if (onFileSelectRef.current) onFileSelectRef.current(v.formatted);
      }
    });
    return () => {
      active = false;
    };
  }, [initialResumeUrl]);

  const handleUrlChange = (e) => {
    const val = e.target.value;
    setUrl(val);
    if (error) setError("");

    const trimmed = val.trim();
    if (!trimmed) {
      if (onFileSelect) onFileSelect(null);
      return;
    }

    const { isValid, formatted } = sanitizeAndValidateUrl(trimmed);
    if (isValid) {
      setError("");
      if (onFileSelect) onFileSelect(formatted);
    } else {
      if (onFileSelect) onFileSelect(null);
    }
  };

  const handleBlur = () => {
    if (!url.trim()) return;
    const { isValid, message } = sanitizeAndValidateUrl(url);
    if (!isValid) {
      setError(message || "Please enter a valid web URL (e.g. https://drive.google.com/...)");
    } else {
      setError("");
    }
  };

  return (
    <div className="mt-2 w-full rounded-2xl border border-[#CBDDF8] bg-[#F0F4FC] p-4 sm:p-5">
      <div className="flex items-center justify-between mb-2">
        <label className="font-inter font-semibold text-[14px] leading-5 text-[#002B76] flex items-center gap-1.5">
          <Link2 size={16} className="text-[#2554E0]" />
          <span>Resume Link / Drive URL <span className="text-[#DC2626]">*</span></span>
        </label>
        {url && sanitizeAndValidateUrl(url).isValid && (
          <a
            href={sanitizeAndValidateUrl(url).formatted}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-[12px] font-semibold text-[#2554E0] hover:underline"
          >
            <span>View Link</span>
            <ExternalLink size={12} />
          </a>
        )}
      </div>

      <div className="relative w-full">
        <input
          type="url"
          value={url}
          onChange={handleUrlChange}
          onBlur={handleBlur}
          placeholder="https://drive.google.com/file/d/... or https://..."
          className="w-full h-11 px-3.5 py-2 rounded-xl border border-[#CBDDF8] bg-white text-sm text-[#0F172A] placeholder-[#94A3B8] focus:outline-none focus:border-[#2554E0] focus:ring-2 focus:ring-[#2554E0]/20 transition shadow-2xs"
        />
      </div>

      <p className="mt-2 text-[11px] text-[#64748B]">
        Please share a viewable Google Drive, OneDrive, Dropbox, or public portfolio link (ensure link sharing is set to "Anyone with link can view").
      </p>

      {error && (
        <p className="mt-1.5 text-xs font-semibold text-[#DC2626] flex items-center gap-1">
          {error}
        </p>
      )}
    </div>
  );
}
