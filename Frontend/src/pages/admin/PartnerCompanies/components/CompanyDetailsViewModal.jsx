import { useState, useRef } from "react";
import {
  X,
  Building2,
  Pencil,
  Trash2,
  Upload,
  AlertTriangle,
  Camera,
  CheckCircle2,
} from "lucide-react";
import { safeExternalUrl } from "../../../../utils/security/safeExternalUrl";

const sanitizeCompanyIcon = (iconUrl) => {
  if (!iconUrl || typeof iconUrl !== "string") return null;
  const trimmed = iconUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:image/")) return trimmed;
  return /hireshala/i.test(trimmed) ? null : trimmed;
};

export default function CompanyDetailsViewModal({
  isOpen,
  onClose,
  company,
  isNotListed = false,
  onAddToList,
  onOpenAddDirectoryModal,
  onEdit,
  onDelete,
  onSave,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [formData, setFormData] = useState({});
  const [prevSyncState, setPrevSyncState] = useState({ isOpen: false, company: null });
  const fileInputRef = useRef(null);

  if (company && isOpen && (!prevSyncState.isOpen || prevSyncState.company !== company)) {
    setPrevSyncState({ isOpen, company });
    setFormData({
      id: company.id,
      companyName: company.companyName || company.name || "",
      companyIcon: sanitizeCompanyIcon(company.companyIcon || company.logoUrl || company.logo),
      website: company.website || company.companyWebsite || "",
      companyType: company.companyType || "AI / Tech Startup",
      recruiterName: company.recruiterName || "",
      workEmail: company.workEmail || company.contactEmail || "",
      location: company.location || "",
      totalRecruiters:
        company.totalRecruiters !== undefined ? company.totalRecruiters : 1,
      totalPost: company.totalPost !== undefined ? company.totalPost : 1,
      totalSelections:
        company.totalSelections !== undefined ? company.totalSelections : 0,
      mobileNo: company.mobileNo || "",
      ...company,
    });
    setIsEditing(false);
    setShowDeleteConfirm(false);
  } else if (!isOpen && prevSyncState.isOpen) {
    setPrevSyncState({ isOpen: false, company: null });
  }

  if (!isOpen || !company) return null;

  // Handle image upload from file system
  const handleIconFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alert("Please select a valid image file (PNG, JPG, SVG, WEBP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result;
      setFormData((prev) => ({
        ...prev,
        companyIcon: dataUrl,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveIcon = () => {
    setFormData((prev) => ({
      ...prev,
      companyIcon: null,
    }));
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const hasIcon = Boolean(formData.companyIcon);

  const handleSave = () => {
    onSave?.(formData);
    setIsEditing(false);
  };

  const handleAddToList = () => {
    if (!hasIcon) return;
    onAddToList?.(formData);
    onClose();
  };

  const handleDelete = () => {
    onDelete?.(formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto font-['Inter',sans-serif]">
      <button
        type="button"
        aria-label="Close modal"
        className="fixed inset-0 cursor-default"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
        {/* HIDDEN FILE INPUT */}
        <input
          type="file"
          ref={fileInputRef}
          accept="image/*"
          onChange={handleIconFileSelect}
          className="hidden"
        />

        {/* HEADER */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-[#FAFBFD]">
          <div className="flex items-center gap-3">
            {/* Icon Avatar with camera hover trigger */}
            <div className="relative group/avatar shrink-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#165DF5] flex items-center justify-center font-bold text-base border border-blue-100 overflow-hidden bg-white shadow-2xs">
                {formData.companyIcon ? (
                  <img
                    src={formData.companyIcon}
                    alt={formData.companyName}
                    className="w-7 h-7 object-contain" loading="lazy" decoding="async" />
                ) : (
                  <Building2 size={22} className="text-slate-400" />
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload / Change Icon"
                className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#165DF5] hover:bg-blue-700 text-white flex items-center justify-center shadow-xs transition cursor-pointer"
              >
                <Camera size={11} />
              </button>
            </div>

            <div>
              <h3 className="text-base font-bold text-[#0F172A] leading-tight">
                {formData.companyName || "Company Name"}
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {formData.companyType || "Company Details"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}
        <div className="p-6 space-y-4 max-h-[calc(85vh-140px)] overflow-y-auto">
          {/* DELETE CONFIRMATION ALERT (INLINE) */}
          {showDeleteConfirm && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-rose-700 text-xs font-medium">
                <AlertTriangle size={16} className="text-rose-600 shrink-0" />
                <span>
                  Remove this company from the list? Existing recruiters, jobs, and internships will remain intact.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-3 py-1 text-xs rounded-lg bg-white border border-rose-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3 py-1 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 cursor-pointer active:scale-95"
                >
                  Remove
                </button>
              </div>
            </div>
          )}

          {/* UPLOAD ICON REQUIRED BANNER IF NO ICON */}
          {!hasIcon && isNotListed && !isEditing && (
            <div className="p-3 bg-amber-50/90 border border-amber-200/80 rounded-xl flex items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-2 text-amber-800 text-xs font-medium">
                <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                <span>
                  Please upload company icon to enable <strong>Add to List</strong>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-amber-300 rounded-lg text-amber-900 hover:bg-amber-100 transition shrink-0 cursor-pointer shadow-2xs"
              >
                Upload Icon
              </button>
            </div>
          )}

          {/* EDIT MODE FORM */}
          {isEditing ? (
            <div className="space-y-4">
              {/* ICON UPLOAD BOX */}
              <div className="p-3.5 bg-blue-50/50 border border-blue-100 rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl border border-blue-200 bg-white flex items-center justify-center shrink-0 overflow-hidden shadow-2xs">
                    {formData.companyIcon ? (
                      <img
                        src={formData.companyIcon}
                        alt="Company Icon Preview"
                        className="w-8 h-8 object-contain" loading="lazy" decoding="async" width="32" height="32" />
                    ) : (
                      <Building2 size={22} className="text-blue-500" />
                    )}
                  </div>
                  <div>
                    <span className="text-xs font-semibold text-slate-800 block">
                      Company Icon / Logo
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      PNG, SVG, JPG, WEBP recommended
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-[#165DF5] hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95 shadow-2xs"
                  >
                    <Upload size={13} />
                    <span>
                      {formData.companyIcon ? "Change Icon" : "Upload Icon"}
                    </span>
                  </button>
                  {formData.companyIcon && (
                    <button
                      type="button"
                      onClick={handleRemoveIcon}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 text-xs font-medium transition cursor-pointer"
                      title="Remove Icon"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* EDIT FIELDS */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50/80 p-4 rounded-xl border border-slate-100">
                <div className="col-span-2 sm:col-span-1">
                  <label
                    htmlFor="view-company-name"
                    className="text-[10px] font-bold text-slate-400 block uppercase mb-1 tracking-wider"
                  >
                    Company Name
                  </label>
                  <input
                    id="view-company-name"
                    type="text"
                    value={formData.companyName}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        companyName: e.target.value,
                      }))
                    }
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 font-medium"
                    placeholder="e.g. Nexus AI Solutions"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label
                    htmlFor="view-company-type"
                    className="text-[10px] font-bold text-slate-400 block uppercase mb-1 tracking-wider"
                  >
                    Company Type
                  </label>
                  <input
                    id="view-company-type"
                    type="text"
                    value={formData.companyType}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        companyType: e.target.value,
                      }))
                    }
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 font-medium"
                    placeholder="e.g. AI / Tech Startup"
                  />
                </div>

                <div className="col-span-2">
                  <label
                    htmlFor="view-company-website"
                    className="text-[10px] font-bold text-slate-400 block uppercase mb-1 tracking-wider"
                  >
                    Website URL
                  </label>
                  <input
                    id="view-company-website"
                    type="text"
                    value={formData.website}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        website: e.target.value,
                      }))
                    }
                    className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 font-medium"
                    placeholder="https://nexusai.io"
                  />
                </div>
              </div>
            </div>
          ) : (
            /* VIEW MODE DETAILS CARD */
            <div className="grid grid-cols-2 gap-3.5 bg-slate-50/80 p-4 rounded-xl border border-slate-100">
              <div>
                <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                  Website
                </span>
                {(() => {
                  const rawWebsite = formData.website || formData.companyWebsite;
                  const safeWebsiteUrl = safeExternalUrl(rawWebsite);
                  return safeWebsiteUrl ? (
                    <a
                      href={safeWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:underline font-medium break-all"
                    >
                      {rawWebsite}
                    </a>
                  ) : (
                    <span className="text-xs font-medium text-slate-700 break-all">
                      {rawWebsite || "N/A"}
                    </span>
                  );
                })()}
              </div>

              <div>
                <span className="text-[11px] font-semibold text-slate-400 block uppercase">
                  Company Type
                </span>
                <span className="text-xs font-bold text-slate-800">
                  {formData.companyType || "AI / Tech Startup"}
                </span>
              </div>
            </div>
          )}

          {/* METRICS (Always visible) */}
          {formData.totalRecruiters !== undefined && (
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-blue-50/60 border border-blue-100 rounded-xl p-3 text-center">
                <span className="text-[11px] text-blue-600 font-medium block">
                  Recruiters
                </span>
                <span className="text-base font-bold text-blue-900">
                  {formData.totalRecruiters}
                </span>
              </div>
              <div className="bg-purple-50/60 border border-purple-100 rounded-xl p-3 text-center">
                <span className="text-[11px] text-purple-600 font-medium block">
                  Total Posts
                </span>
                <span className="text-base font-bold text-purple-900">
                  {formData.totalPost}
                </span>
              </div>
              <div className="bg-emerald-50/60 border border-emerald-100 rounded-xl p-3 text-center">
                <span className="text-[11px] text-emerald-600 font-medium block">
                  Selections
                </span>
                <span className="text-base font-bold text-emerald-700">
                  {formData.totalSelections}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="px-6 py-3.5 bg-[#FAFBFD] border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Delete button */}
          <div>
            {onDelete && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(true)}
                title="Remove company from directory list (existing recruiters and jobs remain intact)"
                className="px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95"
              >
                <Trash2 size={13} />
                <span>Remove from List</span>
              </button>
            )}
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-2">
            {isEditing ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setFormData({ ...company });
                    setIsEditing(false);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer active:scale-95"
                >
                  <span>Save Changes</span>
                </button>

                {isNotListed && onAddToList && (
                  <button
                    type="button"
                    disabled={!hasIcon}
                    onClick={handleAddToList}
                    title={
                      hasIcon
                        ? "Save & Add to List"
                        : "Upload company icon first to enable Add to List"
                    }
                    className={`px-4 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition ${
                      hasIcon
                        ? "bg-[#00875A] hover:bg-[#00724c] text-white shadow-2xs cursor-pointer active:scale-95"
                        : "bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-200 opacity-80"
                    }`}
                  >
                    <CheckCircle2 size={13} />
                    <span>Save & Add to List</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {!isNotListed && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onEdit) {
                        onEdit(formData);
                      } else {
                        setIsEditing(true);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200 text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Pencil size={13} />
                    <span>Edit</span>
                  </button>
                )}

                {isNotListed && onAddToList && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!hasIcon && onOpenAddDirectoryModal) {
                        onOpenAddDirectoryModal(formData);
                      } else {
                        handleAddToList();
                      }
                    }}
                    title={
                      hasIcon
                        ? "Add to List"
                        : "Upload icon to add company to list"
                    }
                    className="px-4 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition bg-[#00875A] hover:bg-[#00724c] text-white shadow-2xs cursor-pointer active:scale-95"
                  >
                    <CheckCircle2 size={13} />
                    <span>Add to List</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  Close
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

