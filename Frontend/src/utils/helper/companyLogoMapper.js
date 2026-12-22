import HireshalaLogo from "../../assets/webp/correct_hireshala_logo.webp";
import microsoftLogo from "../../assets/icons/Company/microsoft.svg";
import microsoftBorderLogo from "../../assets/icons/Company/microsoft_border.svg";
import swiggyLogo from "../../assets/images/logo/swiggy_correct_logo.svg";
import tcsLogo from "../../assets/webp/tcs_correct_logo.webp";
import googleLogo from "../../assets/images/logo/google-icon-logo-svgrepo-com 1.svg";
import amazonLogo from "../../assets/images/logo/amazon.svg";
import flipkartLogo from "../../assets/images/logo/flipkart.svg";
import infosysLogo from "../../assets/images/logo/infosys.svg";
import phonepeLogo from "../../assets/images/logo/phonepe.svg";
import accentureLogo from "../../assets/images/logo/accenture.svg";
import deloitteLogo from "../../assets/images/logo/delloite.svg";
import credLogo from "../../assets/images/logo/cred.svg";
import zomatoLogo from "../../assets/images/logo/zoomato.svg";
import paytmLogo from "../../assets/images/logo/paytm.svg";

export const extractUrl = (val) => {
  if (!val) return null;
  if (typeof val === "string" && val.trim()) return val.trim();
  if (typeof val === "object") return val.url || val.secure_url || val.src || null;
  return null;
};

const COMPANY_LOGO_ENTRIES = [
  { keywords: ["hireshala"], logo: HireshalaLogo, alt: null },
  { keywords: ["microsoft"], logo: microsoftLogo, borderLogo: microsoftBorderLogo, alt: "Microsoft" },
  { keywords: ["tcs", "tata consultancy"], logo: tcsLogo, alt: "TCS" },
  { keywords: ["swiggy"], logo: swiggyLogo, alt: "Swiggy" },
  { keywords: ["google"], logo: googleLogo, alt: "Google" },
  { keywords: ["amazon"], logo: amazonLogo, alt: "Amazon" },
  { keywords: ["flipkart"], logo: flipkartLogo, alt: "Flipkart" },
  { keywords: ["infosys"], logo: infosysLogo, alt: "Infosys" },
  { keywords: ["phonepe"], logo: phonepeLogo, alt: "PhonePe" },
  { keywords: ["accenture"], logo: accentureLogo, alt: "Accenture" },
  { keywords: ["deloitte", "delloite"], logo: deloitteLogo, alt: "Deloitte" },
  { keywords: ["cred"], logo: credLogo, alt: "CRED" },
  { keywords: ["zomato"], logo: zomatoLogo, alt: "Zomato" },
  { keywords: ["paytm"], logo: paytmLogo, alt: "Paytm" },
];

export const resolveDirectLogoUrl = (item, logo) =>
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

/**
 * Resolves a company's logo image source and alt text from explicit logo URLs
 * or known partner company names.
 */
export const resolveCompanyLogo = (
  { company, logo, item } = {},
  { microsoftVariant = "default", fallback = null } = {}
) => {
  const directLogo = resolveDirectLogoUrl(item, logo);
  if (directLogo) {
    return { src: directLogo, alt: company || "Company" };
  }

  const compName = company ? company.toLowerCase().trim() : "";
  if (compName) {
    for (const entry of COMPANY_LOGO_ENTRIES) {
      if (entry.keywords.some((kw) => compName.includes(kw))) {
        const src =
          microsoftVariant === "border" && entry.borderLogo
            ? entry.borderLogo
            : entry.logo;
        return { src, alt: entry.alt || company };
      }
    }
  }

  return {
    src: fallback === "hireshala" ? HireshalaLogo : null,
    alt: company || "Company",
  };
};
