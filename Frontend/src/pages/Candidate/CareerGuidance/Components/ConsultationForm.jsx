import { useState, useEffect, useMemo } from "react";
import { useSafeTimeout } from "../../../../hooks/useSafeTimeout";
import { Loader2 } from "lucide-react";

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

const SELECT_FIELDS = [
  [
    "candidateType",
    "Candidate Type",
    "Select candidate type",
    false,
    ["College Student", "Recent Graduate", "Fresher", "Working Professional"],
  ],
  [
    "qualification",
    "Qualification / Course",
    "Select qualification",
    false,
    [
      "B.Tech / B.E.",
      "BCA / MCA",
      "BBA / MBA",
      "B.Sc. / M.Sc.",
      "B.Com. / M.Com.",
      "BA / MA",
      "Diploma",
      "Other",
    ],
  ],
  [
    "preferredDomain",
    "Preferred Career Domain",
    "Select career domain",
    false,
    [
      "Software Development",
      "Web Development",
      "AI & Machine Learning",
      "Data Science",
      "Digital Marketing",
      "Business Development",
      "Human Resources",
      "Finance",
      "Other / Not Sure",
    ],
  ],
  [
    "careerStatus",
    "Current Career Status",
    "Select current status",
    false,
    [
      "Looking for Internship",
      "Looking for Fresher Job",
      "Looking for Experienced Job",
      "Exploring Career Options",
    ],
  ],
  [
    "supportNeeded",
    "What support do you need?",
    "Select your primary support requirement",
    true,
    [
      "Career Guidance",
      "Resume Building",
      "Profile Improvement",
      "Interview Preparation",
      "Mock Interviews",
      "Job & Internship Assistance",
      "Domain Selection",
      "Multiple Support Services",
    ],
  ],
  [
    "preferredContactMethod",
    "Preferred Contact Method",
    "Choose contact method",
    true,
    ["WhatsApp", "Phone Call", "Email"],
  ],
].map(([name, label, placeholder, fullWidth, options]) => ({
  name,
  label,
  placeholder,
  fullWidth,
  options,
}));

const DEFAULT_FALLBACK_PLANS = [
  ["oneMonth", "1 Month Plan", "1 Month", 199, 2],
  ["threeMonths", "3 Months Plan", "3 Months", 499, 5],
  ["sixMonths", "6 Months Plan", "6 Months", 599, 10],
  ["oneYear", "1 Year Plan", "1 Year", 999, 20],
].map(([planId, name, duration, priceAmount, totalSessions]) => ({
  planId,
  name,
  duration,
  priceAmount,
  totalSessions,
}));

