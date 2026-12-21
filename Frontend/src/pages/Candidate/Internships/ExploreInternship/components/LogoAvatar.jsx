import HireshalaLogo from "../../../../../assets/images/logo/correct_hireshala_logo.svg";
import swiggyLogo from "../../../../../assets/images/logo/swiggy_correct_logo.svg";
import paytmLogo from "../../../../../assets/images/logo/paytm.svg";
import tcsLogo from "../../../../../assets/images/logo/tcs_correct_logo.svg";
import zomatoLogo from "../../../../../assets/images/logo/zoomato.svg";
import microsoftLogo from "../../../../../assets/icons/Company/microsoft.svg";
import googleLogo from "../../../../../assets/images/logo/google-icon-logo-svgrepo-com 1.svg";
import amazonLogo from "../../../../../assets/images/logo/amazon.svg";
import flipkartLogo from "../../../../../assets/images/logo/flipkart.svg";
import infosysLogo from "../../../../../assets/images/logo/infosys.svg";
import phonepeLogo from "../../../../../assets/images/logo/phonepe.svg";
import accentureLogo from "../../../../../assets/images/logo/accenture.svg";
import deloitteLogo from "../../../../../assets/images/logo/delloite.svg";
import credLogo from "../../../../../assets/images/logo/cred.svg";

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

export default function LogoAvatar({
  item,
  size = 52,
  className = "",
  style = {},
}) {
  const companyName = item?.company?.trim().toLowerCase();
  const extractUrl = (val) => {
    if (!val) return null;
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "object") return val.url || val.secure_url || val.src || null;
    return null;
  };

  let logoSrc =
    extractUrl(item?.logo) ||
    extractUrl(item?.companyLogo) ||
    extractUrl(item?.companyId?.logo) ||
    extractUrl(item?.companyId?.companyLogo) ||
    extractUrl(item?.rawJob?.logo) ||
    extractUrl(item?.rawJob?.companyLogo) ||
    extractUrl(item?.rawJob?.companyId?.logo) ||
    extractUrl(item?.rawJob?.companyId?.companyLogo);

  if (!logoSrc && companyName) {
    for (const [key, val] of Object.entries(logoMap)) {
      if (companyName.includes(key)) {
        logoSrc = val;
        break;
      }
    }
  }

  const finalSrc = logoSrc || HireshalaLogo;

  return (
    <div
      className={`flex items-center justify-center overflow-hidden shrink-0 rounded-2xl bg-white border border-slate-200/80 p-1.5 shadow-sm ${className}`}
      style={{ width: size, height: size, ...style }}
    >
      <img loading="lazy" decoding="async"
        src={finalSrc}
        alt={`${item?.company || "Company"} logo`}
        className="w-full h-full object-contain rounded-xl"
        onError={(e) => {
          e.currentTarget.onerror = null;
          e.currentTarget.src = HireshalaLogo;
        }}
      />
    </div>
  );
}
