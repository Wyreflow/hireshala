import { memo, useMemo, useState } from "react";
import { Building2 } from "lucide-react";
import HireshalaIcon from "../../../assets/images/logo/correct_hireshala_logo.svg";
import  { memo, useMemo } from "react";
import HireshalaIcon from "../../../assets/webp/correct_hireshala_logo.webp";
import microsoftIcon from "../../../assets/icons/Company/microsoft_border.svg";
import swiggyIcon from "../../../assets/images/logo/swiggy_correct_logo.svg";
import tcsIcon from "../../../assets/webp/tcs_correct_logo.webp";
import googleIcon from "../../../assets/images/logo/google-icon-logo-svgrepo-com 1.svg";
import amazonIcon from "../../../assets/images/logo/amazon.svg";
import flipkartIcon from "../../../assets/images/logo/flipkart.svg";
import infosysIcon from "../../../assets/images/logo/infosys.svg";
import phonepeIcon from "../../../assets/images/logo/phonepe.svg";
import accentureIcon from "../../../assets/images/logo/accenture.svg";
import deloitteIcon from "../../../assets/images/logo/delloite.svg";
import credIcon from "../../../assets/images/logo/cred.svg";
import zomatoIcon from "../../../assets/images/logo/zoomato.svg";
import paytmIcon from "../../../assets/images/logo/paytm.svg";

const extractUrl = (val) => {
  if (!val) return null;
  if (typeof val === "string" && val.trim()) return val.trim();
  if (typeof val === "object") return val.url || val.secure_url || val.src || null;
  return null;
};

const CompanyLogo = memo(function CompanyLogo({ company, logo, item, className = "w-14 h-14 sm:w-16 sm:h-16" }) {
  const [failedIcon, setFailedIcon] = useState(null);
  const { selectedIcon, altText } = useMemo(() => {
    const directLogo =
      extractUrl(logo) ||
      extractUrl(item?.logo) ||
      extractUrl(item?.companyLogo) ||
      extractUrl(item?.companyId?.logo) ||
      extractUrl(item?.companyId?.companyLogo) ||
      extractUrl(item?.companyId?.logoUrl) ||
      extractUrl(item?.rawJob?.companyId?.logo) ||
      extractUrl(item?.rawJob?.companyId?.companyLogo) ||
      extractUrl(item?.rawJob?.logo) ||
      extractUrl(item?.rawJob?.companyLogo) ||
      extractUrl(item?.rawApplication?.jobId?.companyId?.logo) ||
      extractUrl(item?.rawApplication?.internshipId?.companyId?.logo) ||
      extractUrl(item?.rawApplication?.companyId?.logo) ||
      extractUrl(item?.rawApplication?.jobId?.companyLogo) ||
      extractUrl(item?.rawApplication?.internshipId?.companyLogo) ||
      extractUrl(item?.rawApplication?.companyLogo);

    if (directLogo) {
      return { selectedIcon: directLogo, altText: company || "Company" };
    }

    const compName = company ? company.toLowerCase().trim() : "";

    if (compName.includes("hireshala")) return { selectedIcon: HireshalaIcon, altText: company };
    if (compName.includes("microsoft")) return { selectedIcon: microsoftIcon, altText: "Microsoft" };
    if (compName.includes("tcs") || compName.includes("tata consultancy")) return { selectedIcon: tcsIcon, altText: "TCS" };
    if (compName.includes("swiggy")) return { selectedIcon: swiggyIcon, altText: "Swiggy" };
    if (compName.includes("google")) return { selectedIcon: googleIcon, altText: "Google" };
    if (compName.includes("amazon")) return { selectedIcon: amazonIcon, altText: "Amazon" };
    if (compName.includes("flipkart")) return { selectedIcon: flipkartIcon, altText: "Flipkart" };
    if (compName.includes("infosys")) return { selectedIcon: infosysIcon, altText: "Infosys" };
    if (compName.includes("phonepe")) return { selectedIcon: phonepeIcon, altText: "PhonePe" };
    if (compName.includes("accenture")) return { selectedIcon: accentureIcon, altText: "Accenture" };
    if (compName.includes("deloitte") || compName.includes("delloite")) return { selectedIcon: deloitteIcon, altText: "Deloitte" };
    if (compName.includes("cred")) return { selectedIcon: credIcon, altText: "CRED" };
    if (compName.includes("zomato")) return { selectedIcon: zomatoIcon, altText: "Zomato" };
    if (compName.includes("paytm")) return { selectedIcon: paytmIcon, altText: "Paytm" };

    return { selectedIcon: null, altText: company || "Company" };
  }, [company, logo, item]);

  return (
    <div className={`rounded-2xl overflow-hidden flex items-center justify-center bg-white border border-slate-200/80 p-1.5 shadow-sm shrink-0 ${className}`}>
      {!selectedIcon || failedIcon === selectedIcon ? (
        <Building2
          role="img"
          aria-label={`${altText} logo placeholder`}
          className="h-full w-full text-slate-300"
          strokeWidth={2.2}
        />
      ) : (
        <img
          src={selectedIcon}
          alt={altText}
          loading="lazy"
          className="w-full h-full object-contain rounded-xl"
          onError={() => setFailedIcon(selectedIcon)}
        />
      )}
    </div>
  );
});

export default CompanyLogo;
