import { memo, useState, useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { X, Trash2, Eye, EyeOff } from "lucide-react";
import ExpiryDatePicker from "./ExpiryDatePicker";
import {
  isValidManagedHrEmail,
  normalizeEmail,
} from "../../../../utils/helper/validation";

const EditHrModal = memo(function EditHrModal({
  isOpen,
  onClose,
  onSave,
  onDelete,
  hr = null,
}) {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",
    status: "Active",
    role: "",
    jobPostingLimit: 25,
    portalExpiry: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const emailInputRef = useRef(null);

  useEffect(() => {
    if (hr) {
      const mobileDigits = String(hr.mobile || "").replace(/\D/g, "");
      const normalizedMobile =
        mobileDigits.length > 10 && mobileDigits.startsWith("91")
          ? mobileDigits.slice(-10)
          : mobileDigits.slice(0, 10);
      const limitDigits = String(hr.jobPostingLimit ?? 25)
        .replace(/\D/g, "")
        .slice(0, 4);

      setFormData({
        name: hr.name || "",
        email: hr.email || "",
        mobile: normalizedMobile,
        status: hr.status || "Active",
        role: hr.role || "",
        jobPostingLimit: limitDigits || "25",
        portalExpiry: hr.portalExpiry || "",
        password: "",
      });
    }
    setShowPassword(false);
    setError("");
    setEmailError("");
  }, [hr, isOpen]);

  if (!isOpen || !hr) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.mobile.trim()) {
      setError("Please fill in all required fields.");
      return;
    }

    const normalizedEmail = normalizeEmail(formData.email);
    if (!isValidManagedHrEmail(normalizedEmail)) {
      const invalidEmailMsg = "Please enter a valid email address.";
      setEmailError(invalidEmailMsg);
      setError(invalidEmailMsg);
      toast.error(invalidEmailMsg);
      emailInputRef.current?.focus();
      return;
    }

    if (!/^\d{10}$/.test(formData.mobile.trim())) {
      setError("Mobile number must be a valid 10-digit number.");
      return;
    }

    const postingLimitNum = Number(formData.jobPostingLimit);
    if (
      !Number.isInteger(postingLimitNum) ||
      postingLimitNum < 1 ||
      postingLimitNum > 9999
    ) {
      setError("Job posting limit must be a whole number between 1 and 9999.");
      return;
    }

    const trimmedPassword = (formData.password || "").trim();
    if (trimmedPassword && trimmedPassword.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }

    const updatedRecord = {
      ...hr,
      name: formData.name.trim(),
      email: normalizedEmail,
      mobile: formData.mobile.trim(),
      status: formData.status,
      role: formData.role.trim(),
      jobPostingLimit: Number(formData.jobPostingLimit),
      portalExpiry: formData.portalExpiry,
      ...(trimmedPassword ? { password: trimmedPassword } : {}),
    };

    const result = onSave(updatedRecord);
    if (result && typeof result.then === "function") {
      try {
        await result;
        onClose();
      } catch (err) {
        setError(err?.message || "Failed to update HR account. Please try again.");
      }
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/30 backdrop-blur-xs animate-in fade-in duration-200">
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 font-['Inter',sans-serif]"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between">
          <div>
            <h3 className="text-xl font-semibold text-slate-800 tracking-tight">
              Edit HR Account
            </h3>
            <p className="text-xs text-slate-400 font-normal mt-0.5">
              Update account details, access and posting limits.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-600 font-normal">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* HR Full Name */}
            <div>
              <label
                htmlFor="edit-hr-name"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                HR Full Name
              </label>
              <input
                id="edit-hr-name"
                type="text"
                required
                value={formData.name}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Rahul Verma"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
            </div>

            {/* Work Email */}
            <div>
              <label
                htmlFor="edit-hr-email"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Work Email
              </label>
              <input
                ref={emailInputRef}
                id="edit-hr-email"
                type="email"
                required
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={emailError ? "true" : "false"}
                aria-describedby={emailError ? "edit-hr-email-error" : undefined}
                value={formData.email}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setFormData((p) => ({ ...p, email: nextVal }));
                  if (emailError && (!nextVal.trim() || isValidManagedHrEmail(nextVal))) {
                    setEmailError("");
                    if (error === "Please enter a valid email address.") {
                      setError("");
                    }
                  }
                }}
                onBlur={(e) => {
                  const raw = e.target.value;
                  if (raw.trim() && !isValidManagedHrEmail(raw)) {
                    setEmailError("Please enter a valid email address.");
                  } else {
                    setEmailError("");
                  }
                }}
                placeholder="rahul.verma@hireshala.in"
                className={`w-full h-11 px-3.5 rounded-lg border text-xs text-slate-700 font-normal outline-none transition-all ${
                  emailError
                    ? "border-rose-400 focus:border-rose-500 focus:ring-1 focus:ring-rose-500/20"
                    : "border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15"
                }`}
              />
              {emailError && (
                <p id="edit-hr-email-error" className="text-[11px] text-rose-600 mt-1.5">
                  {emailError}
                </p>
              )}
            </div>

            {/* Mobile No. */}
            <div>
              <label
                htmlFor="edit-hr-mobile"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Mobile No.
              </label>
              <input
                id="edit-hr-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={formData.mobile}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                  setFormData((p) => ({ ...p, mobile: digits }));
                }}
                placeholder="9812345670"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
            </div>

            {/* Account Status */}
            <div>
              <label
                htmlFor="edit-hr-status"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Account Status
              </label>
              <select
                id="edit-hr-status"
                value={formData.status}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, status: e.target.value }))
                }
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] transition-all bg-white cursor-pointer"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            {/* Role / Designation */}
            <div>
              <label
                htmlFor="edit-hr-role"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Role / Designation
              </label>
              <input
                id="edit-hr-role"
                type="text"
                value={formData.role}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, role: e.target.value }))
                }
                placeholder="Talent Acquisition HR"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
            </div>

            {/* Job Posting Limit */}
            <div>
              <label
                htmlFor="edit-hr-job-limit"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                Job Posting Limit
              </label>
              <input
                id="edit-hr-job-limit"
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={formData.jobPostingLimit}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                  setFormData((p) => ({
                    ...p,
                    jobPostingLimit: digits,
                  }));
                }}
                placeholder="20"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
              />
            </div>

            {/* Portal Expiry Date - Selectable */}
            <div>
              <label htmlFor="portal-expiry" className="text-xs font-normal text-slate-600 block mb-1.5">
                Portal Expiry Date
              </label>
              <ExpiryDatePicker
                id="portal-expiry"
                placement="top"
                value={formData.portalExpiry}
                onChange={(date) =>
                  setFormData((p) => ({ ...p, portalExpiry: date }))
                }
              />
            </div>

            {/* New Password (Optional) */}
            <div>
              <label
                htmlFor="edit-hr-password"
                className="text-xs font-normal text-slate-600 block mb-1.5"
              >
                New Password <span className="text-slate-400">(Optional)</span>
              </label>
              <div className="relative">
                <input
                  id="edit-hr-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, password: e.target.value }))
                  }
                  placeholder="Leave blank to keep current password"
                  className="w-full h-11 pl-3.5 pr-10 rounded-lg border border-slate-200 text-xs text-slate-700 font-normal outline-none hover:border-slate-300 focus:border-[#005DF6] focus:ring-1 focus:ring-[#005DF6]/15 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Min 6 characters. Updating signs out active HR sessions.
              </p>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-2.5">
            {onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(hr);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-normal text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100/80 border border-rose-200/80 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Account</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg border border-slate-200 text-xs font-normal text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-lg bg-[#005DF6] hover:bg-[#004ECC] text-white text-xs font-normal shadow-xs transition-all cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
});

export default EditHrModal;

