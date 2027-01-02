
import { GoogleLogin } from "@react-oauth/google";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import {
  googleLoginHandler,
} from "../../../../services/candidate/candidate-auth/candidate-authentication";

import { safeSetItem, safeSetStoredUser } from "../../../../utils/helper/storageHelper";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import { handleCandidateLoginRedirect } from "../../../../utils/helper/candidateLoginRedirect";
import Google from "../../../../assets/svg/Google";
import defaultAvatar from "../../../../assets/webp/avatar.webp";

export default function GoogleButton({
  className = "",
  buttonClassName = "",
  shadowClassName = "shadow-sm hover:shadow-md",
}) {
  const navigate = useNavigate();

// credentialResponse is passed automatically from google not from our any components.
  const handleSuccess = async (credentialResponse) => {
    try {
      const idToken = credentialResponse?.credential;

      if (!idToken) {
        toast.error("Failed to get Google token");
        return;
      }

      // Send Google ID Token JWT to backend (Exact original working flow)
      const response = await googleLoginHandler(idToken);

      if (response.success) {
        // Get user data (session is already hydrated by finalizeCandidateAuthSession)
        const user = response.data?.data?.user;

        if (user) {
          const fName =
            user.firstName ||
            user.givenName ||
            user.name?.split(" ")[0] ||
            user.email?.split("@")[0] ||
            "User";
          const lName =
            user.lastName ||
            user.familyName ||
            user.name?.split(" ").slice(1).join(" ") ||
            "";
          const uId = user._id || user.id || user.candidateId;
          const userRole = user.role || "candidate";
          const provider = user.authProvider || user.provider || "GOOGLE";

          let existingUser = {};
          try {
            const raw = localStorage.getItem("user");
            if (raw) existingUser = JSON.parse(raw);
          } catch {
            // Ignore malformed storage
          }

          const userData = {
            ...existingUser,
            name: user.name || `${fName} ${lName}`.trim() || fName,
            firstName: fName,
            lastName: lName,
            role: userRole,
            type: provider,
            email: user.email,
            _id: uId,
            id: uId,
            candidateId: uId,
            avatar: user.picture || user.avatar || defaultAvatar,
          };

          safeSetStoredUser(userData);
          safeSetItem("userRole", userRole);
          safeSetItem("userType", provider);
          tokenStorage.setCandidateSignupInfo(fName, lName, user.email || "");
        }

        toast.success("Login successful!");
        await handleCandidateLoginRedirect(navigate, response);
      } else {
        toast.error(response.message || "Google login failed", {
          id: "google-login-error",
        });
      }
    } catch (error) {
      console.error("Google login error:", error);
      toast.error("An error occurred during Google login");
    }
  };

  return (
    <div className={`w-full flex items-center justify-center my-2 sm:my-3 ${className}`}>
      {/* Container with Custom UI Visual Pill Button */}
      <div className={`relative w-full h-[48px] sm:h-[52px] px-6 flex items-center justify-center rounded-[8px] border border-[#C3C6D7] bg-white hover:bg-blue-50/40 transition-all duration-200 ${shadowClassName} cursor-pointer select-none overflow-hidden group ${buttonClassName}`}>

        {/* Custom Visual Card (pointer-events-none so click passes through to Google iframe) */}
        <div className="flex items-center justify-center gap-3 w-full h-full pointer-events-none z-0">
          {/* Left: Google Multicolor Logo */}
          <div className="flex-shrink-0 flex items-center justify-center">
            <Google />
          </div>

          {/* Text: LOG IN WITH GOOGLE */}
          <span className="text-[14px] sm:text-[14px] font-bold text-[#191C1E]  tracking-wide font-inter">
            Continue with Google
          </span>
        </div>

        {/* Real Google Login Iframe Overlay (opacity-[0.001] receives mouse click and issues valid ID Token JWT) */}
        <div className="absolute inset-0 z-10 opacity-[0.001] cursor-pointer overflow-hidden flex items-center justify-center">
          <div className="w-[400px] shrink-0 flex items-center justify-center scale-x-[1.75] scale-y-[1.5] origin-center cursor-pointer">
            <GoogleLogin
              onSuccess={handleSuccess}
              onError={() => {
                toast.error("Google login failed");
              }}
              theme="outline"
              size="large"
              shape="pill"
              width={400}
              text="continue_with"
              logo_alignment="center"
            />
          </div>
        </div>

      </div>
    </div>
  );
}
