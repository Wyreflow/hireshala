import { useState, useEffect } from "react";
import { ShieldCheck, X, Loader2 } from "lucide-react";
import OtpInputGroup from "../components/OtpInputGroup";
import { useOtp } from "../hooks/useOtp";
import { isValidEmailSyntax } from "../../../utils/helper/validation";

// Only these domain endings are accepted. Any provider is fine
// (gmail, yahoo, a company domain) as long as it ends in one of these.
// A Set rather than an array — .has() is a direct lookup instead of a scan.
const ALLOWED_TLDS = new Set(["com", "in"]);

const inputClass =
  "w-full h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-[31px] text-[15px] font-semibold leading-6 text-slate-700 placeholder-slate-400 outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400";
const labelClass = "mb-[7px] block text-[15px] font-semibold leading-6 text-[#434655]";

const CurrentOtpButtonContent = ({
  isSendingOtp,
  otpVerified,
  sendOtpButtonText,
}) => {
  if (isSendingOtp) {
    return (
      <>
        <Loader2 size={16} className="animate-spin text-white shrink-0" />
        <span>Sending...</span>
      </>
    );
  }

  if (otpVerified) return <span>Verified ✓</span>;
  return <span>{sendOtpButtonText}</span>;
};

const NewOtpButtonContent = ({ isVerifyingNewOtp, newOtpVerified }) => {
  if (isVerifyingNewOtp) {
    return (
      <span className="inline-flex items-center gap-2">
        <Loader2 size={16} className="animate-spin" />
        Verifying...
      </span>
    );
  }

  if (newOtpVerified) return <span>Verified ✓</span>;
  return <span>Verify OTP</span>;
};

const getNewEmailOtpValidationError = ({
  otpVerified,
  isNewEmailValid,
  normalizedNewEmail,
  currentEmail,
}) => {
  if (!otpVerified) {
    return "Please verify your current e-mail id first.";
  }
  if (!isNewEmailValid) {
    return "Please enter a valid e-mail id ending in .com or .in.";
  }
  if (normalizedNewEmail.toLowerCase() === currentEmail.toLowerCase()) {
    return "The new e-mail id must be different from your current e-mail id.";
  }
  return "";
};

const getEmailSubmitValidationError = ({
  otpVerified,
  normalizedNewEmail,
  newEmailTld,
  newOtpVerified,
}) => {
  if (!otpVerified) {
    return "Please verify your current e-mail id first.";
  }
  if (!normalizedNewEmail) {
    return "Please enter your new e-mail id.";
  }
  if (!isValidEmailSyntax(normalizedNewEmail, { maxLength: 100 })) {
    return "Please enter a valid e-mail id.";
  }
  if (!ALLOWED_TLDS.has(newEmailTld)) {
    return "E-mail must end in .com or .in";
  }
  if (!newOtpVerified) {
    return "Please verify the OTP sent to your new e-mail id.";
  }
  return "";
};

