import { useState } from "react";
import { X, Loader2 } from "lucide-react";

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
  });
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
    });
    setError("");
  } else if (!isOpen && prevManager !== null) {
    setPrevManager(null);
  }

  if (!isOpen || !manager) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    try {
      setIsSubmitting(true);
      await onUpdateManager({
        ...manager,
        ...formData,
        fullName: formData.name.trim(),
        name: formData.name.trim(),
        mobileNumber: formData.mobile.trim(),
        mobile: formData.mobile.trim(),
        expiryDate: formData.expiryDate ? formData.expiryDate : null,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in zoom-in-95 duration-150 font-['Inter',sans-serif]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Edit Manager Account
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body (2-column layout matching design) */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Column 1 */}
            <div className="space-y-4">
              <div>
                <label htmlFor="edit-mgr-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name <span className="text-slate-500">*</span>
                </label>
                <input
                  id="edit-mgr-name"
                  type="text"
                  required
                  disabled={isSubmitting}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="edit-mgr-mobile" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number <span className="text-slate-500">*</span>
                </label>
                <input
                  id="edit-mgr-mobile"
                  type="tel"
                  required
                  disabled={isSubmitting}
                  value={formData.mobile}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setFormData({ ...formData, mobile: cleaned });
                  }}
                  className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 font-mono focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="edit-mgr-expiry" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Expiry Date (Optional)
                </label>
                <div className="relative">
                  <input
                    id="edit-mgr-expiry"
                    type="date"
                    disabled={isSubmitting}
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                    className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all cursor-pointer disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            {/* Column 2 */}
            <div className="space-y-4">
              <div>
                <label htmlFor="edit-mgr-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email ID (Read-only)
                </label>
                <input
                  id="edit-mgr-email"
                  type="email"
                  readOnly
                  disabled
                  value={formData.email}
                  className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-500 bg-slate-50 cursor-not-allowed select-none"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Email address cannot be modified after registration.
                </span>
              </div>

              <div>
                <label htmlFor="edit-mgr-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Status
                </label>
                <select
                  id="edit-mgr-status"
                  value={formData.status}
                  disabled={isSubmitting}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all cursor-pointer bg-white disabled:bg-slate-50"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting && <Loader2 size={14} className="animate-spin" />}
              <span>{isSubmitting ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
