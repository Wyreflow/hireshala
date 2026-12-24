
import { X, Mail, Eye, EyeOff } from "lucide-react";
import PasswordRulesList from "./PasswordRulesList";
import {
  formatTime,
  validatePassword,
  OTP_LENGTH,
} from "./useForgotPasswordForm";

export function IllustrationPanel({
  illustrationBg,
  useGradientLeft,
  illustrationSrc,
}) {
  return (
    <div
      className="hidden md:flex w-[35%] shrink-0 items-center justify-center overflow-hidden"
      style={{ background: illustrationBg }}
    >
      {useGradientLeft ? (
        <div className="relative w-full h-full bg-gradient-to-b from-[#163E99] to-[#0248C1]">
          <img
            src={illustrationSrc}
            alt="Forgot Password"
            className="object-contain absolute w-[290px] h-[250px] top-[95px] left-[10px]" loading="lazy" decoding="async" />
        </div>
      ) : (
        <div className="w-[320px] h-[535px] rounded-[10px] overflow-hidden">
          <img
            src={illustrationSrc}
            alt="Forgot Password"
            className="w-full h-full object-contain mx-auto block" loading="lazy" decoding="async" />
        </div>
      )}
    </div>
  );
}

export function EmailInputSection({ form }) {
  const handleEmailChange = (e) => {
    form.setEmail(e.target.value);
    if (form.emailError) form.setEmailError("");
  };

  return (
    <div>
      <label
        htmlFor="email"
        className="flex items-center gap-2 text-[15px] font-semibold uppercase text-[#667085] mb-2 font-inter"
      >
        <Mail
          width={22}
          height={22}
          strokeWidth={2}
          color="rgba(156, 159, 167, 1)"
        />
        Registered Email Address
      </label>

      <div className="flex items-center justify-between gap-[10px] sm:gap-[27px]">
        <input
          id="email"
          type="email"
          placeholder="Enter your registered email address"
          value={form.email}
          onChange={handleEmailChange}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !form.otpSent) {
              e.preventDefault();
              form.handleSendOtp();
            }
          }}
          disabled={form.otpSent}
          className={`flex-1 min-w-0 h-[46px] rounded-[12px] bg-[#EEF4F9] px-[15px] text-[13px] font-semibold text-[#101828] outline-none focus:ring-2 focus:ring-[#155EEF]/20 focus:border-[#155EEF] disabled:opacity-70 transition w-full sm:max-w-[271px] border ${
            form.emailError ? "border-[#D92D20]" : "border-[#ECDFDF]"
          }`}
        />

        <button
          type="button"
          onClick={form.handleSendOtp}
          disabled={
            !form.email ||
            form.otpSent ||
            form.isSendingOtp
          }
          className="shrink-0 h-[44px] rounded-[10px] bg-gradient-to-b from-[#003996] to-[#005DF6] text-white font-semibold text-[12px] sm:text-[13px] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition w-[100px] sm:w-[128px]"
        >
          {form.isSendingOtp ? "Sending..." : "Send Otp"}
        </button>
      </div>

      {form.emailError && (
        <p className="mt-1.5 text-[#D92D20] text-xs font-medium">
          {form.emailError}
        </p>
      )}
    </div>
  );
}