const getPlanPriceNumber = (plan) => {
  if (!plan) return 0;
  if (Number.isFinite(plan.priceAmount)) return plan.priceAmount;
  if (Number.isFinite(plan.price)) return plan.price;
  const parsed = Number(String(plan.price || "").replace(/[^\d.]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
};

const formatInr = (amount) => `₹${Number(amount || 0).toLocaleString("en-IN")}`;

const extractProfileDefaults = (profile) => {
  const fullName =
    [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() ||
    profile.name ||
    "";
  const rawMobile = String(profile.personal?.contactNumber || "").replace(/\D/g, "");
  return {
    fullName,
    mobile: rawMobile.length >= 10 ? rawMobile.slice(-10) : rawMobile,
    email: profile.email || "",
  };
};

const ConsultationForm = ({
  plans,
  selectedPlan,
  onSelectPlan,
  onSuccess,
  onPriceChanged,
}) => {
  const scheduleTimeout = useSafeTimeout();
  const [formData, setFormData] = useState({
    fullName: "",
    mobile: "",
    email: "",
    candidateType: "",
    qualification: "",
    preferredDomain: "",
    careerStatus: "",
    supportNeeded: "",
    goals: "",
    preferredContactMethod: "",
    termsAccepted: false,
  });

  const [localSelectedPlanId, setLocalSelectedPlanId] = useState(
    selectedPlan?.planId || selectedPlan?.id || "",
  );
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

  const availablePlans = useMemo(() => {
    if (Array.isArray(plans) && plans.length > 0) return plans;
    return selectedPlan ? [selectedPlan] : DEFAULT_FALLBACK_PLANS;
  }, [plans, selectedPlan]);

  const incomingPlanId = selectedPlan?.planId || selectedPlan?.id || "";
  const [prevIncomingPlanId, setPrevIncomingPlanId] = useState(incomingPlanId);
  if (incomingPlanId && incomingPlanId !== prevIncomingPlanId) {
    setPrevIncomingPlanId(incomingPlanId);
    setLocalSelectedPlanId(incomingPlanId);
  }

  const activePlan = useMemo(
    () =>
      availablePlans.find(
        (plan) => (plan.planId || plan.id) === localSelectedPlanId,
      ) ||
      selectedPlan ||
      null,
    [availablePlans, localSelectedPlanId, selectedPlan],
  );

  useEffect(() => {
    if (!profile || Object.keys(profile).length === 0) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const defaults = extractProfileDefaults(profile);
      setFormData((prev) => ({
        ...prev,
        fullName: prev.fullName || defaults.fullName,
        mobile: prev.mobile || defaults.mobile,
        email: prev.email || defaults.email,
      }));
    });
    return () => {
      active = false;
    };
  }, [profile]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let nextValue = type === "checkbox" ? checked : value;

    if (name === "fullName") nextValue = value.replace(/[^a-zA-Z\s]/g, "").slice(0, 100);
    if (name === "mobile") nextValue = value.replace(/\D/g, "").slice(0, 10);
    if (name === "goals") nextValue = value.slice(0, 500);

    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handlePlanChange = (plan) => {
    setLocalSelectedPlanId(plan.planId || plan.id);
    setErrors((prev) => ({ ...prev, plan: "" }));
    setPaymentError("");
    onSelectPlan?.(plan);
  };

  const validateForm = () => {
    const newErrors = {};
    const trimmedName = formData.fullName.trim();
    const trimmedEmail = formData.email.trim();

    if (!trimmedName) newErrors.fullName = "Full name is required.";
    else if (trimmedName.length < 2) {
      newErrors.fullName = "Please enter a valid name (at least 2 characters).";
    }

    if (!formData.mobile.trim()) newErrors.mobile = "Mobile number is required.";
    else if (!/^[6-9]\d{9}$/.test(formData.mobile)) {
      newErrors.mobile = "Enter a valid 10-digit mobile number starting with 6-9.";
    }

    if (!trimmedEmail) newErrors.email = "Email address is required.";
    else if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(trimmedEmail)) {
      newErrors.email = "Enter a valid email address.";
    }

    for (const field of SELECT_FIELDS) {
      if (!formData[field.name]) {
        newErrors[field.name] = `Please select ${field.label.toLowerCase()}.`;
      }
    }

    if (formData.goals.trim().length > 500) {
      newErrors.goals = "Career goals must be 500 characters or fewer.";
    }
    if (!activePlan?.planId && !activePlan?.id) {
      newErrors.plan = "Please select a Career Support plan.";
    }
    if (!formData.termsAccepted) {
      newErrors.termsAccepted =
        "Please accept Hireshala's Terms & Conditions and Privacy Policy.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const completeVerification = async (razorpayResponse) => {
    try {
      const verificationResponse = await verifyPayment({
        razorpay_order_id: razorpayResponse.razorpay_order_id,
        razorpay_payment_id: razorpayResponse.razorpay_payment_id,
        razorpay_signature: razorpayResponse.razorpay_signature,
      });
      if (!verificationResponse.success) {
        throw new Error(verificationResponse.message || "Payment verification failed.");
      }
      if (typeof onSuccess === "function") await onSuccess();
      setShowPopup(false);
      await navigate("/student/career-support/dashboard", { replace: true });
    } catch (error) {
      console.error("Career Support payment verification failed:", error);
      setPaymentError(error.message || "Payment verification failed.");
      setIsProcessingPayment(false);
    }
  };

  const handlePayment = async (e) => {
    if (e) e.preventDefault();
    if (isProcessingPayment || isCheckingProfile || !validateForm()) return;

    const planId = activePlan?.planId || activePlan?.id;
    const planPrice = getPlanPriceNumber(activePlan);
    if (!planId) {
      setPaymentError("Select an available Career Support plan before continuing.");
      return;
    }

    setPaymentError("");
    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) {
      if (gateResult.message) setPaymentError(gateResult.message);
      return;
    }

    setIsProcessingPayment(true);
    try {
      if (!(await loadRazorpay())) {
        throw new Error(
          "Could not load the payment window. Check your internet connection and try again.",
        );
      }

      const consultationResponse = await createConsultationDetails({
        fullName: formData.fullName.trim(),
        mobileNumber: formData.mobile,
        emailAddress: formData.email.trim(),
        candidateType: formData.candidateType,
        qualification: formData.qualification,
        preferredDomain: formData.preferredDomain,
        careerStatus: formData.careerStatus,
        supportNeeded: formData.supportNeeded,
        goalsAndChallenges: formData.goals.trim(),
        preferredContactMethod: formData.preferredContactMethod,
        termsAccepted: formData.termsAccepted,
      });
      if (!consultationResponse.success) {
        if (handleProfileGateError(consultationResponse)) {
          setIsProcessingPayment(false);
          return;
        }
        throw new Error(
          consultationResponse.message || "Could not save your consultation details.",
        );
      }

      const consultationId = consultationResponse.data?.data?._id;
      if (!consultationId) {
        throw new Error("The server did not return your consultation reference.");
      }

      const paymentResponse = await createPaymentOrder(consultationId, planId, planPrice);
      if (!paymentResponse.success) {
        if (handleProfileGateError(paymentResponse)) {
          setIsProcessingPayment(false);
          return;
        }
        if (paymentResponse.error?.code === "PRICE_CHANGED") onPriceChanged?.();
        throw new Error(paymentResponse.message || "Could not start your payment.");
      }

      const order = paymentResponse.data?.data;
      if (!order?.id) throw new Error("The server did not return a payment order.");

      const razorpayKey =
        order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || order.key;
      if (!razorpayKey) throw new Error("Razorpay is not configured. Please contact support.");
      if (!window.Razorpay) throw new Error("Payment checkout did not load. Please try again.");

      const razorpay = new window.Razorpay({
        key: razorpayKey,
        amount: order.amount,
        currency: order.currency,
        name: "Hireshala",
        description: activePlan.name || "Career Support",
        order_id: order.id,
        prefill: {
          name: formData.fullName,
          email: formData.email,
          contact: formData.mobile,
        },
        handler: (razorpayResponse) => {
          setShowPopup(true);
          scheduleTimeout(() => void completeVerification(razorpayResponse), 1200);
        },
        modal: { ondismiss: () => setIsProcessingPayment(false) },
        theme: { color: "#2563eb" },
      });

      razorpay.on("payment.failed", (response) => {
        setPaymentError(
          response.error?.description || "Payment failed. Please try again.",
        );
        setIsProcessingPayment(false);
      });
      razorpay.open();
    } catch (error) {
      if (!handleProfileGateError(error)) {
        console.error("Career Support payment flow failed:", error);
        setPaymentError(
          error.message || "Could not start payment. Please try again.",
        );
      }
      setIsProcessingPayment(false);
    }
  };

  const activePrice = getPlanPriceNumber(activePlan);
  const activeDuration = activePlan?.duration || activePlan?.supportDuration || "—";
  const activeSessions = Number.isInteger(activePlan?.totalSessions)
    ? `${activePlan.totalSessions} ${activePlan.totalSessions === 1 ? "Session" : "Sessions"}`
    : "—";

  const summaryRows = [
    ["Selected Plan", activePlan ? activePlan.name || activePlan.planName : "Not selected"],
    ["Plan Duration", activeDuration],
    ["Included Guidance Sessions", activeSessions],
  ];

  return (
    <>
      <div className="overflow-hidden rounded-[16px] border border-[#e2e8f0] bg-white text-[#172033] font-['Inter',Arial,sans-serif]">
        <header className="border-b border-[#e2e8f0] px-5 py-6 sm:px-8 sm:py-7 pr-14">
          <div className="text-[11px] font-extrabold uppercase tracking-[1.2px] text-[#2563eb]">
            Career Support Program
          </div>
          <h1 className="my-2 text-[22px] font-bold leading-tight text-[#172033] sm:text-[27px]">
            Start Your Career with the Right Guidance
          </h1>
          <p className="m-0 text-sm leading-relaxed text-[#64748b]">
            Share your details and career goals to enroll in Hireshala Career
            Support. Our team will help you plan your next career steps.
          </p>
        </header>

        <main className="px-5 py-6 sm:px-8 sm:py-7">
          <form onSubmit={handlePayment} noValidate>
            <h2 className="mb-4 text-base font-bold text-[#172033]">
              Candidate Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                label="Full Name"
                name="fullName"
                value={formData.fullName}
                onChange={handleChange}
                placeholder="Enter your full name"
                maxLength={100}
                required
                error={errors.fullName}
              />

              <FormInput
                label="Mobile Number"
                name="mobile"
                type="tel"
                value={formData.mobile}
                onChange={handleChange}
                placeholder="10-digit mobile number"
                maxLength={10}
                required
                error={errors.mobile}
              />

              <FormInput
                label="Email Address"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter your email address"
                maxLength={254}
                fullWidth
                required
                error={errors.email}
              />

              {SELECT_FIELDS.slice(0, 5).map((field) => (
                <FormSelect
                  key={field.name}
                  field={field}
                  value={formData[field.name]}
                  onChange={handleChange}
                  error={errors[field.name]}
                />
              ))}

              <FormField
                label="Tell us about your career goals"
                name="goals"
                fullWidth
                optionalLabel="(Optional)"
                error={errors.goals}
                hint={
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#64748b]">
                    <span>Maximum 500 characters.</span>
                    <span>{formData.goals.length} / 500</span>
                  </div>
                }
              >
                <textarea
                  id="goals"
                  name="goals"
                  value={formData.goals}
                  onChange={handleChange}
                  maxLength={500}
                  placeholder="Briefly describe your career goals or challenges..."
                  className={`${controlClassName(errors.goals)} min-h-[90px] resize-y`}
                />
              </FormField>

              <FormSelect
                field={SELECT_FIELDS[5]}
                value={formData.preferredContactMethod}
                onChange={handleChange}
                error={errors.preferredContactMethod}
              />
            </div>

            <div className="my-6 h-px bg-[#e2e8f0]" />

            <h2 className="mb-4 text-base font-bold text-[#172033]">
              Choose Your Career Support Plan
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {availablePlans.map((plan) => {
                const planId = plan.planId || plan.id;
                const isChecked = (activePlan?.planId || activePlan?.id) === planId;
                const price = getPlanPriceNumber(plan);
                const sessions = plan.totalSessions;

                return (
                  <label
                    key={planId}
                    className={`block cursor-pointer rounded-[10px] border p-3.5 transition ${
                      isChecked
                        ? "border-[1.5px] border-[#2563eb] bg-[#f4f7ff]"
                        : "border-[#e2e8f0] bg-white hover:border-[#cbd5e1]"
                    }`}
                  >
                    <div className="flex items-center">
                      <input
                        type="radio"
                        name="plan"
                        value={planId}
                        checked={isChecked}
                        onChange={() => handlePlanChange(plan)}
                        className="mr-2 accent-[#2563eb]"
                      />
                      <span className="text-sm font-bold text-[#172033]">
                        {plan.name || plan.planName}
                      </span>
                    </div>
                    <div className="mt-2 text-[19px] font-extrabold text-[#2563eb]">
                      {formatInr(price)}
                    </div>
                    <div className="mt-1 text-xs text-[#64748b]">
                      {Number.isInteger(sessions)
                        ? `${sessions} guidance ${sessions === 1 ? "session" : "sessions"}`
                        : plan.duration || ""}
                    </div>
                  </label>
                );
              })}
            </div>
            {errors.plan && (
              <p className="mt-2 text-xs font-medium text-red-600">{errors.plan}</p>
            )}

            <div className="mt-6 rounded-xl border border-[#e1e9ff] bg-[#f7f9ff] p-5">
              <div className="mb-3.5 text-[15px] font-bold text-[#172033]">
                Payment Summary
              </div>

              {summaryRows.map(([label, value]) => (
                <div
                  key={label}
                  className="my-2.5 flex justify-between gap-4 text-[13px] text-[#475569]"
                >
                  <span>{label}</span>
                  <strong className="text-[#172033]">{value}</strong>
                </div>
              ))}

              <div className="mt-3.5 flex justify-between gap-4 border-t border-[#dbe4f5] pt-3.5 text-base font-extrabold text-[#172033]">
                <span>Total Payable</span>
                <strong className="text-[21px] text-[#2563eb]">
                  {formatInr(activePrice)}
                </strong>
              </div>

              <div className="mt-4 rounded-[9px] bg-[#eff6ff] px-3.5 py-3 text-xs leading-relaxed text-[#1e40af]">
                Your Career Support plan includes career guidance and the
                selected support services for the chosen duration. Job or
                internship opportunities depend on your profile and
                availability.
              </div>
            </div>

            <div className="my-5">
              <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#475569]">
                <input
                  type="checkbox"
                  name="termsAccepted"
                  checked={formData.termsAccepted}
                  onChange={handleChange}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#2563eb]"
                />
                <span>
                  I confirm that the information provided is accurate and agree
                  to Hireshala&apos;s Terms &amp; Conditions and Privacy Policy.
                </span>
              </label>
              {errors.termsAccepted && (
                <p className="mt-1.5 text-xs font-medium text-red-600">
                  {errors.termsAccepted}
                </p>
              )}
            </div>

            {paymentError && (
              <p role="alert" className="mb-3 text-sm font-medium text-red-600">
                {paymentError}
              </p>
            )}

            <button
              type="submit"
              disabled={isProcessingPayment || isCheckingProfile}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[9px] bg-[#2563eb] px-5 py-3.5 text-[15px] font-bold text-white transition hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isProcessingPayment ? (
                <>
                  <Loader2 size={18} className="shrink-0 animate-spin" />
                  <span>Processing Payment...</span>
                </>
              ) : activePlan ? (
                `Proceed to Pay ${formatInr(activePrice)}`
              ) : (
                "Proceed to Payment"
              )}
            </button>
          </form>
        </main>

        <footer className="border-t border-[#e2e8f0] bg-[#fafcff] px-6 py-4 text-center text-[11px] text-[#64748b]">
          © 2026 Hireshala. All rights reserved.
        </footer>
      </div>

      {showPopup && <CareerGuidancePopup onClose={() => setShowPopup(false)} />}

      <ProfileIncompleteModal
        isOpen={isProfileModalOpen}
        onClose={closeProfileModal}
      />
    </>
  );
};

