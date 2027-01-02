import { useState, useEffect, useRef } from "react";

export function useOtp({
  length = 6,
  initialExpiry = 300,
  initialResend = 60,
} = {}) {
  const [otp, setOtp] = useState(Array(length).fill(""));
  const [otpExpiry, setOtpExpiry] = useState(initialExpiry);
  const [resendCountdown, setResendCountdown] = useState(initialResend);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const inputRefs = useRef([]);
  const pasteTimerRef = useRef(null);

  useEffect(() => () => {
    if (pasteTimerRef.current) {
      clearTimeout(pasteTimerRef.current);
    }
  }, []);

  const isOtpActive = otpExpiry > 0;
  useEffect(() => {
    if (!isOtpActive) return;
    const timer = setInterval(() => {
      setOtpExpiry((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOtpActive]);

  const isResendActive = resendCountdown > 0;
  useEffect(() => {
    if (!isResendActive) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isResendActive]);

  const formatTime = (totalSeconds) => {
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    return `${minutes}:${seconds}`;
  };

  const handleChange = (index, value) => {
    if (!/^[0-9]?$/.test(value)) return;
    const nextOtp = [...otp];
    nextOtp[index] = value;
    setOtp(nextOtp);

    if (value && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (otp[index]) {
        const nextOtp = [...otp];
        nextOtp[index] = "";
        setOtp(nextOtp);
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        const nextOtp = [...otp];
        nextOtp[index - 1] = "";
        setOtp(nextOtp);
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").trim();
    if (!/^\d+$/.test(pasted)) return;

    const digits = pasted.slice(0, length).split("");
    const nextOtp = Array(length).fill("");
    digits.forEach((digit, i) => {
      nextOtp[i] = digit;
    });
    setOtp(nextOtp);

    const firstEmpty = nextOtp.findIndex((c) => c === "");
    const focusIndex = firstEmpty === -1 ? length - 1 : firstEmpty;
    if (pasteTimerRef.current) {
      clearTimeout(pasteTimerRef.current);
    }
    pasteTimerRef.current = setTimeout(() => {
      pasteTimerRef.current = null;
      inputRefs.current[focusIndex]?.focus();
    }, 0);
  };

  const handleResend = () => {
    if (resendCountdown > 0) return;
    setOtp(Array(length).fill(""));
    setOtpExpiry(initialExpiry);
    setResendCountdown(initialResend);
    inputRefs.current[0]?.focus();
  };

  const resetOtp = () => {
    setOtp(Array(length).fill(""));
  };

  const isComplete = otp.join("").length === length;

  return {
    otp,
    setOtp,
    inputRefs,
    otpExpiry,
    setOtpExpiry,
    resendCountdown,
    setResendCountdown,
    focusedIndex,
    setFocusedIndex,
    handleChange,
    handleKeyDown,
    handlePaste,
    handleResend,
    formatTime,
    resetOtp,
    isComplete,
  };
}
