import { useState } from "react";
import { X, Loader2, Eye, EyeOff } from "lucide-react";

const getInitialExpiryDate = (mgr) => {
  if (mgr.expiryDateRaw) {
    return String(mgr.expiryDateRaw).slice(0, 10);
  }
  if (mgr.expiryDate === "No expiry") {
    return "";
  }
  return mgr.expiryDate || "";
};

export default function EditManagerModal({
  isOpen,
  onClose,
  manager,
  onUpdateManager,
}) {
  const [prevManager, setPrevManager] = useState(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",
    status: "Active",
    expiryDate: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (isOpen && manager && manager !== prevManager) {
    setPrevManager(manager);
    setFormData({
      name: manager.name || manager.fullName || "",
      email: manager.email || "",
      mobile: manager.mobile || manager.mobileNumber || "",
      status: manager.status || "Active",
      expiryDate: getInitialExpiryDate(manager),
      password: "",
    });
    setShowPassword(false);
    setError("");
  } else if (!isOpen && prevManager !== null) {
    setPrevManager(null);
  }

  if (!isOpen || !manager) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const trimmedName = formData.name.trim();
    const trimmedMobile = formData.mobile.trim();
    const trimmedPassword = (formData.password || "").trim();

    if (!trimmedName || trimmedName.length < 2) {
      setError("Full name must contain at least 2 characters.");
      return;
    }

    if (!/^\d{10}$/.test(trimmedMobile)) {
      setError("Mobile number must be a valid 10-digit number.");
      return;
    }

    if (trimmedPassword && trimmedPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }

    try {
      setIsSubmitting(true);
      await onUpdateManager({
        ...manager,
        fullName: trimmedName,
        name: trimmedName,
        mobileNumber: trimmedMobile,
        mobile: trimmedMobile,
        status: formData.status,
        expiryDate: formData.expiryDate ? formData.expiryDate : null,
        ...(trimmedPassword ? { password: trimmedPassword } : {}),
      });
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || "Failed to update manager"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 font-['Inter',sans-serif]"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between">
          <div>
            <h3 className="text-xl font-semibold text-slate-800 tracking-tight">
              Edit Manager Account
            </h3>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              Update manager details, access status, expiry, and password.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-600 font-normal">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label
                htmlFor="edit-mgr-name"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                id="edit-mgr-name"
                type="text"
                required
                disabled={isSubmitting}
                value={formData.name}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Enter full name"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Email ID (Read-only) */}
            <div>
              <label
                htmlFor="edit-mgr-email"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Email ID <span className="text-slate-400">(Read-only)</span>
              </label>
              <input
                id="edit-mgr-email"
                type="email"
                readOnly
                disabled
                value={formData.email}
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-500 bg-slate-50 cursor-not-allowed select-none"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Email address cannot be modified after registration.
              </span>
            </div>

            {/* Mobile Number */}
            <div>
              <label
                htmlFor="edit-mgr-mobile"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="edit-mgr-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                disabled={isSubmitting}
                value={formData.mobile}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData((p) => ({ ...p, mobile: cleaned }));
                }}
                placeholder="10-digit mobile number"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Account Status */}
            <div>
              <label
                htmlFor="edit-mgr-status"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Status
              </label>
              <select
                id="edit-mgr-status"
                value={formData.status}
                disabled={isSubmitting}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, status: e.target.value }))
                }
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] transition-all bg-white cursor-pointer disabled:bg-slate-50"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            {/* Expiry Date (Optional) */}
            <div>
              <label
                htmlFor="edit-mgr-expiry"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Expiry Date <span className="text-slate-400">(Optional)</span>
              </label>
              <input
                id="edit-mgr-expiry"
                type="date"
                disabled={isSubmitting}
                value={formData.expiryDate}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, expiryDate: e.target.value }))
                }
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all cursor-pointer disabled:bg-slate-50"
              />
            </div>

            {/* New Password (Optional) */}
            <div>
              <label
                htmlFor="edit-mgr-password"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                New Password <span className="text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  id="edit-mgr-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder="Leave blank to keep current password"
                  className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isSubmitting}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Min 6 characters. Updating signs out active manager sessions.
              </p>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-lg border border-slate-200 text-xs font-normal text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-lg bg-[#005DF6] hover:bg-[#004ECC] text-white text-xs font-normal shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSubmitting ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
