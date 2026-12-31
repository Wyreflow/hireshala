import {useState} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import toast from "react-hot-toast";
import BaseEmailVerificationView from "../components/BaseEmailVerificationView";
import { clearAuthStorage } from "../../../utils/helper/storageHelper";
import {
  changeEmail,
  verifyEmailOtp,
  sendEmailOtp,
} from "../../../services/candidate/candidate-auth/candidate-change";

export default function StudentEmailVerification() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isVerifying, setIsVerifying] = useState(false);

  const params = new URLSearchParams(location.search);
  const emailFromQuery = params.get("email") || "";
  const email = location?.state?.email || emailFromQuery || "abc@gmail.com";

  const handleVerify = async (code) => {
  if (isVerifying) return;

  setIsVerifying(true);

  try {
    const verifyResponse = await verifyEmailOtp({
      email,
      otp: code,
      purpose: "CHANGE_EMAIL",
    });

    if (!verifyResponse.success) {
      throw new Error(
        verifyResponse.error?.message ||
        verifyResponse.message ||
        "OTP verification failed"
      );
    }

    toast.success("OTP verified successfully!");

    // OTP successfully verified
    const changeResponse = await changeEmail(email);

    if (!changeResponse.success) {
      throw new Error(
        changeResponse.error?.message ||
        changeResponse.message ||
        "Email update failed"
      );
    }
    toast.success("Email updated successfully! Please log in with your new email.");
    clearAuthStorage();
    navigate("/student-login");

  } catch (error) {
    const errorMessage = error?.message || "Email verification failed";
    console.error("Email verification failed:", errorMessage);
    toast.error(errorMessage);
  } finally {
    setIsVerifying(false);
  }
};
  return (
    <BaseEmailVerificationView
  email={email}
  onVerify={handleVerify}

  onResend={async (email) => {
    const response = await sendEmailOtp({
      email,
      purpose: "CHANGE_EMAIL",
    });

    if (!response.success) {
      throw new Error(
        response.error?.message ||
        response.message ||
        "Failed to resend OTP"
      );
    }

    toast.success("OTP resent successfully!");
  }}

  onBack={() => navigate("/student/settings")}
  backText="Back to Settings"
/>
  );
}