import { useState } from "react";
import { X, ChevronDown, Loader2 } from "lucide-react";

export default function AddManagerModal({ isOpen, onClose, onAddManager }) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",
    status: "Active",
    password: "",
    confirmPassword: "",
    expiryDate: "",
  });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!formData.name.trim() || !formData.email.trim() || !formData.mobile.trim()) {
      setError("Please fill out all required fields.");
      return;
    }

    if (!formData.password || formData.password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    try {
      setIsSubmitting(true);
      await onAddManager({
        fullName: formData.name.trim(),
        name: formData.name.trim(),
        email: formData.email.trim(),
        mobileNumber: formData.mobile.trim(),
        mobile: formData.mobile.trim(),
        status: formData.status.toLowerCase(),
        password: formData.password,
        confirmPassword: formData.confirmPassword,
        expiryDate: formData.expiryDate ? formData.expiryDate : null,
      });

      // Reset and close
      setFormData({
        name: "",
        email: "",
        mobile: "",
        status: "Active",
        password: "",
        confirmPassword: "",
        expiryDate: "",
      });
      onClose();
    } catch (err) {
      setError(
        err?.response?.data?.message || err?.message || "Failed to create manager account"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-150 font-['Inter',sans-serif]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">
            Add Manager Account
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

        {/* Form Body matching screenshot */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label htmlFor="add-mgr-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name <span className="text-slate-500">*</span>
              </label>
              <input
                id="add-mgr-name"
                type="text"
                required
                disabled={isSubmitting}
                placeholder="e.g. Vikram Sharma"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Email ID */}
            <div>
              <label htmlFor="add-mgr-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email ID <span className="text-slate-500">*</span>
              </label>
              <input
                id="add-mgr-email"
                type="email"
                required
                disabled={isSubmitting}
                placeholder="e.g. vikram@hireshala.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Mobile Number */}
            <div>
              <label htmlFor="add-mgr-mobile" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile Number <span className="text-slate-500">*</span>
              </label>
              <input
                id="add-mgr-mobile"
                type="tel"
                required
                disabled={isSubmitting}
                placeholder="10-digit mobile number"
                value={formData.mobile}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData({ ...formData, mobile: cleaned });
                }}
                className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 font-mono placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Status */}
            <div>
              <label htmlFor="add-mgr-status" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Status
              </label>
              <div className="relative">
                <select
                  id="add-mgr-status"
                  value={formData.status}
                  disabled={isSubmitting}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  className="w-full h-10 appearance-none pl-3.5 pr-8 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all cursor-pointer bg-white disabled:bg-slate-50"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
                <ChevronDown
                  size={15}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="add-mgr-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password <span className="text-slate-500">*</span>
              </label>
              <input
                id="add-mgr-password"
                type="password"
                required
                disabled={isSubmitting}
                placeholder="At least 8 characters"
                value={formData.password}
                onChange={(e) => {
                  setFormData({ ...formData, password: e.target.value });
                  if (error) setError("");
                }}
                className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Confirm Password */}
            <div>
              <label htmlFor="add-mgr-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Confirm Password <span className="text-slate-500">*</span>
              </label>
              <input
                id="add-mgr-confirm-password"
                type="password"
                required
                disabled={isSubmitting}
                placeholder="Re-enter password"
                value={formData.confirmPassword}
                onChange={(e) => {
                  setFormData({ ...formData, confirmPassword: e.target.value });
                  if (error) setError("");
                }}
                className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all disabled:bg-slate-50"
              />
            </div>

            {/* Expiry Date (Optional) */}
            <div className="sm:col-span-2">
              <label htmlFor="add-mgr-expiry" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Expiry Date (Optional)
              </label>
              <div className="relative">
                <input
                  id="add-mgr-expiry"
                  type="date"
                  disabled={isSubmitting}
                  value={formData.expiryDate}
                  onChange={(e) => setFormData({ ...formData, expiryDate: e.target.value })}
                  className="w-full h-10 px-3.5 text-xs sm:text-sm border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-all cursor-pointer disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          {/* Helper note */}
          <p className="text-[11.5px] text-slate-500 pt-1">
            Manager ID is generated automatically. Leave expiry date blank for no scheduled expiry.
          </p>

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
              <span>{isSubmitting ? "Creating..." : "Create Manager Account"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
