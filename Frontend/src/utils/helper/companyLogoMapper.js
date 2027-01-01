import HireshalaLogo from "../../assets/webp/correct_hireshala_logo.webp";

export const extractUrl = (val) => {
  if (!val) return null;
  if (typeof val === "string" && val.trim()) return val.trim();
  if (typeof val === "object") return val.url || val.secure_url || val.src || null;
  return null;
};

const COMPANY_LOGO_ENTRIES = [
  { keywords: ["hireshala"], logo: HireshalaLogo, alt: null },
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