const UpdateEmailModal = ({
  onClose,
  onSendOtp,
  onVerifyOtp,
  onSendNewOtp,
  onVerifyNewOtp,
  onSubmit,
  currentUserEmail,
}) => {
  const currentEmail = currentUserEmail || "";
  const [newEmail, setNewEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [newOtpSent, setNewOtpSent] = useState(false);
  const [newOtpVerified, setNewOtpVerified] = useState(false);
  const [newEmailLocked, setNewEmailLocked] = useState(false);
  const [error, setError] = useState("");
  const [showToast, setShowToast] = useState(false);
  const [toastEmail, setToastEmail] = useState("");
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isSendingNewOtp, setIsSendingNewOtp] = useState(false);
  const [isVerifyingNewOtp, setIsVerifyingNewOtp] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    otp,
    setOtp,
    inputRefs,
    resendCountdown: cooldown,
    setResendCountdown,
    handleChange,
    handleKeyDown,
    handlePaste,
    formatTime,
    isComplete: otpComplete,
  } = useOtp({
    length: 6,
    initialExpiry: 0,
    initialResend: 0,
  });

  const {
    otp: newEmailOtp,
    setOtp: setNewEmailOtp,
    inputRefs: newEmailInputRefs,
    resendCountdown: newEmailCooldown,
    setResendCountdown: setNewEmailResendCountdown,
    setOtpExpiry: setNewEmailOtpExpiry,
    handleChange: handleNewEmailOtpChange,
    handleKeyDown: handleNewEmailOtpKeyDown,
    handlePaste: handleNewEmailOtpPaste,
    isComplete: newEmailOtpComplete,
  } = useOtp({
    length: 6,
    initialExpiry: 0,
    initialResend: 0,
  });

  useEffect(() => {
    if (!showToast) return;
    const t = setTimeout(() => setShowToast(false), 1000);
    return () => clearTimeout(t);
  }, [showToast]);

  const normalizedNewEmail = newEmail.trim();
  const newEmailTld = normalizedNewEmail.split("@")[1]?.toLowerCase().split(".").pop();
  const isNewEmailValid =
    isValidEmailSyntax(normalizedNewEmail, { maxLength: 100 }) &&
    ALLOWED_TLDS.has(newEmailTld);
  let sendOtpButtonText = otpSent ? "Resend OTP" : "Send OTP";
  if (cooldown > 0) {
    sendOtpButtonText = `Resend OTP in ${formatTime(cooldown)}`;
  }
  const submitButtonContent = isSubmitting ? (
    <>
      <Loader2 size={16} className="animate-spin text-white shrink-0" />
      <span>UPDATING...</span>
    </>
  ) : (
    <span>UPDATE E-MAIL ID</span>
  );

  const handleSendOtp = async () => {
    setError("");

    if (!currentEmail) {
      setError("Please enter your current e-mail id.");
      return;
    }

    if (cooldown > 0) {
      return;
    }

    setIsSendingOtp(true);
    try {
      await onSendOtp?.(currentEmail);

      setOtp(new Array(6).fill(""));
      setOtpSent(true);
      setResendCountdown(60);
      setToastEmail(currentEmail);
      setShowToast(true);
    } catch (err) {
      console.error("onSendOtp failed:", err);

      setError(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to send OTP."
      );
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleSendNewOtp = async () => {
    setError("");

    const validationError = getNewEmailOtpValidationError({
      otpVerified,
      isNewEmailValid,
      normalizedNewEmail,
      currentEmail,
    });
    if (validationError) {
      setError(validationError);
      return;
    }
    if (newEmailCooldown > 0) {
      return;
    }

    setIsSendingNewOtp(true);
    try {
      await onSendNewOtp?.(normalizedNewEmail);
      setNewEmailOtp(new Array(6).fill(""));
      setNewEmailOtpExpiry(300);
      setNewEmailResendCountdown(60);
      setNewOtpSent(true);
      setNewOtpVerified(false);
      setNewEmailLocked(true);
      setToastEmail(normalizedNewEmail);
      setShowToast(true);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to send OTP to the new e-mail id."
      );
    } finally {
      setIsSendingNewOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError("");
    const otpValue = otp.join("");

    if (otpValue.length < 6) {
      setError("Please enter the complete OTP.");
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const verified = await onVerifyOtp?.({
        email: currentEmail,
        otp: otpValue,
      });

      if (verified) {
        setOtpVerified(true);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "OTP verification failed."
      );
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleVerifyNewOtp = async () => {
    setError("");
    const otpValue = newEmailOtp.join("");

    if (otpValue.length < 6) {
      setError("Please enter the complete OTP for your new e-mail id.");
      return;
    }

    setIsVerifyingNewOtp(true);
    try {
      const verified = await onVerifyNewOtp?.({
        email: normalizedNewEmail,
        otp: otpValue,
      });

      if (!verified) {
        throw new Error("OTP verification failed.");
      }

      setNewOtpVerified(true);
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        "OTP verification failed."
      );
    } finally {
      setIsVerifyingNewOtp(false);
    }
  };

  const handleChangeNewEmail = () => {
    setNewEmailLocked(false);
    setNewOtpSent(false);
    setNewOtpVerified(false);
    setNewEmailOtp(new Array(6).fill(""));
    setNewEmailOtpExpiry(0);
    setNewEmailResendCountdown(0);
    setError("");
  };

  const handleCancel = () => {
    void onClose?.();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const validationError = getEmailSubmitValidationError({
      otpVerified,
      normalizedNewEmail,
      newEmailTld,
      newOtpVerified,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit?.({ currentEmail, newEmail: normalizedNewEmail });
      await onClose?.();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        "Failed to update email."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        className="relative flex flex-col bg-white p-[30px] shadow-xl"
        style={{
          width: 760,
          minHeight: 560,
          maxHeight: "90vh",
          maxWidth: "100%",
          overflowY: "auto",
          borderRadius: 15,
        }}
      >
        {showToast && (
          <div
            className="absolute z-20 rounded-[14px] shadow-lg"
            style={{
              top: 204,
              left: 118,
              width: 430,
              maxWidth: "70%",
              background: "#E3E6FB",
              padding: "20px 22px",
            }}
          >
            <button
              type="button"
              onClick={() => setShowToast(false)}
              aria-label="Close"
              className="absolute right-4 top-4 text-slate-500 hover:text-slate-700"
            >
              <X className="h-[18px] w-[18px]" />
            </button>
            <p className="pr-6 text-[15px] font-medium leading-[22px] text-[#101828]">
              We've sent a 6-digit verification code to {toastEmail || "your e-mail id"}
            </p>
          </div>
        )}

        <div className="mb-6 flex items-start justify-between">
          <div className="flex items-center gap-[15px]">
            <div className="flex h-6 w-6 items-center justify-center">
              <ShieldCheck style={{ width: 24, height: 24 }} strokeWidth={2} color="rgba(0,29,84,1)" />
            </div>
            <h2 className="text-[20px] font-bold leading-6 text-[#001D54]">UPDATE E-MAIL ID</h2>
          </div>
          <button type="button" onClick={handleCancel} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col justify-between">
          <div className="space-y-5">
            <div>
              <label htmlFor="currentEmail" className={labelClass}>CURRENT E-MAIL ID</label>
              <div className="flex items-center gap-[15px]">
                <input
                  id="currentEmail"
                  type="email"
                  value={currentEmail}
                  readOnly
                  placeholder="Enter your current e-mail id"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={cooldown > 0 || isSendingOtp || otpVerified}
                  style={{
                    minWidth: 129,
                    height: 46,
                    borderRadius: 10,
                    background:
                      cooldown > 0 || isSendingOtp || otpVerified
                        ? "#CBD5E1"
                        : "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
                  }}
                  className="shrink-0 px-3 text-[14px] font-semibold text-white flex items-center justify-center gap-1.5 transition disabled:cursor-not-allowed disabled:opacity-75"
                >
                  <CurrentOtpButtonContent
                    isSendingOtp={isSendingOtp}
                    otpVerified={otpVerified}
                    sendOtpButtonText={sendOtpButtonText}
                  />
                </button>
              </div>
            </div>

            {/* The OTP is six separate inputs, so a single htmlFor can't cover it.
                fieldset + legend is the native way to label a set of controls.
                border-0 p-0 m-0 strips the browser's default fieldset chrome. */}
            {!otpVerified && (
              <fieldset className="border-0 p-0 m-0">
                <legend className={labelClass}>ENTER OTP</legend>
                <div
                  style={{
                    width: 624,
                    height: 44,
                    maxWidth: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 151,
                  }}
                >
                  <OtpInputGroup
                    otp={otp}
                    inputRefs={inputRefs}
                    disabled={!otpSent}
                    handleChange={handleChange}
                    handleKeyDown={handleKeyDown}
                    handlePaste={handlePaste}
                    containerClassName="flex gap-3"
                    inputClassName="w-[44px] h-[44px] rounded-[8px] border border-black text-center text-lg font-semibold outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                  <div className="relative shrink-0" style={{ height: 44 }}>
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={!otpSent || !otpComplete || otpVerified || isVerifyingOtp}
                      style={{
                        minWidth: 160,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
                      }}
                      className="text-[14px] font-semibold text-white px-3 flex items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer transition"
                    >
                      {isVerifyingOtp ? (
                        <>
                          <Loader2 size={16} className="animate-spin text-white shrink-0" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        "Verify E-mail Id"
                      )}
                    </button>
                  </div>
                </div>
              </fieldset>
            )}

            {otpVerified && (
              <p className="text-sm font-medium text-emerald-700">
                Current e-mail verified.
              </p>
            )}

            <div>
              <label htmlFor="newEmail" className={labelClass}>NEW E-MAIL ID</label>
              <div className="flex items-center gap-[15px]">
                <input
                  id="newEmail"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  disabled={
                    !otpVerified ||
                    newEmailLocked ||
                    isSendingNewOtp ||
                    isSubmitting
                  }
                  placeholder="Enter your new e-mail id"
                  className={inputClass}
                />
                {newEmailLocked ? (
                  <button
                    type="button"
                    onClick={handleChangeNewEmail}
                    disabled={isSubmitting || isSendingNewOtp || isVerifyingNewOtp}
                    className="shrink-0 rounded-[10px] border border-[#001D54] px-3 text-[13px] font-semibold text-[#001D54] disabled:opacity-50"
                    style={{ height: 46 }}
                  >
                    Change email
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSendNewOtp}
                    disabled={!otpVerified || !isNewEmailValid || isSendingNewOtp}
                    style={{
                      minWidth: 129,
                      height: 46,
                      borderRadius: 10,
                      background:
                        !otpVerified || !isNewEmailValid || isSendingNewOtp
                          ? "#CBD5E1"
                          : "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
                    }}
                    className="shrink-0 px-3 text-[14px] font-semibold text-white flex items-center justify-center gap-1.5 transition disabled:cursor-not-allowed disabled:opacity-75"
                  >
                    {isSendingNewOtp ? (
                      <>
                        <Loader2 size={16} className="animate-spin text-white shrink-0" />
                        <span>Sending...</span>
                      </>
                    ) : (
                      <span>Send OTP</span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {newOtpSent && (
              <fieldset className="border-0 p-0 m-0">
                <legend className={labelClass}>OTP FOR NEW E-MAIL ID</legend>
                <p className="mb-3 text-sm text-slate-600">
                  Enter the 6-digit code sent to {normalizedNewEmail}.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <OtpInputGroup
                    otp={newEmailOtp}
                    inputRefs={newEmailInputRefs}
                    disabled={newOtpVerified || isVerifyingNewOtp}
                    handleChange={handleNewEmailOtpChange}
                    handleKeyDown={handleNewEmailOtpKeyDown}
                    handlePaste={handleNewEmailOtpPaste}
                    containerClassName="flex gap-3"
                    inputClassName="w-[44px] h-[44px] rounded-[8px] border border-black text-center text-lg font-semibold outline-none focus:border-blue-400 focus:ring-1 focus:ring-blue-400"
                  />
                  <div className="flex items-center gap-3">
                    {!newOtpVerified && (
                      <button
                        type="button"
                        onClick={handleSendNewOtp}
                        disabled={newEmailCooldown > 0 || isSendingNewOtp || isVerifyingNewOtp}
                        className="text-sm font-semibold text-[#005DF6] disabled:cursor-not-allowed disabled:text-slate-400"
                      >
                        {newEmailCooldown > 0
                          ? `Resend OTP in ${formatTime(newEmailCooldown)}`
                          : "Resend OTP"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleVerifyNewOtp}
                      disabled={!newEmailOtpComplete || newOtpVerified || isVerifyingNewOtp}
                      style={{
                        minWidth: 150,
                        height: 44,
                        borderRadius: 10,
                        background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
                      }}
                      className="px-3 text-[14px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <NewOtpButtonContent
                        isVerifyingNewOtp={isVerifyingNewOtp}
                        newOtpVerified={newOtpVerified}
                      />
                    </button>
                  </div>
                </div>
              </fieldset>
            )}

            {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          </div>

          <div className="flex justify-end gap-[15px] pt-6">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleCancel}
              style={{ width: 150, height: 44, borderRadius: 10 }}
              className="border border-[#001D54] bg-white text-[13px] font-semibold text-[#001D54] cursor-pointer disabled:opacity-50"
            >
              CANCEL
            </button>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                !otpVerified ||
                !newOtpVerified ||
                !isNewEmailValid
              }
              style={{
                minWidth: 180,
                height: 44,
                borderRadius: 10,
                background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
              }}
              className="text-[13px] font-semibold text-white px-4 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed transition-all"
            >
              {submitButtonContent}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const UpdateEmail = (props) =>
  props.isOpen ? <UpdateEmailModal {...props} /> : null;

export default UpdateEmail;