const controlClassName = (error) =>
  `w-full rounded-lg border bg-white px-3.5 py-3 text-sm text-[#172033] outline-none transition focus:border-[#2563eb] focus:ring-3 focus:ring-[#2563eb]/10 ${
    error ? "border-red-500" : "border-[#dbe2ec]"
  }`;

const FormField = ({
  label,
  name,
  fullWidth = false,
  required = false,
  optionalLabel,
  error,
  hint,
  children,
}) => (
  <div className={fullWidth ? "sm:col-span-2" : ""}>
    <label
      htmlFor={name}
      className="mb-2 block text-[13px] font-semibold text-[#172033]"
    >
      {label}{" "}
      {required && <span className="text-[#dc2626]">*</span>}
      {optionalLabel && (
        <span className="font-normal text-[#64748b]">{optionalLabel}</span>
      )}
    </label>
    {children}
    {hint}
    {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
  </div>
);

const FormInput = ({
  label,
  name,
  type = "text",
  value,
  onChange,
  placeholder,
  maxLength,
  fullWidth = false,
  required = false,
  error,
}) => (
  <FormField
    label={label}
    name={name}
    fullWidth={fullWidth}
    required={required}
    error={error}
  >
    <input
      id={name}
      type={type}
      name={name}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      maxLength={maxLength}
      className={controlClassName(error)}
    />
  </FormField>
);

const FormSelect = ({ field, value, onChange, error }) => (
  <FormField
    label={field.label}
    name={field.name}
    fullWidth={field.fullWidth}
    required
    error={error}
  >
    <select
      id={field.name}
      name={field.name}
      value={value}
      onChange={onChange}
      className={controlClassName(error)}
    >
      <option value="">{field.placeholder}</option>
      {field.options.map((opt) => (
        <option key={opt} value={opt}>
          {opt}
        </option>
      ))}
    </select>
  </FormField>
);

export default ConsultationForm;
