import { useNavigate, useLocation } from "react-router-dom";
import { CandidateAuthLayout } from "../components/AuthSplitLayout";
import CandidateOtpVerificationPanel from "../components/CandidateOtpVerificationPanel";

export default function CandidateVerification() {
  const navigate = useNavigate();
  const location = useLocation();

  const params = new URLSearchParams(location.search);
  const emailFromQuery = params.get("email") || "";
  const email = (location?.state?.email || emailFromQuery || "abc@gmail.com")
    .trim()
    .toLowerCase();

  return (
    <CandidateAuthLayout onBack={() => navigate("/candidate-signup")}>
      <CandidateOtpVerificationPanel
        email={email}
        sendOnMount={!location?.state?.fromSignup}
        onBack={() => navigate("/candidate-signup")}
      />
    </CandidateAuthLayout>
  );
}
