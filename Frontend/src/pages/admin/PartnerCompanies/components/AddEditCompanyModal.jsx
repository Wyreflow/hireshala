import { useState } from "react";
import { X, Building2, UploadCloud } from "lucide-react";

const MAX_COMPANY_NAME_LENGTH = 40;

export default function AddEditCompanyModal({
  isOpen,
  onClose,
  onSave,
  company = null,
}) {
  const [name, setName] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [visible, setVisible] = useState(true);
  const [errors, setErrors] = useState({});
  const [prevSyncState, setPrevSyncState] = useState({ isOpen: false, company: null });

  if (isOpen && (!prevSyncState.isOpen || prevSyncState.company !== company)) {
    setPrevSyncState({ isOpen, company });
    if (company) {
      setName(company.name || company.organizationName || "");
      setLogoUrl(company.logoUrl || company.logo || "");
      setVisible(
        company.visible !== undefined
          ? Boolean(company.visible)
          : company.showOnWebsite !== undefined
            ? Boolean(company.showOnWebsite)
            : true
      );
    } else {
      setName("");
      setLogoUrl("");
      setVisible(true);
    }
    setErrors({});
  } else if (!isOpen && prevSyncState.isOpen) {
    setPrevSyncState({ isOpen: false, company: null });
  }

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const newErrors = {};
    const trimmedName = name.trim();

    if (!trimmedName) {
      newErrors.name = "Company name is required";
    } else if (trimmedName.length < 2) {
      newErrors.name = "Company name must be at least 2 characters";
    } else if (trimmedName.length > MAX_COMPANY_NAME_LENGTH) {
      newErrors.name = `Company name must be at most ${MAX_COMPANY_NAME_LENGTH} characters`;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onSave({
      id: company ? company.id : undefined,
      name: name.trim(),
      website: company?.website || "",
      logoUrl: logoUrl.trim() || null,
      visible,
      logoKey: name.trim().toLowerCase(),
      logoImg: company ? company.logoImg : null,
      addedAt: company ? company.addedAt : new Date().toISOString().split("T")[0],
    });

    onClose();
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setLogoUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl border border-slate-100 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4.5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#0F172A]">
              {company ? "Edit Company" : "Add New Company"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {company
                ? "Update company information and logo display status."
                : "Add a company and logo to appear on HireShala website."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Company Name */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="partner-company-name"
                className="block text-xs font-semibold text-slate-700"
              >
                Company Name <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {name.length}/{MAX_COMPANY_NAME_LENGTH}
              </span>
            </div>
            <div className="relative">
              <Building2
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="partner-company-name"
                type="text"
                maxLength={MAX_COMPANY_NAME_LENGTH}
                value={name}
                onChange={(e) => {
                  setName(e.target.value.slice(0, MAX_COMPANY_NAME_LENGTH));
                  if (errors.name) setErrors((prev) => ({ ...prev, name: null }));
                }}
                placeholder="e.g. Amazon, Google, Microsoft"
                className={`w-full pl-10 pr-3.5 py-2 text-sm rounded-xl border bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition ${
                  errors.name
                    ? "border-rose-400 focus:border-rose-500"
                    : "border-slate-200 focus:border-blue-500"
                }`}
              />
            </div>
            {errors.name && (
              <p className="text-xs text-rose-500 mt-1">{errors.name}</p>
            )}
          </div>



          {/* Logo Upload or URL */}
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
              Company Logo (Optional)
            </span>
            <div className="flex items-center gap-3">
              <label className="flex-1 border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-3 flex flex-col items-center justify-center cursor-pointer bg-slate-50/50 hover:bg-blue-50/30 transition text-center">
                <UploadCloud size={20} className="text-slate-400 mb-1" />
                <span className="text-xs font-medium text-slate-600">
                  Click to upload logo
                </span>
                <span className="text-[10px] text-slate-400">
                  PNG, SVG, JPG up to 2MB
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              {logoUrl && (
                <div className="w-16 h-16 rounded-xl border border-slate-200 bg-white p-2 flex items-center justify-center shrink-0 relative group">
                  <img
                    src={logoUrl}
                    alt="Preview"
                    className="max-h-full max-w-full object-contain" loading="lazy" decoding="async" />
                  <button
                    type="button"
                    onClick={() => setLogoUrl("")}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 text-white rounded-full flex items-center justify-center text-[10px] shadow-xs cursor-pointer hover:bg-rose-600"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Visibility Toggle */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div>
              <div className="text-xs font-bold text-slate-800">
                Website Display
              </div>
              <div className="text-[11px] text-slate-500">
                Show this company logo on the public HireShala website
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVisible(!visible)}
              className={`w-11 h-6 flex items-center rounded-full p-0.5 transition-colors duration-200 cursor-pointer ${
                visible ? "bg-[#10B981]" : "bg-slate-300"
              }`}
            >
              <div
                className={`bg-white w-5 h-5 rounded-full shadow-md transform transition-transform duration-200 ${
                  visible ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs md:text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs md:text-sm font-semibold text-white bg-[#165DF5] hover:bg-blue-700 rounded-xl shadow-xs transition cursor-pointer"
            >
              {company ? "Update Company" : "Save Company"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
