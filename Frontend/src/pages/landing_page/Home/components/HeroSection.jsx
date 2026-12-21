import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import toast from "react-hot-toast";
import { googleLoginHandler } from "../../../../services/candidate/candidate-auth/candidate-authentication";
import { safeSetItem } from "../../../../utils/helper/storageHelper";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";
import { handleCandidateLoginRedirect } from "../../../../utils/helper/candidateLoginRedirect";
import Building from "../../../../assets/webp/building.webp";
import People from "../../../../assets/webp/people.webp";
import ShieldIcon from "../../../../assets/webp/hero1.webp";
import RocketIcon from "../../../../assets/webp/her2.webp";
import GroupPeopleIcon from "../../../../assets/webp/hero3.webp";
import PieChartIcon from "../../../../assets/webp/hero4.webp";
import Google from "../../../../assets/svg/Google";

/* ── Feature data ── */
const features = [
  { icon: ShieldIcon, title: "Verified Companies" },
  { icon: RocketIcon, title: "Industry Access" },
  { icon: GroupPeopleIcon, title: "Relevant Opportunities" },
  { icon: PieChartIcon, title: "Professional Growth" },
];

/* ── Hero Section ── */
const HeroSection = () => {
  const navigate = useNavigate();

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      const idToken = credentialResponse?.credential;

      if (!idToken) {
        toast.error("Failed to get Google token");
        return;
      }

      const response = await googleLoginHandler(idToken);

      if (response.success) {
        const user = response.data?.data?.user;
        const accessToken = response.data?.data?.accessToken;

        if (accessToken) {
          tokenStorage.setToken(accessToken);
        }

        if (user) {
          safeSetItem(
            "user",
            JSON.stringify({
              name: user.email?.split("@")[0] || "User",
              role: user.role || "candidate",
              type: user.provider || "GOOGLE",
              email: user.email,
              id: user.id,
            })
          );

          safeSetItem("userRole", user.role || "candidate");
          safeSetItem("userType", user.provider || "GOOGLE");
        }

        toast.success("Login successful!");
        await handleCandidateLoginRedirect(navigate, response);
      } else {
        toast.error(response.message || "Google login failed");
      }
    } catch (error) {
      console.error("Google login error:", error);
      toast.error("An error occurred during Google login");
    }
  };

  const handleExploreClick = () => {
    const element = document.getElementById('internships-section');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      className="relative overflow-hidden min-h-[80vh] sm:min-h-[90vh] lg:min-h-[75vh] xl:min-h-[80vh] w-full"
      style={{
        background: 'linear-gradient(180deg, #0047C0 0%, #012C95 100%)'
      }}
    >
      {/* ─── Main Content Container ─── */}
      <div className="relative z-10 ml-0 max-w-screen-2xl px-4 sm:px-6 lg:px-8 pt-10 sm:pt-16 lg:pt-28 xl:pt-36 pb-44 sm:pb-48 lg:pb-[14rem] xl:pb-[16rem] flex flex-col lg:flex-row items-center justify-between">



        <div className="w-full sm:max-w-xl lg:max-w-2xl sm:ml-0 lg:ml-12 xl:ml-20 text-white flex flex-col items-center sm:items-start text-center sm:text-left">
          <h1 className="antialiased font-poppins font-semibold text-3xl sm:text-5xl lg:text-6xl text-white leading-[1.08] tracking-tight">
            Recruit.Connect.<br className="hidden sm:block" />
            Grow.
          </h1>

          <p className="mt-4 sm:mt-5 max-w-lg font-inter font-normal text-xs sm:text-lg lg:text-xl text-gray-300 sm:text-[#F9FAFB] whitespace-nowrap sm:whitespace-normal leading-relaxed">
            Internships, jobs, and career guidance-all in one place.
          </p>

          {/* ── Mobile Illustration (Visible < sm) ── */}
          <div className="relative w-full max-w-[100vw] h-[40vh] min-h-[310px] mt-6 mb-0 sm:hidden flex justify-center items-end">
            <img
              src={Building}
              alt="Building"
              className="absolute -bottom-10 -translate-x-4 w-[90%] h-auto object-contain z-10 pointer-events-none select-none drop-shadow-lg"
            />
            <img
              src={People}
              alt="Students"
              className="absolute -bottom-6 -translate-x-4 w-[105%] h-auto object-contain z-20 pointer-events-none select-none drop-shadow-xl"
            />
          </div>

          {/* ── CTA Buttons - Inter, Semibold, 16px, #012C95 with white background ── */}
          <div className="w-full mt-6 sm:mt-8 lg:mt-10 xl:mt-12 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-4 sm:gap-8 px-0 relative z-30">
            <button
              onClick={handleExploreClick}
              className="group inline-flex w-full sm:w-[240px] h-[48px] whitespace-nowrap cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-transparent bg-gradient-to-t from-[#BFDBFE] to-white px-4 py-3 font-inter text-base font-semibold text-[#012C95] shadow-md transition-all duration-200 hover:border-white hover:bg-none hover:bg-[#013895] hover:text-white hover:shadow-[0px_3px_6px_0px_#FFFFFF] active:scale-[0.98]"
            >
              <span>Explore Internships</span>
              <ArrowRight
                size={18}
                className="text-[#012C95] transition-colors duration-200 group-hover:text-white"
              />
            </button>

            <div className="group relative w-full sm:w-[240px] h-[48px]">

              {/* YOUR UI */}
              <button
                type="button"
                className="inline-flex w-full sm:w-[240px] h-[48px] whitespace-nowrap cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#3b71e8] sm:border-2 sm:border-transparent bg-[#052b82] sm:bg-gradient-to-t sm:from-[#BFDBFE] sm:to-white px-4 py-3 font-inter text-base font-semibold text-white sm:text-[#012C95] shadow-md transition-all duration-200 group-hover:border-white group-hover:bg-[#013895] sm:group-hover:bg-none sm:group-hover:bg-[#013895] group-hover:text-white group-hover:shadow-[0px_3px_6px_0px_#FFFFFF] group-hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Candidate Sign Up</span>
                <Google />
              </button>

              {/* Google click layer */}
              <div className="absolute inset-0 z-50 opacity-[0.001] cursor-pointer overflow-hidden rounded-xl flex items-center justify-center">
                <div className="w-[400px] shrink-0 flex items-center justify-center scale-x-[1.75] scale-y-[1.5] origin-center cursor-pointer">
                  <GoogleLogin
                    onSuccess={handleGoogleSuccess}
                    onError={() => toast.error("Google login failed")}
                    size="large"
                    width={400}
                  />
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>

      {/* ─── Desktop Building image ─── */}
      <img
        src={Building}
        alt="Building"
        className="
          absolute bottom-0 -right-10 lg:-right-14 xl:-right-18 2xl:-right-22
          hidden w-[45vw] sm:w-[65vw] lg:w-[45vw] xl:w-[45vw] 2xl:w-[45vw] max-w-[690px]
          max-h-[92%] lg:max-h-[95%] xl:max-h-[96%] h-auto
          object-cover object-right z-10
          pointer-events-none select-none
          sm:block
        "
      />

      {/* ─── Desktop People image ─── */}
      <img
        src={People}
        alt="Students"
        className="
          absolute bottom-0 right-0 lg:right-[2%] xl:right-0
          hidden h-auto object-contain z-20
          pointer-events-none select-none
          sm:block sm:w-[75%] lg:w-[54%] xl:w-[58%] 2xl:w-[62%]
          max-h-[96%] lg:max-h-[98%] xl:max-h-full
        "
      />

      {/* ─── Features Bar (Glassmorphic) - Inter, Regular, 18px, #000000 ─── */}
      <div className="absolute bottom-8 sm:bottom-12 lg:bottom-8 xl:bottom-10 z-30 w-full px-4 sm:px-6">
        {/* ─── Features Bar ─── */}
        <div
          className="
    mx-auto w-full sm:w-[92%] md:w-[85%] lg:w-[90%] xl:w-[80%] max-w-screen-xl

    flex flex-row items-start justify-around h-auto
    lg:items-center lg:justify-around lg:h-24

    gap-1 sm:gap-2 lg:gap-4

    bg-[#BFDBFEBF]
    border border-white
    rounded-2xl sm:rounded-[20px] lg:rounded-3xl

    p-4 sm:py-3 sm:px-6 lg:px-8 lg:py-0

    shadow-[0px_8px_10px_-6px_#0000001A]
    backdrop-blur-md
    transition-all duration-300
    hover:border-2
    hover:shadow-[0px_4px_7px_5px_#165DFF40]
  "
        >
          {features.map((feature) => (
            <div
              key={feature.title}
              className="group flex flex-col lg:flex-row items-center justify-start text-center lg:text-left gap-1.5 lg:gap-3.5 select-none min-w-0 py-2 lg:py-0"
            >
              {/* Icon */}
              <img
                src={feature.icon}
                alt={feature.title}
                className="
                  shrink-0 shadow-sm rounded-xl
                  h-9 w-9 sm:h-10 sm:w-10 md:h-11 md:w-11
                  transition-transform duration-200 object-contain
                "
              />

              {/* Label */}
              <span
                className="
          font-inter font-normal text-black text-center lg:text-left
          text-[10px] leading-[1.2] sm:text-xs lg:text-lg
          w-[65px] sm:w-[80px] lg:w-auto whitespace-normal lg:whitespace-nowrap lg:truncate
        "
              >
                {feature.title}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HeroSection;