export function OtpInputSection({ form }) {
  const isResendDisabled =
    form.resendSecondsLeft > 0 || form.isSendingOtp;

  const resendText =
    form.isSendingOtp && form.resendSecondsLeft === 0
      ? "Sending..."
      : form.resendSecondsLeft > 0
        ? `Resend OTP In ${formatTime(form.resendSecondsLeft)} min`
        : "Resend OTP";

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-2">
        <label
          htmlFor="otp-0"
          className="uppercase text-[#667085] font-semibold text-[12px] font-inter"
        >
          Enter OTP
        </label>

        {!form.emailVerified && (
          <button
            type="button"
            onClick={
              isResendDisabled
                ? undefined
                : form.handleResendOtp
            }
            disabled={isResendDisabled}
            className="whitespace-nowrap text-xs font-semibold text-[#001D54] cursor-pointer bg-transparent border-none p-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {resendText}
          </button>
        )}
      </div>

      {form.showOtpPopup && (
        <div className="absolute z-20 rounded-[14px] shadow-lg top-0 left-0 w-full bg-[#E3E6FB] p-5">
          <button
            type="button"
            onClick={() => form.setShowOtpPopup(false)}
            aria-label="Close"
            className="absolute right-4 top-4 text-slate-500 hover:text-slate-700"
          >
            <X className="h-[18px] w-[18px]" />
          </button>

          <p className="pr-6 text-[15px] font-medium leading-[22px] text-[#101828]">
            We&apos;ve sent a {OTP_LENGTH}-digit verification code to{" "}
            {form.email || "your registered e-mail id"}
          </p>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex gap-2 sm:gap-3">
          {form.otp.map((digit, index) => (
            <input
              key={index}
              id={`otp-${index}`}
              ref={(el) => (form.otpRefs.current[index] = el)}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) =>
                form.handleOtpChange(index, e.target.value)
              }
              onKeyDown={(e) =>
                form.handleOtpKeyDown(index, e)
              }
              onFocus={(e) => e.target.select()}
              onPaste={(e) => {
                e.preventDefault();
                const pastedData =
                  e.clipboardData.getData("text");

                form.handleOtpPaste(index, pastedData);
              }}
              disabled={form.emailVerified}
              autoComplete={index === 0 ? "one-time-code" : "off"}
              className="w-[35px] sm:w-[44px] h-[40px] sm:h-[44px] rounded-[8px] bg-[#D9D9D9] text-center text-base sm:text-lg font-semibold text-[#101828] outline-none focus:ring-2 focus:ring-[#155EEF]/30 disabled:opacity-100 transition"
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => form.handleVerifyEmail()}
          disabled={
            form.emailVerified ||
            form.isVerifyingOtp
          }
          className="h-[40px] sm:h-[44px] rounded-[10px] bg-gradient-to-b from-[#003996] to-[#005DF6] text-white font-semibold text-[11px] sm:text-[13px] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition whitespace-nowrap w-[100px] sm:w-[128px]"
        >
          {form.isVerifyingOtp
            ? "Verifying..."
            : form.emailVerified
              ? "Verified ✓"
              : "Verify E-mail Id"}
        </button>
      </div>
    </div>
  );
}

function PasswordInputField({
  id,
  label,
  value,
  onChange,
  showPassword,
  onToggleShow,
  isError,
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="block uppercase text-[#667085] mb-2 font-semibold text-[12px] font-inter"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={showPassword ? "text" : "password"}
          placeholder="Minimum 8 characters"
          value={value}
          onChange={onChange}
          className={`w-full h-12 px-4 pr-11 rounded-xl bg-[#F2F4F7] text-[#101828] placeholder:text-[#98A2B3] outline-none focus:ring-2 focus:ring-[#155EEF]/20 focus:border-[#155EEF] disabled:opacity-70 transition border ${
            isError
              ? "border-[#D92D20]"
              : "border-transparent"
          }`}
        />

        <button
          type="button"
          onClick={onToggleShow}
          aria-label={
            showPassword
              ? "Hide password"
              : "Show password"
          }
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#98A2B3] hover:text-[#101828] cursor-pointer p-1"
        >
          {showPassword ? (
            <EyeOff size={18} />
          ) : (
            <Eye size={18} />
          )}
        </button>
      </div>
    </div>
  );
}

export function NewPasswordInputSection({ form }) {
  const isInvalid = Boolean(
    (form.newPassword &&
      validatePassword(form.newPassword) !== "") ||
      (form.passwordError &&
        form.passwordError !== "Passwords do not match"),
  );

  return (
    <div>
      <PasswordInputField
        id="new-password"
        label="New Password"
        value={form.newPassword}
        onChange={(e) => {
          form.setNewPassword(e.target.value);

          if (form.passwordError) {
            form.setPasswordError("");
          }
        }}
        showPassword={form.showNewPassword}
        onToggleShow={() =>
          form.setShowNewPassword((prev) => !prev)
        }
        isError={isInvalid}
      />

      <PasswordRulesList password={form.newPassword} />
    </div>
  );
}

export function ConfirmPasswordInputSection({ form }) {
  const isMismatch = Boolean(
    form.confirmPassword &&
      form.confirmPassword !== form.newPassword
  );

  const displayError =
    form.passwordError ||
    (isMismatch ? "Passwords do not match" : "");

  return (
    <div>
      <PasswordInputField
        id="confirm-password"
        label="Confirm New Password"
        value={form.confirmPassword}
        onChange={(e) => {
          form.setConfirmPassword(e.target.value);

          if (form.passwordError) {
            form.setPasswordError("");
          }
        }}
        showPassword={form.showConfirmPassword}
        onToggleShow={() =>
          form.setShowConfirmPassword((prev) => !prev)
        }
        isError={Boolean(displayError)}
      />

      {displayError && (
        <p className="mt-1.5 text-[#D92D20] text-xs font-medium">
          {displayError}
        </p>
      )}
    </div>
  );
}

export function FormActionButtons({
  form,
  showPopupOnSend,
  onClose,
}) {
  const isSubmitDisabled = showPopupOnSend
    ? !form.canUpdate || form.isLoading
    : !form.canUpdate || form.isUpdatingPassword;

  return (
    <div className="flex justify-between sm:justify-end gap-2 sm:gap-3 pt-2">
      <button
        type="button"
        onClick={onClose}
        disabled={form.isUpdatingPassword}
        className="flex-1 sm:flex-none h-[44px] sm:w-[150px] rounded-[10px] border border-[#001D54] bg-transparent text-[#001D54] font-bold text-[13px] sm:text-[14px] hover:bg-[#F2F4F7] cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Cancel
      </button>

      <button
        type="submit"
        disabled={isSubmitDisabled}
        className="flex-1 sm:flex-none h-[44px] sm:w-[129px] rounded-[10px] bg-gradient-to-b from-[#003996] to-[#005DF6] text-white font-semibold text-[13px] hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition"
      >
        {form.isUpdatingPassword
          ? "Updating..."
          : "Update Password"}
      </button>
    </div>
  );
}