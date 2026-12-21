import HireshalaLogo from "../../../../assets/images/logo/correct_hireshala_logo.svg";
import swiggyLogo from "../../../../assets/images/logo/swiggy_correct_logo.svg";
import paytmLogo from "../../../../assets/images/logo/paytm.svg";
import tcsLogo from "../../../../assets/images/logo/tcs_correct_logo.svg";
import zomatoLogo from "../../../../assets/images/logo/zoomato.svg";
import microsoftLogo from "../../../../assets/icons/Company/microsoft.svg";
import googleLogo from "../../../../assets/images/logo/google-icon-logo-svgrepo-com 1.svg";
import amazonLogo from "../../../../assets/images/logo/amazon.svg";
import flipkartLogo from "../../../../assets/images/logo/flipkart.svg";
import infosysLogo from "../../../../assets/images/logo/infosys.svg";
import phonepeLogo from "../../../../assets/images/logo/phonepe.svg";
import accentureLogo from "../../../../assets/images/logo/accenture.svg";
import deloitteLogo from "../../../../assets/images/logo/delloite.svg";
import credLogo from "../../../../assets/images/logo/cred.svg";
import { formatLocation } from "../../../../utils/helper/opportunityFormatter";

const logoMap = {
  "Hireshala partner": HireshalaLogo,
  Hireshala: HireshalaLogo,
  microsoft: microsoftLogo,
  google: googleLogo,
  amazon: amazonLogo,
  flipkart: flipkartLogo,
  infosys: infosysLogo,
  phonepe: phonepeLogo,
  accenture: accentureLogo,
  deloitte: deloitteLogo,
  delloite: deloitteLogo,
  cred: credLogo,
  swiggy: swiggyLogo,
  paytm: paytmLogo,
  "tata consultancy services": tcsLogo,
  tcs: tcsLogo,
  zomato: zomatoLogo,
};

const extractUrl = (val) => {
  if (!val) return null;
  if (typeof val === "string" && val.trim()) return val.trim();
  if (typeof val === "object") return val.url || val.secure_url || val.src || null;
  return null;
};

const resolveCompanyLogo = (data) => {
  const logoProp =
    extractUrl(data?.logo) ||
    extractUrl(data?.companyLogo) ||
    extractUrl(data?.companyId?.logo) ||
    extractUrl(data?.companyId?.companyLogo) ||
    extractUrl(data?.companyId?.logoUrl) ||
    extractUrl(data?.rawJob?.companyLogo) ||
    extractUrl(data?.rawJob?.logo) ||
    extractUrl(data?.rawJob?.companyId?.logo) ||
    extractUrl(data?.rawJob?.companyId?.companyLogo);
  const companyName = data?.company;
  if (logoProp) return logoProp;
  if (!companyName) return HireshalaLogo;
  const name = companyName.trim().toLowerCase();
  for (const [key, val] of Object.entries(logoMap)) {
    if (name.includes(key)) return val;
  }
  return HireshalaLogo;
};

const resolveWorkModeText = (data) => {
  const raw =
    data?.mode ||
    data?.workMode ||
    data?.rawJob?.workMode ||
    data?.rawJob?.mode ||
    "";
  if (!raw) return "On-Site";
  const upper = String(raw).toUpperCase();
  if (upper === "REMOTE") return "Remote";
  if (upper === "HYBRID") return "Hybrid";
  if (
    upper === "ONSITE" ||
    upper === "WORK_FROM_OFFICE" ||
    upper.includes("OFFICE") ||
    upper.includes("SITE") ||
    upper.includes("IN-OFFICE") ||
    upper.includes("IN_OFFICE")
  ) {
    return "On-Site";
  }
  return String(raw);
};

const resolvePostedByTypeInfo = (data) => {
  const postedByType =
    data?.postedByType ||
    data?.rawJob?.postedByType ||
    data?.rawJob?.postedType ||
    data?.badge ||
    data?.managedBy ||
    "";

  const isManaged =
    postedByType === "MANAGED_BY_Hireshala" ||
    String(postedByType).toLowerCase().includes("managed");

  if (isManaged) {
    return {
      isManaged: true,
      label: "MANAGED BY Hireshala",
      colorClass: "text-[#434654]",
    };
  }

  return {
    isManaged: false,
    label: "POSTED DIRECTLY BY COMPANY",
    colorClass: "text-[#7C3AED]",
  };
};

