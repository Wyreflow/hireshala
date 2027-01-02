import { useRef, useState } from "react";
import { X, ChevronDown, Loader2, CheckCircle2, AlertCircle, Calendar } from "lucide-react";
import {
  ADMIN_ACCOUNT_EMAIL_MAX_LENGTH,
  ADMIN_ACCOUNT_NAME_MAX_LENGTH,
  STRONG_PASSWORD_MAX_LENGTH,
  getStrongPasswordChecklist,
  isAllowedExpiryPaste,
  normalizeEmail,
  validateAdminAccountEmail,
  validateAdminAccountFullName,
  validateConfirmPassword,
  validateManagerExpiryDate,
  validateStrongPassword,
} from "../../../../utils/helper/validation";

const getTomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
};

const validateExpiry = (value) => {
  const check = validateManagerExpiryDate(value);
  if (check.valid && value && value < getTomorrow()) {
    return { valid: false, message: "Expiry date must be a future date." };
  }
  return check;
};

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
  const [expiryError, setExpiryError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nameInputRef = useRef(null);
  const emailInputRef = useRef(null);
  const expiryInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const confirmPasswordInputRef = useRef(null);

  if (!isOpen) return null;

  const passwordChecks = getStrongPasswordChecklist(formData.password);
  const isPasswordFulfilled = passwordChecks.isValid;
  const showPasswordErrorStyle =
    !isPasswordFulfilled &&
    (passwordTouched || submitAttempted || formData.password.length > 0 || Boolean(fieldErrors.password));

  const updateFieldError = (field, message) => {
    setFieldErrors((prev) => ({ ...prev, [field]: message }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitAttempted(true);

    const nameErr = validateAdminAccountFullName(formData.name);
    const emailErr = validateAdminAccountEmail(formData.email);
    const passwordErr = validateStrongPassword(formData.password);
    const confirmPasswordErr = validateConfirmPassword(
      formData.password,
      formData.confirmPassword
    );

    setFieldErrors({
      name: nameErr,
      email: emailErr,
      password: passwordErr,
      confirmPassword: confirmPasswordErr,
    });

    if (nameErr) {
      setError(nameErr);
      nameInputRef.current?.focus();
      return;
    }

    if (emailErr) {
      setError(emailErr);
      emailInputRef.current?.focus();
      return;
    }

    if (!formData.mobile.trim()) {
      setError("Please fill out all required fields.");
      return;
    }

    if (passwordErr) {
      setPasswordTouched(true);
      setError(passwordErr);
      passwordInputRef.current?.focus();
      return;
    }

    if (confirmPasswordErr) {
      setError(confirmPasswordErr);
      confirmPasswordInputRef.current?.focus();
      return;
    }

    if (expiryInputRef.current?.validity?.badInput) {
      const msg = "Please enter a complete expiry date with a 4-digit year.";
      setExpiryError(msg);
      setError(msg);
      expiryInputRef.current?.focus();
      return;
    }

    if (formData.expiryDate) {
      const expiryCheck = validateExpiry(formData.expiryDate);
      if (!expiryCheck.valid) {
        setExpiryError(expiryCheck.message);
        setError(expiryCheck.message);
        expiryInputRef.current?.focus();
        return;
      }
    }

    try {
      setIsSubmitting(true);
      await onAddManager({
        fullName: formData.name.trim(),
        name: formData.name.trim(),
        email: normalizeEmail(formData.email),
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
      setFieldErrors({ name: "", email: "", password: "", confirmPassword: "" });
      setExpiryError("");
      setPasswordTouched(false);
      setSubmitAttempted(false);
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
        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-4">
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
                ref={nameInputRef}
                id="add-mgr-name"
                type="text"
                required
                maxLength={ADMIN_ACCOUNT_NAME_MAX_LENGTH}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.name ? "true" : "false"}
                aria-describedby={fieldErrors.name ? "add-mgr-name-error" : undefined}
                placeholder="e.g. Vikram Sharma"
                value={formData.name}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setFormData((prev) => ({ ...prev, name: nextVal }));
                  if (fieldErrors.name) {
                    updateFieldError("name", validateAdminAccountFullName(nextVal));
                  }
                  if (error) setError("");
                }}
                onBlur={(e) => {
                  const raw = e.target.value;
                  if (raw.trim() || fieldErrors.name) {
                    updateFieldError("name", validateAdminAccountFullName(raw));
                  }
                }}
                className={`w-full h-10 px-3.5 text-xs sm:text-sm border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 transition-all disabled:bg-slate-50 ${
                  fieldErrors.name
                    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.name && (
                <p id="add-mgr-name-error" className="text-[11px] text-rose-600 mt-1">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            {/* Email ID */}
            <div>
              <label htmlFor="add-mgr-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email ID <span className="text-slate-500">*</span>
              </label>
              <input
                ref={emailInputRef}
                id="add-mgr-email"
                type="email"
                required
                maxLength={ADMIN_ACCOUNT_EMAIL_MAX_LENGTH}
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={isSubmitting}
                aria-invalid={fieldErrors.email ? "true" : "false"}
                aria-describedby={fieldErrors.email ? "add-mgr-email-error" : undefined}
                placeholder="e.g. vikram@hireshala.com"
                value={formData.email}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setFormData((prev) => ({ ...prev, email: nextVal }));
                  if (fieldErrors.email) {
                    updateFieldError("email", validateAdminAccountEmail(nextVal));
                  }
                  if (error) setError("");
                }}
                onBlur={(e) => {
                  const raw = e.target.value;
                  if (raw.trim() || fieldErrors.email) {
                    updateFieldError("email", validateAdminAccountEmail(raw));
                  }
                }}
                className={`w-full h-10 px-3.5 text-xs sm:text-sm border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 transition-all disabled:bg-slate-50 ${
                  fieldErrors.email
                    ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                    : "border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                }`}
              />
              {fieldErrors.email && (
                <p id="add-mgr-email-error" className="text-[11px] text-rose-600 mt-1">
                  {fieldErrors.email}
                </p>
              )}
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
                  setFormData((prev) => ({ ...prev, mobile: cleaned }));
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
                  onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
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
              <div className="relative">
                <input
                  ref={passwordInputRef}
                  id="add-mgr-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={STRONG_PASSWORD_MAX_LENGTH}
                  required
                  disabled={isSubmitting}
                  aria-invalid={showPasswordErrorStyle ? "true" : "false"}
                  aria-describedby="add-mgr-password-requirement"
                  placeholder="Create strong password"
                  value={formData.password}
                  onChange={(e) => {
                    const nextPassword = e.target.value;
                    setFormData((prev) => ({ ...prev, password: nextPassword }));
                    setPasswordTouched(true);
                    if (fieldErrors.password) {
                      updateFieldError("password", validateStrongPassword(nextPassword));
                    }
                    if (formData.confirmPassword || fieldErrors.confirmPassword) {
                      updateFieldError(
                        "confirmPassword",
                        validateConfirmPassword(nextPassword, formData.confirmPassword)
                      );
                    }
                    if (error) setError("");
                  }}
                  onBlur={() => {
                    setPasswordTouched(true);
                    if (formData.password || fieldErrors.password) {
                      updateFieldError("password", validateStrongPassword(formData.password));
                    }
                  }}
                  className={`w-full h-10 pl-3.5 pr-14 text-xs sm:text-sm border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 transition-all disabled:bg-slate-50 ${
                    showPasswordErrorStyle
                      ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                      : "border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                  }`}
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="add-mgr-password-error" className="text-[11px] text-rose-600 mt-1">
                  {fieldErrors.password}
                </p>
              )}
              <div
                id="add-mgr-password-requirement"
                data-testid="password-requirement-indicator"
                data-status={isPasswordFulfilled ? "fulfilled" : "incomplete"}
                aria-live="polite"
                className="mt-1.5"
              >
                <p
                  className={`flex items-center gap-1.5 text-[11px] font-medium transition-colors ${
                    isPasswordFulfilled
                      ? "text-emerald-600"
                      : showPasswordErrorStyle
                        ? "text-rose-600"
                        : "text-slate-500"
                  }`}
                >
                  {isPasswordFulfilled ? (
                    <CheckCircle2 size={13} className="shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle size={13} className="shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isPasswordFulfilled
                      ? "Strong password requirements fulfilled."
                      : "Must be 8–128 chars with upper, lower, digit & special char."}
                  </span>
                </p>
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label htmlFor="add-mgr-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Confirm Password <span className="text-slate-500">*</span>
              </label>
              <div className="relative">
                <input
                  ref={confirmPasswordInputRef}
                  id="add-mgr-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={STRONG_PASSWORD_MAX_LENGTH}
                  required
                  disabled={isSubmitting}
                  aria-invalid={fieldErrors.confirmPassword ? "true" : "false"}
                  aria-describedby={
                    fieldErrors.confirmPassword ? "add-mgr-confirm-password-error" : undefined
                  }
                  placeholder="Re-enter password"
                  value={formData.confirmPassword}
                  onChange={(e) => {
                    const nextConfirm = e.target.value;
                    setFormData((prev) => ({ ...prev, confirmPassword: nextConfirm }));
                    if (nextConfirm || fieldErrors.confirmPassword) {
                      updateFieldError(
                        "confirmPassword",
                        validateConfirmPassword(formData.password, nextConfirm)
                      );
                    }
                    if (error) setError("");
                  }}
                  onBlur={() => {
                    if (formData.confirmPassword || fieldErrors.confirmPassword) {
                      updateFieldError(
                        "confirmPassword",
                        validateConfirmPassword(formData.password, formData.confirmPassword)
                      );
                    }
                  }}
                  className={`w-full h-10 pl-3.5 pr-14 text-xs sm:text-sm border rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 transition-all disabled:bg-slate-50 ${
                    fieldErrors.confirmPassword
                      ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                      : "border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                  }`}
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p id="add-mgr-confirm-password-error" className="text-[11px] text-rose-600 mt-1">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>

            {/* Expiry Date (Optional) */}
            <div className="sm:col-span-2">
              <label htmlFor="add-mgr-expiry" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Expiry Date (Optional)
              </label>
              <div className="relative">
                <input
                  ref={expiryInputRef}
                  id="add-mgr-expiry"
                  type="date"
                  min={getTomorrow()}
                  max="9999-12-31"
                  disabled={isSubmitting}
                  aria-invalid={expiryError ? "true" : "false"}
                  aria-describedby={expiryError ? "add-mgr-expiry-error" : undefined}
                  value={formData.expiryDate}
                  onKeyDown={(e) => {
                    if (
                      e.key.length === 1 &&
                      !e.ctrlKey &&
                      !e.metaKey &&
                      !e.altKey &&
                      !/[\d\-/]/.test(e.key)
                    ) {
                      e.preventDefault();
                    }
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData?.getData("text") ?? "";
                    if (!isAllowedExpiryPaste(pasted)) {
                      e.preventDefault();
                      setExpiryError(
                        "Please enter a valid expiry date with a 4-digit year (YYYY-MM-DD)."
                      );
                    }
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    const badInput = Boolean(e.target.validity?.badInput);
                    setFormData((prev) => ({ ...prev, expiryDate: nextVal }));
                    if (nextVal) {
                      const check = validateExpiry(nextVal);
                      setExpiryError(check.valid ? "" : check.message);
                    } else if (!badInput) {
                      setExpiryError("");
                    }
                    if (error) setError("");
                  }}
                  onBlur={(e) => {
                    if (e.target.validity?.badInput) {
                      setExpiryError(
                        "Please enter a complete expiry date with a 4-digit year."
                      );
                    } else if (formData.expiryDate) {
                      const check = validateExpiry(formData.expiryDate);
                      setExpiryError(check.valid ? "" : check.message);
                    } else {
                      setExpiryError("");
                    }
                  }}
                  className={`w-full h-10 pl-3.5 pr-10 text-xs sm:text-sm border rounded-xl text-slate-700 focus:outline-none focus:ring-1 transition-all cursor-pointer disabled:bg-slate-50 ${
                    expiryError
                      ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                      : "border-slate-200 focus:border-blue-500 focus:ring-blue-500"
                  }`}
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    if (expiryInputRef.current?.showPicker) {
                      expiryInputRef.current.showPicker();
                    } else {
                      expiryInputRef.current?.focus();
                    }
                  }}
                  aria-label="Open calendar"
                  title="Open calendar"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Calendar className="w-4 h-4" />
                </button>
              </div>
              {expiryError && (
                <p id="add-mgr-expiry-error" role="alert" className="text-[11.5px] text-rose-600 mt-1">
                  {expiryError}
                </p>
              )}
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
