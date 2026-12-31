import { useState, useRef, useEffect, useCallback } from "react";
import toast from "react-hot-toast";
import {
  ForotPasswordHandler,
  VerifyPasswordHandler,
  resetPasswordHandler,
} from "../../../services/constants/constantServices";
import { validateStrictPassword as validatePassword } from "../utils/passwordValidation";
import { isValidEmailSyntax } from "../../../utils/helper/validation";

export const OTP_LENGTH = 6;
export const RESEND_SECONDS = 60;
export { validatePassword };

export const getApiErrorMessage = (response, fallback) =>
  response?.data?.message ||
  response?.message ||
  response?.error?.message ||
  fallback;

export const formatTime = (totalSeconds) => {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${m}:${s}`;
};

export const isValidEmail = (value) =>
  isValidEmailSyntax(value, { maxLength: 100 });

export const getSendOtpResult = (email, showPopupOnSend) => {
  const trimmedEmail = typeof email === "string" ? email.trim() : "";
  if (!trimmedEmail) {
    return {
      error: "Please enter your registered email address",
    };
  }

  if (!isValidEmail(trimmedEmail)) {
    return {
      error: "Please enter a valid email address",
    };
  }

  return {
    error: "",
    otpSent: true,
    showPopup: showPopupOnSend,
  };
};

export const getUpdatePasswordError = (
  emailVerified,
  newPassword,
  confirmPassword,
) => {
  if (!emailVerified) {
    return "Please verify your email before updating password";
  }

  const err = validatePassword(newPassword);

  if (err) return err;

  if (newPassword !== confirmPassword) {
    return "Passwords do not match";
  }

  return "";
};

/**
 * Calculate the next OTP state.
 *
 * Handles:
 * - Single digit input
 * - Pasting multiple digits
 * - Typing a second digit into an already-filled OTP box
 */
export const getNextOtpData = (otpArray, index, rawValue) => {
  const digits = rawValue.replace(/\D/g, "");
  const next = [...otpArray];

  // Handle paste: fill multiple fields from current index
  if (digits.length > 1) {
    // If user typed a second digit into an already-filled box,
    // take the newest character and keep the current box.
    if (digits.length === 2 && otpArray[index]) {
      const char = digits[1];
      next[index] = char;

      const shouldFocusNext = Boolean(
        char && index < OTP_LENGTH - 1,
      );

      return {
        next,
        shouldFocusNext,
        fillCount: 1,
      };
    }

    for (
      let i = 0;
      i < digits.length && index + i < OTP_LENGTH;
      i++
    ) {
      next[index + i] = digits[i];
    }

    const shouldFocusNext = digits.length >= OTP_LENGTH;

    return {
      next,
      shouldFocusNext,
      fillCount: digits.length,
    };
  }

  // Handle single digit or clear
  const digit = digits.slice(-1);

  next[index] = digit;

  const shouldFocusNext = Boolean(
    digit && index < OTP_LENGTH - 1,
  );

  return {
    next,
    shouldFocusNext,
    fillCount: 1,
  };
};

const GOOGLE_AUTH_EXPLANATION =
  "This account uses Google Sign-In and does not have a password. Please log in using Continue with Google.";

const FORGOT_PASSWORD_ERROR_TOAST_ID = "forgot-password-error";

const formatPasswordResetError = (response, fallback) => {
  const rawMessage = getApiErrorMessage(response, fallback);
  const isGoogleError =
    response?.error?.code === "GOOGLE_AUTH_USER" ||
    /google/i.test(rawMessage);

  if (
    isGoogleError &&
    !/(continue with google|google sign-in)/i.test(rawMessage)
  ) {
    return rawMessage === fallback
      ? GOOGLE_AUTH_EXPLANATION
      : `${rawMessage.replace(/\.$/, "")}. Please log in using Continue with Google.`;
  }

  return rawMessage;
};

export function useForgotPasswordForm({
  onSubmitSuccess,
  showPopupOnSend,
  portal,
}) {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");

  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState(
    new Array(OTP_LENGTH).fill(""),
  );

  const [emailVerified, setEmailVerified] = useState(false);

  const [resendSecondsLeft, setResendSecondsLeft] =
    useState(RESEND_SECONDS);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [showOtpPopup, setShowOtpPopup] = useState(false);
  const [showNewPassword, setShowNewPassword] =
    useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

  const [passwordError, setPasswordError] =
    useState("");

  // Separate loading states
  const [isSendingOtp, setIsSendingOtp] =
    useState(false);

  const [isVerifyingOtp, setIsVerifyingOtp] =
    useState(false);

  const [isUpdatingPassword, setIsUpdatingPassword] =
    useState(false);

  const isLoading =
    isSendingOtp ||
    isVerifyingOtp ||
    isUpdatingPassword;

  const otpRefs = useRef([]);
  const lastAttemptedOtpRef = useRef("");

  useEffect(() => {
    if (!showOtpPopup) return;

    const t = setTimeout(() => {
      setShowOtpPopup(false);
    }, 1000);

    return () => clearTimeout(t);
  }, [showOtpPopup]);

  useEffect(() => {
    const isTimerActive =
      otpSent &&
      !emailVerified &&
      resendSecondsLeft > 0;

    if (!isTimerActive) return;

    const timerId = setInterval(() => {
      setResendSecondsLeft((prev) =>
        Math.max(0, prev - 1),
      );
    }, 1000);

    return () => clearInterval(timerId);
  }, [
    otpSent,
    emailVerified,
    resendSecondsLeft,
  ]);

  const handleVerifyEmail = useCallback(
    async (overrideOtp) => {
      const rawCode =
        typeof overrideOtp === "string" ? overrideOtp : otp.join("");

      const code = rawCode.trim();

      if (!email.trim()) {
        toast.error("Please enter your registered email address");
        return;
      }

      if (code.length !== OTP_LENGTH) {
        toast.error(`Please enter all ${OTP_LENGTH} digits of the OTP`);
        return;
      }

      if (isVerifyingOtp || emailVerified) {
        return;
      }

      setIsVerifyingOtp(true);

      try {
        const response = await VerifyPasswordHandler(
          email.trim(),
          code,
          portal,
        );

        if (response.success) {
          setEmailVerified(true);

          toast.success(
            response.data?.message || "Email verified successfully",
          );
        } else {
          const errorMessage = formatPasswordResetError(
            response,
            "OTP verification failed",
          );

          toast.error(errorMessage, { id: FORGOT_PASSWORD_ERROR_TOAST_ID });
        }
      } catch (error_) {
        toast.error(
          error_?.response?.data?.message ||
            "Failed to verify OTP. Please try again.",
          { id: FORGOT_PASSWORD_ERROR_TOAST_ID },
        );
      } finally {
        setIsVerifyingOtp(false);
      }
    },
    [email, emailVerified, isVerifyingOtp, otp, portal],
  );

  // Auto-verify OTP when all digits are filled
  useEffect(() => {
    const otpCode = otp.join("");

    if (
      otpCode.length === OTP_LENGTH &&
      !emailVerified &&
      !isVerifyingOtp &&
      email.trim() &&
      lastAttemptedOtpRef.current !== otpCode
    ) {
      lastAttemptedOtpRef.current = otpCode;
      void handleVerifyEmail(otpCode);
    } else if (otpCode.length < OTP_LENGTH) {
      lastAttemptedOtpRef.current = "";
    }
  }, [
    otp,
    emailVerified,
    isVerifyingOtp,
    email,
    handleVerifyEmail,
  ]);

  const handleSendOtp = async () => {
    const result = getSendOtpResult(
      email,
      showPopupOnSend,
    );

    if (result.error) {
      setEmailError(result.error);
      return;
    }

    setIsSendingOtp(true);

    try {
      const response = await ForotPasswordHandler(
        email.trim(),
        portal,
      );

      if (response.success) {
        setEmailError("");
        setOtpSent(true);
        setResendSecondsLeft(RESEND_SECONDS);

        if (result.showPopup) {
          setShowOtpPopup(true);
        }

        toast.success(
          response.data?.message ||
            "OTP sent successfully",
        );

        setTimeout(() => {
          otpRefs.current[0]?.focus();
        }, 100);
      } else {
        const errorMessage = formatPasswordResetError(
          response,
          "Failed to send OTP",
        );

        setEmailError(errorMessage);
      }
    } catch (error_) {
      const errorMessage =
        error_?.response?.data?.message ||
        "Failed to send OTP. Please try again.";

      setEmailError(errorMessage);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (
      resendSecondsLeft > 0 ||
      isSendingOtp
    ) {
      return;
    }

    setIsSendingOtp(true);

    try {
      const response = await ForotPasswordHandler(
        email.trim(),
        portal,
      );

      if (response.success) {
        setOtp(new Array(OTP_LENGTH).fill(""));
        lastAttemptedOtpRef.current = "";
        setResendSecondsLeft(RESEND_SECONDS);

        if (showPopupOnSend) {
          setShowOtpPopup(true);
        }

        toast.success(
          response.data?.message ||
            "OTP resent successfully",
        );
      } else {
        const errorMessage = formatPasswordResetError(
          response,
          "Failed to resend OTP",
        );

        toast.error(errorMessage, { id: FORGOT_PASSWORD_ERROR_TOAST_ID });
      }
    } catch (error_) {
      toast.error(
        error_?.response?.data?.message ||
          "Failed to resend OTP. Please try again.",
        { id: FORGOT_PASSWORD_ERROR_TOAST_ID },
      );
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleOtpChange = (index, value) => {
    const {
      next,
      shouldFocusNext,
      fillCount,
    } = getNextOtpData(
      otp,
      index,
      value,
    );

    setOtp(next);

    // For paste: focus the last filled field
    if (fillCount > 1) {
      const targetIndex = Math.min(
        index + fillCount - 1,
        OTP_LENGTH - 1,
      );

      otpRefs.current[targetIndex]?.focus();
    } else if (shouldFocusNext) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (otp[index]) {
        // Clear digit in current box
        e.preventDefault();

        const next = [...otp];
        next[index] = "";

        setOtp(next);
      } else if (index > 0) {
        // Move to previous box, clear it, and focus it
        e.preventDefault();

        const next = [...otp];
        next[index - 1] = "";

        setOtp(next);

        otpRefs.current[index - 1]?.focus();
      }
    } else if (
      e.key === "ArrowLeft" &&
      index > 0
    ) {
      e.preventDefault();

      otpRefs.current[index - 1]?.focus();
    } else if (
      e.key === "ArrowRight" &&
      index < OTP_LENGTH - 1
    ) {
      e.preventDefault();

      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (index, pastedText) => {
    const digits = pastedText
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!digits) return;

    const next = [...otp];

    const startIdx =
      digits.length === OTP_LENGTH ? 0 : index;

    for (
      let i = 0;
      i < digits.length &&
      startIdx + i < OTP_LENGTH;
      i++
    ) {
      next[startIdx + i] = digits[i];
    }

    setOtp(next);

    const targetFocus = Math.min(
      startIdx + digits.length,
      OTP_LENGTH - 1,
    );

    otpRefs.current[targetFocus]?.focus();
  };

  const handleUpdatePassword = async (e) => {
    if (e?.preventDefault) {
      e.preventDefault();
    }

    const error = getUpdatePasswordError(
      emailVerified,
      newPassword,
      confirmPassword,
    );

    if (error) {
      setPasswordError(error);
      return;
    }

    if (isUpdatingPassword) {
      return;
    }

    setIsUpdatingPassword(true);

    try {
      const response =
        await resetPasswordHandler(
          email.trim(),
          newPassword,
          confirmPassword,
          portal,
        );

      if (response.success) {
        setPasswordError("");

        toast.success(
          response.data?.message ||
            "Password reset successfully",
        );

        onSubmitSuccess?.({
          email,
          newPassword,
        });
      } else {
        const errorMessage = formatPasswordResetError(
          response,
          "Failed to reset password",
        );

        setPasswordError(errorMessage);
      }
    } catch (error_) {
      const errorMessage =
        error_?.response?.data?.message ||
        "Failed to reset password. Please try again.";

      setPasswordError(errorMessage);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const otpComplete =
    otp.join("").length === OTP_LENGTH;

  const canUpdate =
    emailVerified &&
    validatePassword(newPassword) === "" &&
    newPassword === confirmPassword;

  return {
    email,
    setEmail,

    emailError,
    setEmailError,

    otpSent,
    otp,

    emailVerified,

    resendSecondsLeft,

    newPassword,
    setNewPassword,

    confirmPassword,
    setConfirmPassword,

    showOtpPopup,
    setShowOtpPopup,

    showNewPassword,
    setShowNewPassword,

    showConfirmPassword,
    setShowConfirmPassword,

    passwordError,
    setPasswordError,

    otpRefs,

    handleSendOtp,
    handleResendOtp,

    handleOtpChange,
    handleOtpKeyDown,
    handleOtpPaste,

    handleVerifyEmail,
    handleUpdatePassword,

    otpComplete,
    canUpdate,

    isLoading,
    isSendingOtp,
    isVerifyingOtp,
    isUpdatingPassword,
  };
}