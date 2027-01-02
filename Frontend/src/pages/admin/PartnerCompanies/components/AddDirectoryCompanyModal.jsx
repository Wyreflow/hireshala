import { useState } from "react";
import { X, Building2, UploadCloud, Globe, Trash2 } from "lucide-react";

const MAX_COMPANY_NAME_LENGTH = 40;

export default function AddDirectoryCompanyModal({
  isOpen,
  onClose,
  onSave,
  company = null,
  isEdit = false,
}) {
  const [companyName, setCompanyName] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const [companyType, setCompanyType] = useState("MNC");
  const [iconUrl, setIconUrl] = useState("");
  const [errors, setErrors] = useState({});
  const [prevSyncState, setPrevSyncState] = useState({ isOpen: false, company: null });

  if (isOpen && (!prevSyncState.isOpen || prevSyncState.company !== company)) {
    setPrevSyncState({ isOpen, company });
    if (company) {
      setCompanyName(company.companyName || company.organizationName || company.name || "");
      setCompanyWebsite(company.website || company.companyWebsite || "");
      setCompanyType(company.companyType || "MNC");
      setIconUrl(company.companyIcon || company.iconUrl || company.logo || "");
    } else {
      setCompanyName("");
      setCompanyWebsite("");
      setCompanyType("MNC");
      setIconUrl("");
    }
    setErrors({});
  } else if (!isOpen && prevSyncState.isOpen) {
    setPrevSyncState({ isOpen: false, company: null });
  }

  if (!isOpen) return null;

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setIconUrl(reader.result);
        if (errors.companyIcon) {
          setErrors((prev) => {
            const next = { ...prev };
            delete next.companyIcon;
            return next;
          });
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = {};

    const trimmedName = companyName.trim();
    if (!trimmedName) {
      newErrors.companyName = "Company name is required";
    } else if (trimmedName.length < 2) {
      newErrors.companyName = "Company name must be at least 2 characters";
    } else if (trimmedName.length > MAX_COMPANY_NAME_LENGTH) {
      newErrors.companyName = `Company name must be at most ${MAX_COMPANY_NAME_LENGTH} characters`;
    }
    if (!isEdit && !companyWebsite.trim()) {
      newErrors.companyWebsite = "Company website is required";
    }
    if (!isEdit && !iconUrl) {
      newErrors.companyIcon = "Company icon is required";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Format website with https:// if missing
    let formattedWebsite = companyWebsite.trim();
    if (
      formattedWebsite &&
      !formattedWebsite.startsWith("http://") &&
      !formattedWebsite.startsWith("https://")
    ) {
      formattedWebsite = `https://${formattedWebsite}`;
    }

    const saved = await onSave({
      id: company?.id ? company.id : `dir-${Date.now()}`,
      originalId: company?.id,
      companyName: companyName.trim(),
      companyIcon: iconUrl || "",
      companyWebsite: formattedWebsite,
      companyType,
      totalRecruiters: company?.totalRecruiters ?? 1,
      totalPost: company?.totalPost ?? 1,
      totalSelections: company?.totalSelections ?? 0,
      location: company?.location || "",
      industry: company?.industry || "",
      contactEmail: company?.workEmail || company?.contactEmail || "",
    });

    if (saved === false) {
      return;
    }

    // Reset form
    setCompanyName("");
    setCompanyWebsite("");
    setCompanyType("MNC");
    setIconUrl("");
    setErrors({});
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs overflow-y-auto">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="relative z-10 bg-white rounded-2xl w-full max-w-xl shadow-2xl border border-slate-100 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        {/* HEADER */}
        <div className="px-6 py-4.5 border-b border-slate-100 bg-[#F8FAFC] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#165DF5]/10 text-[#165DF5] flex items-center justify-center font-bold text-base border border-[#165DF5]/20">
              <Building2 size={20} />
            </div>
            <div>
              <h2 className="text-base md:text-lg font-bold text-[#0F172A]">
                {isEdit
                  ? "Edit Directory Company"
                  : company
                  ? "Add Company to Directory"
                  : "Add New Company to Directory"}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isEdit
                  ? "Update the company details, icon, and website."
                  : company
                  ? "Upload company icon and review details to add to the directory list."
                  : "Fill in the details to add a company to the directory list."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* FORM BODY */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4.5 max-h-[75vh] overflow-y-auto">
          {/* LOGO UPLOAD & PREVIEW */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5 select-none">
              Company Icon
            </span>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                {iconUrl ? (
                  <img
                    src={iconUrl}
                    alt="Company Icon Preview"
                    className="w-full h-full object-contain p-1" loading="lazy" decoding="async" />
                ) : (
                  <Building2 size={24} className="text-slate-300" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition shadow-2xs">
                    <UploadCloud size={15} className="text-[#165DF5]" />
                    <span>{iconUrl ? "Change Icon" : "Upload Icon"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {iconUrl && (
                    <button
                      type="button"
                      onClick={() => setIconUrl("")}
                      className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                      title="Remove Icon"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  PNG, SVG, or JPG (recommended square ratio)
                </p>
                {errors.companyIcon && (
                  <p className="text-[11px] text-red-500 mt-1">
                    {errors.companyIcon}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ROW 1: NAME & WEBSITE */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="dir-company-name"
                  className="block text-xs font-semibold text-slate-700 select-none"
                >
                  Company Name <span className="text-red-500">*</span>
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {companyName.length}/{MAX_COMPANY_NAME_LENGTH}
                </span>
              </div>
              <input
                id="dir-company-name"
                type="text"
                maxLength={MAX_COMPANY_NAME_LENGTH}
                value={companyName}
                onChange={(e) => {
                  setCompanyName(e.target.value.slice(0, MAX_COMPANY_NAME_LENGTH));
                  if (errors.companyName) setErrors({ ...errors, companyName: null });
                }}
                placeholder="e.g. Google India"
                className={`w-full px-3.5 py-2 text-xs md:text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#165DF5]/20 transition ${
                  errors.companyName ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#165DF5]"
                }`}
              />
              {errors.companyName && (
                <p className="text-[11px] text-red-500 mt-1">{errors.companyName}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="dir-company-website"
                className="block text-xs font-semibold text-slate-700 mb-1.5 select-none"
              >
                Company Website {!isEdit && <span className="text-red-500">*</span>}
              </label>
              <div className="relative">
                <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id="dir-company-website"
                  type="text"
                  value={companyWebsite}
                  onChange={(e) => {
                    setCompanyWebsite(e.target.value);
                    if (errors.companyWebsite) setErrors({ ...errors, companyWebsite: null });
                  }}
                  placeholder="https://google.co.in"
                  className={`w-full pl-9 pr-3.5 py-2 text-xs md:text-sm bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-[#165DF5]/20 transition ${
                    errors.companyWebsite ? "border-red-400 focus:border-red-500" : "border-slate-200 focus:border-[#165DF5]"
                  }`}
                />
              </div>
              {errors.companyWebsite && (
                <p className="text-[11px] text-red-500 mt-1">{errors.companyWebsite}</p>
              )}
            </div>
          </div>

          {/* ROW 2: COMPANY TYPE */}
          <div>
            <label
              htmlFor="dir-company-type"
              className="block text-xs font-semibold text-slate-700 mb-1.5 select-none"
            >
              Company Type
            </label>
            <select
              id="dir-company-type"
              value={companyType}
              onChange={(e) => setCompanyType(e.target.value)}
              className="w-full px-3.5 py-2 text-xs md:text-sm bg-white border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#165DF5]/20 focus:border-[#165DF5] cursor-pointer transition"
            >
              <option value="MNC">MNC</option>
              <option value="Startup">Startup</option>
              <option value="AI / Tech Startup">AI / Tech Startup</option>
              <option value="Enterprise">Enterprise</option>
              <option value="Mid-size">Mid-size</option>
              <option value="Government / PSU">Government / PSU</option>
              {companyType &&
                ![
                  "MNC",
                  "Startup",
                  "AI / Tech Startup",
                  "Enterprise",
                  "Mid-size",
                  "Government / PSU",
                ].includes(companyType) && (
                  <option value={companyType}>{companyType}</option>
                )}
            </select>
          </div>

          {/* MODAL ACTIONS */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
            <div>
              {!isEdit && !iconUrl && (
                <span className="text-[11px] text-amber-600 font-medium">
                  Upload icon to enable {company ? "Add to List" : "Add Company"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              {(isEdit || Boolean(iconUrl)) && (
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#165DF5] hover:bg-[#124bca] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer active:scale-95 animate-in fade-in duration-150"
                >
                  {isEdit ? "Save Changes" : company ? "Add to List" : "Add Company"}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

