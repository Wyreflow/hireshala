import { useState } from "react";
import { Building2 } from "lucide-react";
import { resolveCompanyLogo } from "../../../../../utils/helper/companyLogoMapper";

export default function LogoAvatar({
  item,
  size = 52,
  className = "",
  style = {},
}) {
  const [failedLogo, setFailedLogo] = useState(null);
  const { src: logoSrc } = resolveCompanyLogo({
    company: item?.company,
    item,
  });

  return (
    <div
      className={`flex items-center justify-center overflow-hidden shrink-0 rounded-2xl bg-white border border-slate-200/80 p-1.5 shadow-sm ${className}`}
      style={{ width: size, height: size, ...style }}
    >
      {!logoSrc || failedLogo === logoSrc ? (
        <Building2
          role="img"
          aria-label={`${item?.company || "Company"} logo placeholder`}
          className="h-full w-full text-slate-300"
          strokeWidth={2.2}
        />
      ) : (
        <img
          src={logoSrc}
          alt={`${item?.company || "Company"} logo`}
          className="w-full h-full object-contain rounded-xl"
          onError={() => setFailedLogo(logoSrc)}
        />
      )}
    </div>
  );
}
