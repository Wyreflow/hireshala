import { useState, useEffect } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import {
  ClipboardList,
  UserRound,
  Phone,
  Mail,
  FileText,
  ArrowRight,
  Loader2,
} from "lucide-react";

import CareerGuidancePopup from "./CareerGuidancePopup";
import ProfileIncompleteModal from "../../../../components/Common_ui/Modal/ProfileIncompleteModal";
import { usePurchaseProfileGate } from "../../../../hooks/usePurchaseProfileGate";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";
import { useNavigate } from "react-router-dom";
import {
  createConsultationDetails,
  createPaymentOrder,
  verifyPayment,
} from "../../../../services/candidate/careerGuidanceApi";
import { loadRazorpay } from "../../../../utils/helper/loadRazorpay";

const ConsultationForm = ({ selectedPlan, onSuccess, onPriceChanged }) => {
  const scheduleTimeout = useSafeTimeout();
  const [formData, setFormData] = useState({
    fullName: "",
    mobile: "",
    email: "",
    goals: "",
  });

  const [errors, setErrors] = useState({});
  const [paymentError, setPaymentError] = useState("");
  const [showPopup, setShowPopup] = useState(false);
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  const navigate = useNavigate();
  const {
    isProfileModalOpen,
    isCheckingProfile,
    closeProfileModal,
    ensureProfileComplete,
    handleProfileGateError,
  } = usePurchaseProfileGate();

  const { profile } = useCandidateProfile();

  // Pre-fill form fields from the candidate profile (without overwriting user-typed values)
  useEffect(() => {
    if (!profile || Object.keys(profile).length === 0) return;

    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const fullName =
        [profile.firstName, profile.lastName]
          .filter(Boolean)
          .join(" ")
          .trim() || profile.name || "";
      const mobile = profile.personal?.contactNumber || "";
      const email = profile.email || "";

      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || fullName,
        mobile: prev.mobile || mobile,
        email: prev.email || email,
      }));
    });
    return () => {
      active = false;
    };
  }, [profile]);

  // ================= CHANGE HANDLER =================

  const handleChange = (e) => {
    const { name, value } = e.target;

    let newValue = value;

    // Full name -> only letters and spaces
    if (name === "fullName") {
      newValue = value.replace(/[^a-zA-Z\s]/g, "");
    }

    // Mobile -> only numbers, maximum 15 digits (allows country codes)
    if (name === "mobile") {
      newValue = value.replace(/\D/g, "").slice(0, 15);
    }

    setFormData((prev) => ({
      ...prev,
      [name]: newValue,
    }));

    // Clear field error when user starts fixing it
    setErrors((prev) => ({
      ...prev,
      [name]: "",
    }));
  };

  // ================= VALIDATION =================

  const validateForm = () => {
    const newErrors = {};

    // Full name
    if (!formData.fullName.trim()) {
      newErrors.fullName = "Full name is required.";
    } else if (formData.fullName.trim().length < 2) {
      newErrors.fullName = "Please enter a valid name.";
    }

    // Mobile
    if (!formData.mobile.trim()) {
      newErrors.mobile = "Mobile number is required.";
    } else if (!/^\d{10,15}$/.test(formData.mobile)) {
      newErrors.mobile =
        "Enter a valid mobile number (10 to 15 digits).";
    }

    // Email
    if (!formData.email.trim()) {
      newErrors.email = "Email address is required.";
    } else if (
      !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(
        formData.email.trim()
      )
    ) {
      newErrors.email = "Enter a valid email address.";
    }

    // Goals
    if (!formData.goals.trim()) {
      newErrors.goals = "Please tell us about your goals.";
    } else if (formData.goals.trim().length < 10) {
      newErrors.goals = "Please provide a little more detail.";
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  // ================= PAYMENT =================

const handlePayment = async () => {
  if (isProcessingPayment || isCheckingProfile || !validateForm()) return;
  if (!selectedPlan?.planId) {
    setPaymentError("Select an available Career Support plan before continuing.");
    return;
  }

  setPaymentError("");
  const gateResult = await ensureProfileComplete();
  if (!gateResult.allowed) {
    if (gateResult.message) {
      setPaymentError(gateResult.message);
    }
    return;
  }

  setIsProcessingPayment(true);

  try {
    const sdkLoaded = await loadRazorpay();
    if (!sdkLoaded) {
      throw new Error(
        "Could not load the payment window. Check your internet connection and try again.",
      );
    }

    const consultationResponse = await createConsultationDetails({
      fullName: formData.fullName.trim(),
      mobileNumber: formData.mobile,
      emailAddress: formData.email.trim(),
      goalsAndChallenges: formData.goals.trim(),
    });
    if (!consultationResponse.success) {
      if (handleProfileGateError(consultationResponse)) {
        setIsProcessingPayment(false);
        return;
      }
      throw new Error(
        consultationResponse.message ||
          "Could not save your consultation details.",
      );
    }

    const consultationId = consultationResponse.data?.data?._id;
    if (!consultationId) {
      throw new Error("The server did not return your consultation reference.");
    }

    const paymentResponse = await createPaymentOrder(
      consultationId,
      selectedPlan.planId,
      selectedPlan.priceAmount,
    );
    if (!paymentResponse.success) {
      if (handleProfileGateError(paymentResponse)) {
        setIsProcessingPayment(false);
        return;
      }
      // The admin changed the price after this page loaded: show the new price, charge nothing.
      if (paymentResponse.error?.code === "PRICE_CHANGED") onPriceChanged?.();
      throw new Error(paymentResponse.message || "Could not start your payment.");
    }

    const order = paymentResponse.data?.data;
    if (!order?.id) {
      throw new Error("The server did not return a payment order.");
    }

    const razorpayKey =
      order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || order.key;
    if (!razorpayKey) {
      throw new Error("Razorpay is not configured. Please contact support.");
    }
    if (!window.Razorpay) {
      throw new Error("Payment checkout did not load. Please try again.");
    }

    const navigateToDashboard = async (razorpayResponse) => {
      try {
        const verificationResponse = await verifyPayment({
          razorpay_order_id: razorpayResponse.razorpay_order_id,
          razorpay_payment_id: razorpayResponse.razorpay_payment_id,
          razorpay_signature: razorpayResponse.razorpay_signature,
        });
        if (!verificationResponse.success) {
          throw new Error(
            verificationResponse.message || "Payment verification failed.",
          );
        }

        if (typeof onSuccess === "function") {
          await onSuccess();
        }
        setShowPopup(false);
        await navigate("/student/career-support/dashboard", { replace: true });
      } catch (error) {
        console.error("Career Support payment verification failed:", error);
        setPaymentError(error.message || "Payment verification failed.");
        setIsProcessingPayment(false);
      }
    };

    const razorpay = new window.Razorpay({
      key: razorpayKey,
      amount: order.amount,
      currency: order.currency,
      name: "Hireshala",
      description: selectedPlan.name || "Career Support",
      order_id: order.id,
      prefill: {
        name: formData.fullName,
        email: formData.email,
        contact: formData.mobile,
      },
      handler: (razorpayResponse) => {
        setShowPopup(true);
        scheduleTimeout(() => {
          void navigateToDashboard(razorpayResponse).catch((error) => {
            console.error("Career Support payment handler failed:", error);
            setPaymentError(
              error.message || "Payment verification failed. Please try again.",
            );
            setIsProcessingPayment(false);
          });
        }, 1200);
      },
      modal: {
        ondismiss: () => setIsProcessingPayment(false),
      },
      theme: { color: "#0055FF" },
    });

    razorpay.on("payment.failed", (response) => {
      setPaymentError(
        response.error?.description || "Payment failed. Please try again.",
      );
      setIsProcessingPayment(false);
    });
    razorpay.open();
  } catch (error) {
    if (handleProfileGateError(error)) {
      setIsProcessingPayment(false);
      return;
    }
    console.error("Career Support payment flow failed:", error);
    setPaymentError(error.message || "Could not start payment. Please try again.");
    setIsProcessingPayment(false);
  }
};
  return (
    <>
      {/* ================= FORM CARD ================= */}

      <div className="rounded-[24px] border border-[#C7D0E0] bg-white p-5">

        {/* ================= HEADER ================= */}

        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E2E9FF] text-[#0048B5]">
            <ClipboardList size={23} />
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold text-[#172033]">
                Consultation Details
              </h2>
              {selectedPlan && (
                <span className="rounded-full bg-[#E2E9FF] px-2.5 py-0.5 text-xs font-semibold text-[#0048B5]">
                  {selectedPlan.name} • {selectedPlan.price}
                </span>
              )}
            </div>

            <p className="mt-1 text-xs text-[#667085]">
              Provide your profile coordinates and schedule your preferred
              timeline below.
            </p>
          </div>
        </div>

        {/* ================= NAME + MOBILE ================= */}

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">

          <InputField
            label="FULL NAME"
            name="fullName"
            value={formData.fullName}
            onChange={handleChange}
            placeholder="Enter your full name"
            icon={<UserRound size={17} />}
            error={errors.fullName}
          />

          <InputField
            label="MOBILE NUMBER"
            name="mobile"
            value={formData.mobile}
            onChange={handleChange}
            placeholder="Enter your mobile number"
            icon={<Phone size={17} />}
            error={errors.mobile}
            type="tel"
          />

        </div>

        {/* ================= EMAIL ================= */}

        <div className="mt-4">
          <InputField
            label="EMAIL ADDRESS"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleChange}
            placeholder="Enter your email address"
            icon={<Mail size={17} />}
            error={errors.email}
          />
        </div>

        {/* ================= GOALS ================= */}

        <div className="mt-4">

          <label
            htmlFor="goals"
            className="mb-2 block text-xs font-semibold tracking-wide text-[#526078]"
          >
            TELL US ABOUT YOUR GOALS & CHALLENGES
          </label>

          <div className="relative">

            <FileText
              size={18}
              className="absolute left-4 top-4 text-[#72798A]"
            />

            <textarea
              id="goals"
              name="goals"
              value={formData.goals}
              onChange={handleChange}
              maxLength={500}
              placeholder=""
              className={`
                min-h-[145px]
                w-full
                resize-none
                rounded-xl
                border
                ${
                  errors.goals
                    ? "border-red-500"
                    : "border-[#BCC6DA]"
                }
                bg-[#F4F5FF]
                py-4 pl-12 pr-4
                text-sm
                text-[#667085]
                outline-none
                focus:border-[#0055FF]
              `}
            />

            <span className="absolute bottom-3 right-4 text-[10px] text-[#667085]">
              {formData.goals.length} / 500
            </span>

          </div>

          {errors.goals && (
            <p className="mt-1.5 text-xs font-medium text-red-500">
              {errors.goals}
            </p>
          )}

        </div>

        {/* ================= PAYMENT ================= */}

        {paymentError && (
          <p role="alert" className="mt-3 text-sm font-medium text-red-600">
            {paymentError}
          </p>
        )}

        <button
          type="button"
          onClick={() => {
            void handlePayment();
          }}
          disabled={isProcessingPayment || isCheckingProfile}
          className="
            mt-5
            flex w-full
            items-center justify-center
            gap-4
            rounded-xl
            bg-gradient-to-r
            from-[#0868ED]
            to-[#0036A7]
            px-6 py-4
            text-base font-medium
            text-white
            transition
            hover:opacity-90
            disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer
          "
        >
          {isProcessingPayment ? (
            <>
              <Loader2 size={21} className="animate-spin text-white shrink-0" />
              <span>Processing Payment...</span>
            </>
          ) : (
            <>
              <span>Proceed to Payment</span>
              <ArrowRight size={21} className="shrink-0" />
            </>
          )}
        </button>

      </div>

      {/* ================= POPUP ================= */}

      {showPopup && (
        <CareerGuidancePopup
          onClose={() => setShowPopup(false)}
        />
      )}

      <ProfileIncompleteModal
        isOpen={isProfileModalOpen}
        onClose={closeProfileModal}
      />
    </>
  );
};

/* =========================================================
   INPUT COMPONENT
========================================================= */

const InputField = ({
  label,
  icon,
  name,
  value,
  onChange,
  placeholder,
  type = "text",
  error,
}) => {
  return (
    <div>

      {/* name is unique per field, so it doubles as the input's id */}
      <label
        htmlFor={name}
        className="mb-2 block text-xs font-semibold tracking-wide text-[#526078]"
      >
        {label}
      </label>

      <div className="relative">

        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[#72798A]">
          {icon}
        </span>

        <input
          id={name}
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className={`
            w-full
            rounded-xl
            border
            ${
              error
                ? "border-red-500"
                : "border-[#BCC6DA]"
            }
            bg-[#F4F5FF]
            py-3.5
            pl-12
            pr-4
            text-sm
            outline-none
            focus:border-[#0055FF]
          `}
        />

      </div>

      {error && (
        <p className="mt-1.5 text-xs font-medium text-red-500">
          {error}
        </p>
      )}

    </div>
  );
};

export default ConsultationForm;