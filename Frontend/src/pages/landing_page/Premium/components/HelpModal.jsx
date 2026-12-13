import  { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import {
  X,
  User,
  Mail,
  Phone,
  Smile,
  Send,
  HelpCircle,
} from "lucide-react";

import Modal from "../../../../components/Common_ui/Modal/Modal";
import Input from "../../../../components/Common_ui/Input/Input";
import Button from "../../../../components/Common_ui/Button/Button";
import Select from "../../../../components/Common_ui/Select/Select";

import { submitNeedHelp } from "../../../../services/candidate/candidate-needhelp";

import {
  candidateProfile,
  getCandidateEmail,
} from "../../../../services/candidate/candidateServices";

import toast from "react-hot-toast";
import { tokenStorage } from "../../../../utils/helper/tokenStorage";

const SUBJECT_OPTIONS = [
  "Internship Program Details",
  "Corporate Launchpad Inquiry",
  "Eligibility & Selection Process",
  "Fees, Payment & Refund Terms",
  "Domains & Live Projects",
  "Partner Companies & Placement",
  "Application Status",
  "Technical Support / Login Issue",
  "Other Query",
];

const HelpModal = ({
  isOpen,
  onClose,
  defaultProgram = "Internship Program",
}) => {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [candidateName, setCandidateName] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    watch,
  } = useForm({
    mode: "onChange",
    reValidateMode: "onChange",
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      program: defaultProgram,
      message: "",
    },
  });

  // =========================================================
  // AUTH CHECK + PROFILE LOAD
  // =========================================================
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;

    const loadFormData = async () => {
      const token = tokenStorage.getToken();
      const loggedIn = Boolean(token);

      if (!isMounted) return;

      setIsLoggedIn(loggedIn);

      // Reset form whenever modal opens
      reset({
        name: "",
        email: "",
        phone: "",
        program: defaultProgram,
        message: "",
      });

      setIsSubmitted(false);

      // =====================================================
      // PUBLIC WEBSITE
      // No token = still allow form submission
      // =====================================================
      if (!loggedIn) {
        return;
      }

      // =====================================================
      // STUDENT PORTAL
      // Logged-in user = load profile + email
      // =====================================================
      try {
        const [profileResponse, emailResponse] =
          await Promise.all([
            candidateProfile(),
            getCandidateEmail(),
          ]);

        if (!isMounted) return;

        const profileData = profileResponse?.data?.data;
        const emailData = emailResponse?.data?.data;

        // Candidate name
        if (profileData) {
          const fullName = `${profileData.firstName || ""} ${
            profileData.lastName || ""
          }`.trim();

          if (fullName) {
            setCandidateName(fullName);
          }
        }

        // Candidate email
        if (emailData?.email) {
          setValue("email", emailData.email);
        }
      } catch (error) {
        console.error(
          "Failed to fetch candidate profile:",
          error
        );

        if (!isMounted) return;

        toast.error(
          error?.response?.data?.message ||
            "Unable to load candidate profile."
        );
      }
    };

    void loadFormData();

    return () => {
      isMounted = false;
    };
  }, [
    isOpen,
    defaultProgram,
    reset,
    setValue,
  ]);

  // =========================================================
  // SUBMIT
  // =========================================================
  const onSubmit = async (data) => {
    try {
      const payload = {
        fullName: candidateName || (data.email ? data.email.split("@")[0] : "Candidate"),
        email: data.email.trim(),
        whatsappNumber: data.phone.trim(),
        subject: data.name.trim(),
        interest: `Subject: ${data.name.trim()} | Query: ${data.message.trim()}`,
        program: data.program,
      };
  
      const response = await submitNeedHelp(
        payload,
        isLoggedIn
      );
  
      if (!response?.success) {
        toast.error(
          response?.message ||
            "Something went wrong. Please try again."
        );
        return;
      }
  
      setIsSubmitted(true);
  
      toast.success(
        response?.message ||
          "Help request submitted successfully."
      );
    } catch (error) {
      console.error("Help request failed:", error);
  
      const status = error?.response?.status;
      const backendMessage =
        error?.response?.data?.message ||
        error?.message;
  
      if (status === 409) {
        toast.error(
          backendMessage ||
            "You already have an active enquiry for this program."
        );
        return;
      }
  
      toast.error(
        backendMessage ||
          "Something went wrong. Please try again."
      );
    }
  };

  // =========================================================
  // LABEL STYLE
  // =========================================================
  const customLabelStyle = {
    fontFamily: "Inter",
    fontWeight: 600,
    fontSize: "16px",
    lineHeight: "100%",
    letterSpacing: "0%",
    textAlign: "left",
    verticalAlign: "middle",
    color: "#003EA8",
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-[500px]"
      className="p-7 sm:p-10 border border-slate-100/50"
      ariaLabelledby="help-modal-title"
    >
      {/* CLOSE BUTTON */}
      <button
        type="button"
        onClick={onClose}
        className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 transition-colors focus:outline-none p-1 z-10 cursor-pointer"
        aria-label="Close modal"
      >
        <X className="w-5 h-5" />
      </button>

      {/* =====================================================
          SUCCESS STATE
      ====================================================== */}
      {isSubmitted ? (
        <div className="flex flex-col items-center justify-center text-center py-1 px-1">
          <div className="relative w-48 h-48 flex items-center justify-center mb-6">
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 200 200"
            >
              <polygon
                points="76,14 84,30 68,30"
                fill="#22c55e"
                transform="rotate(-15 76 22)"
              />

              <circle
                cx="30"
                cy="42"
                r="5"
                fill="#f97316"
              />

              <rect
                x="17"
                y="75"
                width="10"
                height="10"
                rx="1.5"
                fill="#3b82f6"
                transform="rotate(45 22 80)"
              />

              <polygon
                points="52,146 60,162 44,160"
                fill="#ef4444"
                transform="rotate(25 52 154)"
              />

              <rect
                x="168"
                y="40"
                width="8"
                height="16"
                rx="3"
                fill="#a855f7"
                transform="rotate(45 172 48)"
              />

              <circle
                cx="175"
                cy="96"
                r="5"
                fill="#eab308"
              />
            </svg>

            <div className="absolute w-34 h-34 rounded-full bg-emerald-100/60 blur-xs" />

            <div className="absolute w-26 h-26 rounded-full bg-emerald-50 border border-emerald-100" />

            <div className="relative w-18 h-18 rounded-full bg-[#22c55e] flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <svg
                className="w-9 h-9 text-white stroke-[3.5]"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          </div>

          <h3
            id="help-modal-title"
            className="text-3xl sm:text-[38px] font-bold text-black mb-3 tracking-tight leading-[1.18] font-['Inter']"
          >
            Profile Sent
            <br />
            Successfully!
          </h3>

          <p className="text-sm sm:text-base text-[#6B7280] font-medium leading-relaxed mb-8 font-['Inter']">
            Thank you! Your profile has been submitted.
            <br />
            Our team will get back to you soon.
          </p>

          <Button
            onClick={onClose}
            className="w-full py-4 px-6 text-base sm:text-lg font-extrabold rounded-xl bg-[#0047C6] hover:bg-[#0039A0] text-white shadow-md active:scale-95 transition-all"
          >
            Got it, thanks!
          </Button>
        </div>
      ) : (
        /* =====================================================
           FORM STATE
        ====================================================== */
        <div>
          {/* HEADER */}
          <div className="mb-5 pr-6">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200/80 text-[10px] sm:text-[11px] font-bold tracking-wider text-[#003EA8] uppercase">
              Hireshala SUPPORT
            </span>
            <h2
              id="help-modal-title"
              className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight mt-2 leading-tight"
            >
              How Can We Help?
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed font-normal">
              Have a question about the {defaultProgram}? Send your query and our team will get back to you.
            </p>
          </div>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
          >
            {/* SUBJECT NAME SELECTOR */}
            <Select
              label="Subject Name"
              required
              value={watch("name")}
              onChange={(val) => {
                setValue("name", val, { shouldValidate: true });
              }}
              options={SUBJECT_OPTIONS}
              placeholder="Select subject"
              error={errors.name?.message}
              icon={HelpCircle}
            />

            {/* EMAIL ID */}
            <Input
              label="Email ID *"
              labelStyle={customLabelStyle}
              type="email"
              placeholder="Enter your email"
              error={errors.email?.message}
              icon={Mail}
              disabled={isLoggedIn}
              className={
                isLoggedIn
                  ? "opacity-70 bg-gray-100 cursor-not-allowed"
                  : ""
              }
              {...register("email", {
                required: "Email ID is required",
                pattern: {
                  value: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/i,
                  message: "Please enter a valid email address",
                },
              })}
            />

            {/* MOBILE NUMBER */}
            <Input
              label="Mobile Number *"
              labelStyle={customLabelStyle}
              type="tel"
              placeholder="Enter 10-digit mobile number"
              error={errors.phone?.message}
              icon={Phone}
              maxLength={10}
              {...register("phone", {
                required: "Mobile number is required",
                pattern: {
                  value: /^[6-9]\d{9}$/,
                  message:
                    "Enter a valid 10-digit Indian mobile number starting with 6-9",
                },
                validate: {
                  exactLength: (value) =>
                    value.length === 10 ||
                    "Mobile number must be exactly 10 digits",
                },
                onChange: (e) => {
                  e.target.value = e.target.value
                    .replace(/\D/g, "")
                    .slice(0, 10);
                },
              })}
            />

            {/* YOUR QUERY */}
            <Input
              label="Your Query *"
              labelStyle={customLabelStyle}
              textarea
              placeholder="Type your query here..."
              error={errors.message?.message}
              icon={Smile}
              {...register("message", {
                required: "Please enter your query",
                minLength: {
                  value: 5,
                  message: "Query must be at least 5 characters",
                },
                maxLength: {
                  value: 500,
                  message: "Query must be at most 500 characters",
                },
              })}
            />

            {/* SUBMIT BUTTON */}
            <Button
              type="submit"
              disabled={isSubmitting}
              loading={isSubmitting}
              className="w-full py-3.5 px-6 text-sm sm:text-base font-bold flex items-center justify-center gap-2 mt-2"
              icon={
                <Send className="w-4 h-4 fill-white flex-shrink-0" />
              }
            >
              Submit query
            </Button>
          </form>
        </div>
      )}
    </Modal>
  );
};

export default HelpModal;
