
export default function CompanyLogoBadge({ company, className = "" }) {
  const { name, logoImg, logoUrl, logoKey } = company || {};
  const activeLogo = logoUrl || company?.logo;
  const key = (logoKey || name || "").toLowerCase().trim();

  // If user provided a direct image URL or uploaded file
  if (activeLogo) {
    return (
      <div
        className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-2xs ${className}`}
      >
        <img
          src={activeLogo}
          alt={name}
          className="w-full h-full object-contain" loading="lazy" decoding="async" />
      </div>
    );
  }

  // If company has an imported SVG
  if (logoImg) {
    return (
      <div
        className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-2xs ${className}`}
      >
        <img
          src={logoImg}
          alt={name}
          className="w-full h-full object-contain" loading="lazy" decoding="async" />
      </div>
    );
  }

  // Render authentic brand SVGs for Wipro, Apple, Samsung, IBM
  if (key === "apple") {
    return (
      <div
        className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-2xs ${className}`}
      >
        <svg
          viewBox="0 0 170 170"
          className="w-6 h-6 fill-current text-slate-900"
        >
          <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.69-3.04-7.67-7.87-11.93-14.49-5.99-9.33-10.74-19.8-14.26-31.42-3.52-11.61-5.28-22.68-5.28-33.2 0-14.18 3.52-26.06 10.57-35.63 7.05-9.57 16.03-14.44 26.94-14.62 4.89 0 10.15 1.34 15.78 4.02 5.63 2.68 9.24 4.07 10.83 4.17 1.39 0 5.16-1.46 11.31-4.38 6.15-2.92 11.51-4.24 16.08-3.97 12.37.64 22.33 5.3 29.87 13.98-10.78 6.51-16.03 15.54-15.76 27.09.28 9.07 3.73 16.8 10.35 23.19 6.62 6.39 14.53 10.05 23.73 10.98-2.19 6.47-4.78 12.8-7.77 18.99zM119.22 33.64c0-7.39 2.6-14.28 7.8-20.67 5.2-6.39 11.75-10.51 19.65-12.37.42 1.48.63 2.87.63 4.17 0 7.39-2.6 14.38-7.8 20.97-5.2 6.59-11.85 10.8-19.95 12.63-.21-1.48-.33-3.06-.33-4.73z" />
        </svg>
      </div>
    );
  }

  if (key === "ibm") {
    return (
      <div
        className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-2xs ${className}`}
      >
        <span className="text-[#0062FF] font-black tracking-tighter text-sm font-mono">
          IBM
        </span>
      </div>
    );
  }

  if (key === "samsung") {
    return (
      <div
        className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-2xs ${className}`}
      >
        <span className="text-[#1428A0] font-black tracking-tight text-[11px] uppercase">
          SAMS
        </span>
      </div>
    );
  }

  if (key === "wipro") {
    return (
      <div
        className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-white flex items-center justify-center p-1.5 shrink-0 overflow-hidden shadow-2xs ${className}`}
      >
        <span className="text-[#5B21B6] font-bold tracking-tight text-xs lowercase">
          wipro
        </span>
      </div>
    );
  }

  // Fallback initial badge
  const initial = name ? name.charAt(0).toUpperCase() : "C";
  return (
    <div
      className={`w-11 h-11 rounded-lg border border-slate-200/80 bg-gradient-to-br from-blue-50 to-indigo-50 flex items-center justify-center shrink-0 shadow-2xs ${className}`}
    >
      <span className="text-sm font-extrabold text-[#1E40AF]">{initial}</span>
    </div>
  );
}