const JobInfoCard = ({ data = {}, metrics = [] }) => {
  const { company, title } = data;
  const companyLogoSrc = resolveCompanyLogo(data);
  const modeText = resolveWorkModeText(data);
  const postedInfo = resolvePostedByTypeInfo(data);

  return (
    <div className="w-full">
      {/* Top Header: Logo + Title/Company/ManagedBy on left, badge on right */}
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <div className="flex items-start gap-3 sm:gap-4 min-w-0 flex-1">
          {/* Company Logo */}
          <div className="w-[54px] h-[54px] sm:w-[68px] sm:h-[68px] rounded-xl sm:rounded-2xl shrink-0 overflow-hidden flex items-center justify-center bg-white  border border-gray-100 shadow-2xs">
            <img loading="lazy" decoding="async"
              src={companyLogoSrc}
              alt={company || "Company"}
              className="h-full w-full object-contain"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = HireshalaLogo;
              }}
            />
          </div>

          {/* Title & Details */}
          <div className="min-w-0 pt-0.5 flex-1">
            <h1
              style={{
                fontFamily: "'Inter', sans-serif",
                letterSpacing: "-0.64px",
                verticalAlign: "middle",
              }}
              className="text-[19px] sm:text-[26px] font-bold text-[#041B3C] leading-[24px] sm:leading-[38px] wrap-anywhere"
            >
              {title?.includes("Software Engineering") ? (
                <>
                  <span className="block sm:inline whitespace-nowrap">Software Engineering</span>{" "}
                  <span className="block sm:inline">
                    {title.replace("Software Engineering", "").trim()}
                  </span>
                </>
              ) : (
                title
              )}
            </h1>

            <div className="flex items-center gap-2 mt-1 flex-wrap min-w-0">
              <p
                style={{
                  fontFamily: "'Inter', sans-serif",
                  lineHeight: "24px",
                  letterSpacing: "0px",
                  verticalAlign: "middle",
                }}
                className="text-[15px] sm:text-[18px] font-bold text-[#64748B] max-w-full wrap-anywhere"
              >
                {company}
              </p>
             
            </div>

            <div className="flex items-center gap-1.5 mt-0.5">
              {postedInfo.isManaged ? (
                <svg
                  viewBox="0 0 48 48"
                  fill="none"
                  className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 -ml-1 sm:-ml-1.5"
                >
                  <path
                    d="M20.6 34.5L18.7 31.3L15.1 30.5L15.45 26.8L13 24L15.45 21.2L15.1 17.5L18.7 16.7L20.6 13.5L24 14.95L27.4 13.5L29.3 16.7L32.9 17.5L32.55 21.2L35 24L32.55 26.8L32.9 30.5L29.3 31.3L27.4 34.5L24 33.05Z"
                    fill="#F59E0B"
                  />
                  <path
                    d="M19.5 24L22.5 27L28.5 21"
                    stroke="white"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#7C3AED"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3 h-3 sm:w-3 sm:h-3 shrink-0 "
                >
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                  <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
                  <line x1="9" y1="12" x2="15" y2="12" />
                  <line x1="9" y1="16" x2="15" y2="16" />
                </svg>
              )}
              <span
                style={{
                  fontFamily: "'Hanken Grotesk', sans-serif",
                  lineHeight: "15px",
                  letterSpacing: "0.5px",
                  verticalAlign: "middle",
                }}
                className={`text-[10px] font-bold uppercase ${postedInfo.colorClass} `}
              >
                {postedInfo.label}
              </span>
            </div>
          </div>
        </div>

        {/* Right Badge */}
        <span className="inline-block bg-white text-[#2563EB] text-[10px] sm:text-[11px] font-bold px-3 py-1 sm:py-1.5 rounded-lg uppercase tracking-wider border border-[#DBEAFE] shrink-0 self-start shadow-2xs translate-x-3.5 sm:translate-x-0">
          {modeText}
        </span>
      </div>

      {/* 4-Grid Metadata Box */}
      <div className="mt-3.5 sm:mt-4 bg-[#FFFFFF80] rounded-[12px] pt-4 pb-4 pr-4 pl-[10px] grid grid-cols-2 lg:grid-cols-4 gap-[16px] border border-[#E2E8F0] shadow-xs lg:min-h-[74px] lg:items-center">
        {metrics.map(({ icon: Icon, label, value }) => {
          const displayValue = label === "LOCATION" ? formatLocation(value) : value;
          return (
            <div key={label} className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 px-0.5 sm:px-3 lg:px-5">
              <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-[#2563EB] shrink-0" />
              <div className="min-w-0 flex flex-col gap-0.5">
                <p
                  style={{
                    fontFamily: "'Hanken Grotesk', sans-serif",
                    fontWeight: 700,
                    verticalAlign: "middle",
                  }}
                  className="text-[#434654] uppercase text-[9px] leading-[13.5px] tracking-[0.5px] sm:text-[11px] sm:leading-[16.5px] sm:tracking-[0.55px]"
                >
                  {label}
                </p>
                <p
                  style={{
                    fontFamily: "'Hanken Grotesk', sans-serif",
                    fontWeight: 700,
                    letterSpacing: "0px",
                    verticalAlign: "middle",
                  }}
                  className="text-[#041B3C] text-[11px] leading-[16.5px] sm:text-[14px] sm:leading-[18px] wrap-anywhere whitespace-pre-line"
                >
                  {displayValue || "—"}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default JobInfoCard;
