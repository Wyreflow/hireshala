import { memo, useMemo, useState } from "react";
import { Building2 } from "lucide-react";
import { resolveCompanyLogo } from "../../../utils/helper/companyLogoMapper";

const CompanyLogo = memo(function CompanyLogo({ company, logo, item, className = "w-14 h-14 sm:w-16 sm:h-16" }) {
  const [failedIcon, setFailedIcon] = useState(null);
  const { selectedIcon, altText } = useMemo(() => {
    const { src, alt } = resolveCompanyLogo(
      { company, logo, item },
      { microsoftVariant: "border", fallback: null }
    );
    return { selectedIcon: src, altText: alt };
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
