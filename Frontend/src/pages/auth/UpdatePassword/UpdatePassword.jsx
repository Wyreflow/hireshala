import { useState } from "react";
import { ShieldCheck, X, Eye, EyeOff, Loader2 } from "lucide-react";
import { changePassword } from "../../../services/candidate/candidate-auth/candidate-change";

// (ye ForgotPassword.jsx file jo tumne share ki thi, wahi component hai)
import ForgotPassword from "./SettingForgotPassword";
import PasswordRulesList from "../components/PasswordRulesList";
import { validateStrictPassword as validatePassword } from "../utils/passwordValidation";
const inputClass =
  "w-full h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-[31px] pr-11 text-[15px] font-semibold leading-6 text-slate-700 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400";
const labelClass = "mb-[7px] block text-[15px] font-semibold leading-6 text-[#434655]";



// Reusable labeled password input with show/hide eye toggle
const PasswordField = ({ label, value, onChange, placeholder, extra, showChecklist }) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div>
      <label className={labelClass}>{label}</label>
      <div className="relative">
        <input
          type={showPassword ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={inputClass}
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#98A2B3] hover:text-[#101828] cursor-pointer"
        >
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {extra && <div className="mt-0 flex justify-end">{extra}</div>}
      {showChecklist && <PasswordRulesList password={value} />}
    </div>
  );
};

/**
 * UpdatePassword modal
 * Props: isOpen, onClose, onSubmit({currentPassword,newPassword}), onForgotPassword
 */
const UpdatePassword = ({
  isOpen,
  onClose,
  onSubmit,
  onForgotPassword,
  isGoogleAccount = false,
  portal,
}) => {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  if (isGoogleAccount) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div
          className="flex flex-col justify-between bg-white p-[30px] shadow-xl"
          style={{ width: 520, maxWidth: "100%", borderRadius: 15 }}
        >
          <div className="mb-4 flex items-start justify-between">
            <div className="flex items-center gap-[15px]">
              <div className="flex h-6 w-6 items-center justify-center">
                <ShieldCheck style={{ width: 24, height: 24 }} strokeWidth={2} color="rgba(0,29,84,1)" />
              </div>
              <h2 className="text-[20px] font-bold leading-6 text-[#001D54]">PASSWORD MANAGED BY GOOGLE</h2>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600 cursor-pointer">
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="text-sm leading-6 text-slate-600 mb-6">
            Password reset and updates are unavailable because this account uses Google Sign-In and does not have a local password. Please log in using Continue with Google or manage your password in your Google Account.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              style={{ width: 150, height: 44, borderRadius: 10 }}
              className="border border-[#001D54] bg-white text-[13px] font-semibold text-[#001D54] cursor-pointer"
            >
              CLOSE
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Forgot Password modal takes over the screen (same as Image 1)
  if (showForgotPassword) {
    return (
      <ForgotPassword
        portal={portal}
        onClose={() => {
          setShowForgotPassword(false);
          onForgotPassword?.(); // still notify parent if it wants to know/track this
        }}
      />
    );
  }

  const handleForgotPasswordClick = () => {
    setShowForgotPassword(true);
  };

  const handleSubmit = async (e) => {
  e.preventDefault();
  setError("");

  if (!currentPassword || !newPassword || !confirmPassword) {
    setError("Please fill in all fields.");
    return;
  }

  const passwordValidationError = validatePassword(newPassword);

  if (passwordValidationError) {
    setError(passwordValidationError);
    return;
  }

  if (newPassword === currentPassword) {
    setError("New password cannot be the same as the previous password");
    return;
  }

  if (newPassword !== confirmPassword) {
    setError("New password and confirm password do not match.");
    return;
  }

  setIsSubmitting(true);
  try {
    const response = await changePassword({
      currentPassword,
      newPassword,
      confirmPassword,
    });

    console.log("Change password response:", response);

    if (!response.success) {
      setError(
        response.message ||
        "Failed to update password. Please try again."
      );
      return;
    }

    onSubmit?.({
      currentPassword,
      newPassword,
    });

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");

    onClose();

  } catch (error) {
    console.error("Change password failed:", error);

    setError(
      error.response?.data?.message ||
      "Failed to update password. Please try again."
    );
  } finally {
    setIsSubmitting(false);
  }
};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className="flex flex-col bg-white p-[30px] shadow-xl"
        style={{ width: 683, minHeight: 416, maxWidth: "100%", borderRadius: 15 }}
      >
        {/* Header */}
        <div className="mb-6 flex items-start justify-between">
          <div className="flex items-center gap-[15px]">
            <div className="flex h-6 w-6 items-center justify-center">
              <ShieldCheck style={{ width: 24, height: 24 }} strokeWidth={2} color="rgba(0,29,84,1)" />
            </div>
            <h2 className="text-[20px] font-bold leading-6 text-[#001D54]">UPDATE PASSWORD</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col justify-between">
          <div className="space-y-1">
            <PasswordField
              label="CURRENT PASSWORD"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="********"
              extra={
                <div className="mt-0 flex justify-end">
                  <button
                    type="button"
                    onClick={handleForgotPasswordClick}
                    style={{
                      width: 113,
                      height: 10,
                      fontFamily: "Inter, sans-serif",
                      fontWeight: 600,
                      fontSize: 13,
                      lineHeight: "24px",
                      letterSpacing: 0,
                      color: "rgba(0, 95, 249, 1)",
                      textAlign: "right",
                      verticalAlign: "middle",
                    }}
                    className="hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
              }
            />
            <PasswordField
              label="NEW PASSWORD"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              showChecklist
            />
            <PasswordField
              label="CONFIRM NEW PASSWORD"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm password"
            />
            {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
          </div>

          {/* Buttons */}
          <div className="flex justify-end gap-[15px] pt-4">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              style={{ width: 150, height: 44, borderRadius: 10 }}
              className="border border-[#001D54] bg-white text-[13px] font-semibold text-[#001D54] cursor-pointer disabled:opacity-50"
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                minWidth: 140,
                height: 44,
                borderRadius: 10,
                background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
              }}
              className="text-[13px] font-semibold text-white px-4 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed transition-all"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={16} className="animate-spin text-white shrink-0" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Password</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default UpdatePassword;