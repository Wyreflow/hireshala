import PaymentApprovalModal from "../../../../../components/Common_ui/Modal/PaymentApprovalModal";
import PaymentProcessingOverlay from "../../../../../components/Common_ui/Modal/PaymentProcessingOverlay";
import {
  startOverlayTimer,
  waitMinimumOverlayDuration,
} from "../../../../../utils/helper/paymentOverlayTiming";
import ProfileIncompleteModal from "../../../../../components/Common_ui/Modal/ProfileIncompleteModal";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  Loader2,
  Lock,
  Mail,
  Phone,
  Rocket,
  User,
  UserCheck,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
import { useProfilePrefillSync } from "../../../../../hooks/useProfilePrefillSync";
import {
  usePurchaseModalLifecycle,
  usePurchaseProfileGate,
} from "../../../../../hooks/usePurchaseProfileGate";
import { loadRazorpay, dismissRazorpayCheckout, shouldUseApprovalBypass } from "../../../../../utils/helper/loadRazorpay";
import {
  createCareerLaunchpadOrder,
  getCareerLaunchpadQuote,
  verifyCareerLaunchpadPayment,
} from "../../../../../services/student/corporateLaunchpadPayment.service";
import {
  formatLaunchpadPricing,
  mergeLaunchpadQuote,
} from "../utils/launchpadPricing";
import {
  DiscountPercentBadge,
  OfferCountdownBadge,
} from "../../../../../components/InternshipDiscountBadges";
import CouponApplyBox from "../../../../../components/CouponApplyBox";
import ReferralCodeApplyBox from "../../../../../components/ReferralCodeApplyBox";
import { formatProgramCurrency } from "../../../../../utils/internshipPricing";
import { tokenStorage } from "../../../../../utils/helper/tokenStorage";

const CANDIDATE_TYPE_OPTIONS = [
  "College Student",
  "Recent Graduate",
  "Fresher",
  "Working Professional",
];

const QUALIFICATION_OPTIONS = [
  "B.Tech / B.E.",
  "BCA",
  "MCA",
  "BBA",
  "MBA",
  "B.Sc.",
  "M.Sc.",
  "B.Com.",
  "M.Com.",
  "BA / MA",
  "Diploma",
  "Other",
];

const JOINING_AVAILABILITY_OPTIONS = [
  "Immediately",
  "Within 15 Days",
  "Within 1 Month",
  "Within 2 Months",
  "Within 3 Months",
  "After 3 Months",
];

// Active profiles configured by admin on the Corporate Launchpad Profiles page.
const readProfiles = (programData) =>
  (Array.isArray(programData?.profiles) ? programData.profiles : [])
    .filter((profile) => profile?.isActive !== false)
    .map((profile) => ({
      name: String(profile?.profileName || "").trim(),
      locationAndWorkmode: String(profile?.locationAndWorkmode || "").trim(),
      description: String(profile?.description || "").trim(),
    }))
    .filter((profile) => profile.name);

// "Hybrid, On-site | Bengaluru, Pune" -> ["12 Months", "Hybrid, On-site", "Bengaluru, Pune"]
const buildProfilePills = (profile, programData) => {
  const [workmode, places] = profile.locationAndWorkmode
    .split("|")
    .map((part) => part.trim());
  const duration = Number(programData?.programDuration);

  return [duration > 0 ? `${duration} Months` : "", workmode, places].filter(Boolean);
};

const inputCls =
  "w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition";
const selectCls = `${inputCls} appearance-none pr-10`;
const errCls = "text-[11.5px] font-medium text-rose-600 mt-1";

const isValidEmail = (value) => {
  const email = value.trim();
  const at = email.indexOf("@");
  const dot = email.lastIndexOf(".");
  return (
    at > 0 &&
    !email.slice(at + 1).includes("@") &&
    dot > at + 1 &&
    dot < email.length - 1 &&
    !/\s/.test(email)
  );
};

const isPricingError = (error) => {
  const status = error?.response?.status;
  const code = error?.response?.data?.code;
  return (
    status === 503 ||
    code === "PRICING_NOT_CONFIGURED" ||
    code === "PRICING_UNAVAILABLE" ||
    code === "PRICING_INVALID"
  );
};

function SelectChevron() {
  return (
    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 border-x-[5px] border-x-transparent border-t-[6px] border-t-slate-600" />
  );
}

export default function CorporateRegistrationModal({ isOpen, onClose, programData }) {
  const navigate = useNavigate();
  const { profile, isLoading: isProfileLoading } = useCandidateProfile({
    enabled: isOpen,
  });
  const {
    isProfileModalOpen,
    isCheckingProfile,
    closeProfileModal,
    ensureProfileComplete,
    handleProfileGateError,
    confirmGatedApproval,
  } = usePurchaseProfileGate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [appliedReferral, setAppliedReferral] = useState(null);
  const [draftReferralCode, setDraftReferralCode] = useState("");

  const pricing = mergeLaunchpadQuote(quote, programData);
  const isPricingReady = pricing.isConfigured && pricing.amount > 0;

  const {
    formattedTotal: formattedProgramFee,
    formattedActualTotal,
    discountPctLabel,
    offerDaysLabel,
    formattedReg,
    formattedAmount,
    formattedRemaining,
  } = formatLaunchpadPricing(pricing);

  const remainingAfterCoupon =
    appliedCoupon && pricing.isConfigured && pricing.remainingFee !== null
      ? Math.max(
          0,
          Number(pricing.remainingFee) - Number(appliedCoupon.discountAmount || 0)
        )
      : pricing.remainingFee;
  const formattedRemainingAfterCoupon =
    appliedCoupon && pricing.isConfigured && remainingAfterCoupon !== null
      ? formatProgramCurrency(remainingAfterCoupon, pricing.currency || "INR")
      : formattedRemaining;
  const programName = programData?.name || "Corporate Launchpad";
  const programDuration = Number(programData?.programDuration) > 0 ? Number(programData.programDuration) : 12;
  const deploymentCommitment = Number(programData?.deploymentCommitment) > 0 ? Number(programData.deploymentCommitment) : 60;
  const profiles = useMemo(() => readProfiles(programData), [programData]);

  const [form, setForm] = useState({
    fullName: "",
    mobileNo: "",
    emailId: "",
    candidateType: "",
    qualification: "",
    careerDomain: "",
    joiningAvailability: "",
    terms: false,
  });
  const [errors, setErrors] = useState({});

  const lockedEmail = tokenStorage.resolveAuthenticatedEmail(profile);
  const isEmailLocked = Boolean(lockedEmail);
  const effectiveEmail = isEmailLocked ? lockedEmail : form.emailId;
  const emailReadOnlyClass = isEmailLocked
    ? "bg-slate-100 text-slate-600 cursor-not-allowed focus:bg-slate-100"
    : "";
  const emailErrorClass = errors.emailId ? "border-rose-500" : "";

  const setField = (name, value) => {
    if (name === "emailId" && isEmailLocked) {
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const validateForm = () => {
    const next = {};
    if (form.fullName.trim().length < 2) next.fullName = "Please enter your full name (minimum 2 characters).";
    if (!/^[6-9]\d{9}$/.test(form.mobileNo)) next.mobileNo = "Please enter a valid 10-digit Indian mobile number.";
    if (!isValidEmail(effectiveEmail)) next.emailId = "Please enter a valid email address.";
    if (!form.candidateType) next.candidateType = "Please select your candidate type.";
    if (!form.qualification) next.qualification = "Please select your qualification or course.";
    if (profiles.length > 0 && !profiles.some((p) => p.name === form.careerDomain)) {
      next.careerDomain = "Please select your preferred career domain.";
    }
    if (!form.joiningAvailability) next.joiningAvailability = "Please select when you can start.";
    if (!form.terms) next.terms = "Please accept the Terms & Conditions to proceed.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const selectedProfile = profiles.find((p) => p.name === form.careerDomain);

  useProfilePrefillSync({
    isOpen,
    isProfileLoading,
    profile,
    emailField: "emailId",
    setForm,
  });

  usePurchaseModalLifecycle({
    isOpen,
    isSubmitting,
    isProfileModalOpen,
    onClose,
  });

  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;

    void Promise.resolve()
      .then(async () => {
        if (cancelled) return;
        setActiveOrder(null);
        setShowPaymentConfirm(false);
        setQuote(null);
        setQuoteFailed(false);
        setLoadingQuote(true);

        const response = await getCareerLaunchpadQuote();
        if (cancelled) return;

        const data = response?.data?.data;
        if (data) {
          setQuote(data);
        } else {
          setQuoteFailed(true);
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error("Failed to fetch Corporate Launchpad quote:", error);
        setQuoteFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingQuote(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, quoteAttempt]);

  if (!isOpen) return null;

  const effectiveReferralCode =
    appliedReferral?.code || draftReferralCode.trim().toUpperCase();

  const orderPayload = {
    profile: form.careerDomain || undefined,
    candidateType: form.candidateType,
    qualification: form.qualification,
    careerDomain: form.careerDomain || undefined,
    joiningAvailability: form.joiningAvailability,
    couponCode: appliedCoupon?.code || undefined,
    ...(effectiveReferralCode ? { referralCode: effectiveReferralCode } : {}),
  };

  const handlePayment = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const paymentResp = await createCareerLaunchpadOrder(orderPayload);
      const order = paymentResp?.data?.data || paymentResp?.data;

      if (!paymentResp?.data?.success && !order?.id) {
        if (handleProfileGateError(paymentResp)) {
          setIsSubmitting(false);
          return;
        }
        throw new Error(
          paymentResp?.data?.message || "Could not start the payment. Please try again."
        );
      }

      const orderAmount = Number(order?.amount);
      if (!Number.isFinite(orderAmount) || orderAmount <= 0) {
        setIsSubmitting(false);
        setQuote(null);
        setQuoteFailed(true);
        toast.error(
          "The Corporate Launchpad payment amount is not available right now. Please try again later."
        );
        return;
      }

      setActiveOrder(order);

      const razorpayKey = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (shouldUseApprovalBypass(order, razorpayKey)) {
        setIsSubmitting(false);
        setShowPaymentConfirm(true);
        return;
      }

      const sdkLoaded = await loadRazorpay();
      if (sdkLoaded && razorpayKey && window.Razorpay) {
        let razorpayInstance = null;

        const closeGatewayAndShowApproval = () => {
          dismissRazorpayCheckout(razorpayInstance);
          setIsSubmitting(false);
          setShowPaymentConfirm(true);
        };

        const razorpay = new window.Razorpay({
          key: razorpayKey,
          amount: order.amount,
          currency: order.currency || "INR",
          name: "Hireshala",
          description: "Corporate Launchpad Program Enrollment",
          order_id: order.id,
          theme: { color: "#083D9B" },
          modal: {
            confirm_close: false,
            ondismiss: () => {
              setIsGatewayOpen(false);
              setIsSubmitting(false);
            },
          },
          handler: async (razorpayResponse) => {
            setIsGatewayOpen(false);
            dismissRazorpayCheckout(razorpayInstance);
            await verifyAndRedirect(razorpayResponse);
          },
        });

        razorpayInstance = razorpay;

        razorpay.on("payment.failed", (err) => {
          console.log("Razorpay card payment failed, closing gateway and prompting approval:", err);
          setIsGatewayOpen(false);
          closeGatewayAndShowApproval();
        });

        setIsSubmitting(false);
        setIsGatewayOpen(true);
        razorpay.open();
      } else {
        setIsSubmitting(false);
        setShowPaymentConfirm(true);
      }
    } catch (error) {
      setIsSubmitting(false);
      if (handleProfileGateError(error)) {
        return;
      }
      console.error("Corporate Launchpad payment error:", error);

      if (isPricingError(error)) {
        setQuote(null);
        setQuoteFailed(true);
        toast.error(
          error?.response?.data?.message ||
            "Corporate Launchpad pricing is not available right now. Please try again later."
        );
        return;
      }

      if (String(error?.response?.data?.code || "").startsWith("COUPON_")) {
        setAppliedCoupon(null);
        toast.error(
          error?.response?.data?.message ||
            "Your coupon or voucher is no longer valid."
        );
        return;
      }

      if (String(error?.response?.data?.code || "").startsWith("REFERRAL_")) {
        setAppliedReferral(null);
        setDraftReferralCode("");
        toast.error(
          error?.response?.data?.message ||
            "This referral code cannot be applied."
        );
        return;
      }

      setShowPaymentConfirm(true);
    }
  };

  const handleProceed = async () => {
    if (isSubmitting || isCheckingProfile) return;
    if (!validateForm()) return;
    if (!isPricingReady) {
      toast.error(
        "Corporate Launchpad pricing is not available right now. Please try again later."
      );
      return;
    }
    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) return;
    void handlePayment();
  };

  const verifyAndRedirect = async (paymentData) => {
    setIsVerifyingPayment(true);
    const startedAt = startOverlayTimer();
    try {
      const verifyResp = await verifyCareerLaunchpadPayment({
        razorpay_order_id: paymentData.razorpay_order_id,
        razorpay_payment_id: paymentData.razorpay_payment_id,
        razorpay_signature: paymentData.razorpay_signature,
      });

      if (!verifyResp?.data?.success) {
        throw new Error(
          verifyResp?.data?.message || "Payment verification failed."
        );
      }

      await waitMinimumOverlayDuration(startedAt);

      toast.success("Payment successful! Complete your application.", {
        duration: 5000,
      });

      setShowPaymentConfirm(false);
      onClose();
      void navigate("/candidate/premium/corporate-launchpad/apply", {
        replace: true,
      });
    } catch (error) {
      console.error("Corporate Launchpad payment verification error:", error);
      toast.error(
        error?.response?.data?.message ||
          error?.message ||
          "Payment verification failed.",
        { duration: 6000 }
      );
    } finally {
      setIsVerifyingPayment(false);
      setIsSubmitting(false);
    }
  };

  const handleConfirmPaymentYes = () =>
    confirmGatedApproval({
      isBlocked: isSubmitting,
      activeOrder,
      createOrder: () => createCareerLaunchpadOrder(orderPayload),
      verifyOrder: verifyAndRedirect,
      setShowPaymentConfirm,
      setIsSubmitting,
      logLabel: "Corporate Launchpad payment error:",
      errorToast: "Could not process payment verification.",
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {!(isGatewayOpen || isVerifyingPayment) && (
        <>
          <button
            type="button"
            aria-label="Dismiss backdrop"
            tabIndex={-1}
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm cursor-default border-0"
            onClick={!isSubmitting ? onClose : undefined}
          />
          <dialog
            open
            className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto overflow-x-hidden bg-white text-slate-900 [color-scheme:light] rounded-[26px] p-0 shadow-2xl border border-slate-200 m-0 z-10 min-w-0 break-words [overflow-wrap:anywhere]"
            aria-labelledby="corporate-enrollment-title"
          >
        {/* Rich Blue Gradient Header with Enriched Icon */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#041F5E] via-[#06328A] to-[#0B52CC] border-b border-[#062873]/40 px-6 sm:px-7 py-5 text-white flex items-start justify-between gap-4 min-w-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-10 h-36 w-36 rounded-full opacity-25"
            style={{
              background: "radial-gradient(circle, #93C5FD 0%, transparent 70%)",
            }}
          />
          <div className="relative z-10 flex items-start gap-3.5 min-w-0 flex-1">
            <div className="h-10 w-10 rounded-lg bg-white/15 border border-white/25 shadow-inner text-white flex items-center justify-center shrink-0 mt-0.5">
              <Rocket className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-200">
                Corporate Launchpad · Registration
              </p>
              <h2 id="corporate-enrollment-title" className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
                Start Your Corporate Career Journey
              </h2>
              <p className="text-xs text-blue-100/90 mt-0.5 leading-relaxed">
                Share your details to begin your registration for the {programDuration}-month Corporate Launchpad program.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="relative z-10 shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/20 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition disabled:opacity-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        {!isPricingReady && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 sm:px-8 py-3 text-xs text-amber-800 leading-relaxed font-medium">
            {loadingQuote ? (
              "Loading the latest Corporate Launchpad fee..."
            ) : (
              <>
                {quoteFailed
                  ? "We could not load the fee. "
                  : "The fee is not available right now. "}
                <button
                  type="button"
                  onClick={() => setQuoteAttempt((attempt) => attempt + 1)}
                  className="font-semibold text-[#083D9B] underline cursor-pointer"
                >
                  Try again
                </button>
              </>
            )}
          </div>
        )}

        {/* Form Body */}
        <div className="px-6 sm:px-8 py-6 space-y-5 max-h-[60vh] overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#0052CC]" />
              <span>Personal &amp; Career Details</span>
            </h3>
            <span className="text-[11px] font-medium text-slate-500">
              * Required fields
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="cl-fullName" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span>Full Name <span className="text-rose-600">*</span></span>
              </label>
              <input
                id="cl-fullName"
                type="text"
                autoComplete="name"
                value={form.fullName}
                onChange={(e) => setField("fullName", e.target.value)}
                placeholder="Enter your full name"
                className={`${inputCls} ${errors.fullName ? "border-rose-500" : ""}`}
              />
              {errors.fullName && <p className={errCls}>{errors.fullName}</p>}
            </div>

            <div>
              <label htmlFor="cl-mobileNo" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>Mobile Number <span className="text-rose-600">*</span></span>
              </label>
              <div
                className={`flex rounded-lg border bg-slate-50 focus-within:bg-white focus-within:border-[#083D9B] focus-within:ring-2 focus-within:ring-[#083D9B]/15 overflow-hidden transition ${
                  errors.mobileNo ? "border-rose-500" : "border-slate-300"
                }`}
              >
                <span className="px-3.5 py-2.5 text-sm font-semibold text-slate-600 bg-slate-100 border-r border-slate-300 select-none">
                  +91
                </span>
                <input
                  id="cl-mobileNo"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  value={form.mobileNo}
                  onChange={(e) => setField("mobileNo", e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-transparent focus:outline-none"
                />
              </div>
              {errors.mobileNo && <p className={errCls}>{errors.mobileNo}</p>}
            </div>

            <div>
              <label htmlFor="cl-emailId" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                <span>Email Address <span className="text-rose-600">*</span></span>
              </label>
              <input
                id="cl-emailId"
                type="email"
                autoComplete="email"
                value={effectiveEmail}
                readOnly={isEmailLocked}
                onChange={(e) => setField("emailId", e.target.value)}
                onPaste={(e) => {
                  if (isEmailLocked) e.preventDefault();
                }}
                placeholder="Enter your email"
                className={`${inputCls} ${emailReadOnlyClass} ${emailErrorClass}`}
              />
              {errors.emailId && <p className={errCls}>{errors.emailId}</p>}
            </div>

            <div>
              <label htmlFor="cl-candidateType" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" />
                <span>Candidate Type <span className="text-rose-600">*</span></span>
              </label>
              <div className="relative">
                <select
                  id="cl-candidateType"
                  value={form.candidateType}
                  onChange={(e) => setField("candidateType", e.target.value)}
                  className={`${selectCls} ${errors.candidateType ? "border-rose-500" : ""}`}
                >
                  <option value="" disabled>Select candidate type</option>
                  {CANDIDATE_TYPE_OPTIONS.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <SelectChevron />
              </div>
              {errors.candidateType && <p className={errCls}>{errors.candidateType}</p>}
            </div>

            <div>
              <label htmlFor="cl-qualification" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Qualification / Course <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <select
                  id="cl-qualification"
                  value={form.qualification}
                  onChange={(e) => setField("qualification", e.target.value)}
                  className={`${selectCls} ${errors.qualification ? "border-rose-500" : ""}`}
                >
                  <option value="" disabled>Select qualification</option>
                  {QUALIFICATION_OPTIONS.map((q) => (
                    <option key={q} value={q}>{q}</option>
                  ))}
                </select>
                <SelectChevron />
              </div>
              {errors.qualification && <p className={errCls}>{errors.qualification}</p>}
            </div>

            {profiles.length > 0 && (
              <div className="sm:col-span-2">
                <label htmlFor="cl-careerDomain" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Preferred Career Domain <span className="text-rose-600">*</span>
                </label>
                <div className="relative">
                  <select
                    id="cl-careerDomain"
                    value={form.careerDomain}
                    onChange={(e) => setField("careerDomain", e.target.value)}
                    className={`${selectCls} ${errors.careerDomain ? "border-rose-500" : ""}`}
                  >
                    <option value="" disabled>Select your preferred domain</option>
                    {profiles.map((p) => (
                      <option key={p.name} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                  <SelectChevron />
                </div>
                {errors.careerDomain && <p className={errCls}>{errors.careerDomain}</p>}
              </div>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="cl-joiningAvailability" className="block text-xs font-semibold text-slate-700 mb-1.5">
                When Can You Start? <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <select
                  id="cl-joiningAvailability"
                  value={form.joiningAvailability}
                  onChange={(e) => setField("joiningAvailability", e.target.value)}
                  className={`${selectCls} ${errors.joiningAvailability ? "border-rose-500" : ""}`}
                >
                  <option value="" disabled>Select your availability</option>
                  {JOINING_AVAILABILITY_OPTIONS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
                <SelectChevron />
              </div>
              {errors.joiningAvailability && <p className={errCls}>{errors.joiningAvailability}</p>}
            </div>
          </div>

          {selectedProfile && (
            <div className="bg-[#F8FAFC] border border-slate-200/90 border-l-[3px] border-l-[#083D9B] rounded-r-2xl rounded-l-md px-4 sm:px-5 py-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-extrabold text-slate-900 tracking-tight">{selectedProfile.name}</h4>
                <div className="flex flex-wrap items-center gap-1.5">
                  {buildProfilePills(selectedProfile, programData).map((tag, i) => (
                    <span
                      key={tag}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight ${
                        i === 0
                          ? "bg-[#083D9B] text-white"
                          : "bg-blue-100/80 text-[#083D9B] border border-blue-200/80"
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
              {selectedProfile.description && (
                <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">{selectedProfile.description}</p>
              )}
            </div>
          )}

          {/* Program Fee Summary */}
          <section className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
            <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Program Fee Summary
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {programDuration}-month Corporate Launchpad program
                </p>
              </div>
              <OfferCountdownBadge label={offerDaysLabel} className="mt-0" />
            </div>

            <div className="px-5 py-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3 text-slate-600">
                <span>Total Program Fee</span>
                <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  <strong className="font-semibold text-slate-900">{formattedProgramFee}</strong>
                  {formattedActualTotal && (
                    <span className="text-[11px] font-medium text-slate-400 line-through">
                      {formattedActualTotal}
                    </span>
                  )}
                  <DiscountPercentBadge label={discountPctLabel} compact />
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 text-slate-600">
                <span>Registration Fee</span>
                <strong className="font-semibold text-slate-900">{formattedReg}</strong>
              </div>
              <div className="flex items-center justify-between gap-3 text-slate-600">
                <span>Registration Adjustment</span>
                <strong className="font-semibold text-slate-900">
                  {pricing.isConfigured && pricing.registrationCharge > 0 ? `− ${formattedReg}` : "—"}
                </strong>
              </div>

              {appliedCoupon && Number(appliedCoupon.discountAmount || 0) > 0 && (
                <div className="flex items-center justify-between gap-3 text-emerald-700 font-medium">
                  <span>Coupon Discount ({appliedCoupon.code})</span>
                  <strong>
                    − {formatProgramCurrency(appliedCoupon.discountAmount, pricing.currency || "INR")}
                  </strong>
                </div>
              )}

              <div className="border-t border-slate-200 pt-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-slate-700">Remaining Program Fee</span>
                  <p className="text-[10.5px] text-slate-400">
                    Coupons &amp; vouchers apply to remaining fee
                  </p>
                </div>
                <span className="inline-flex items-baseline gap-2">
                  {appliedCoupon && Number(appliedCoupon.discountAmount || 0) > 0 && (
                    <span className="text-xs font-medium text-slate-400 line-through">
                      {formattedRemaining}
                    </span>
                  )}
                  <strong className="text-base sm:text-lg font-extrabold text-slate-900">
                    {formattedRemainingAfterCoupon}
                  </strong>
                </span>
              </div>

              {pricing.isConfigured && pricing.remainingFee > 0 && (
                <div className="mt-2">
                  <CouponApplyBox
                    program="Corporate Launchpad"
                    appliedCoupon={appliedCoupon}
                    onApply={setAppliedCoupon}
                    onRemove={() => setAppliedCoupon(null)}
                    disabled={isSubmitting || !isPricingReady}
                    enableCelebration={
                      (quote?.couponCelebrationEnabled ??
                        programData?.couponCelebrationEnabled) !== false
                    }
                    accentColor="#083D9B"
                    placeholder="Have a coupon or voucher for remaining fee?"
                    discountScopeLabel="off remaining fee"
                  />
                </div>
              )}

              <div className="mt-2">
                <ReferralCodeApplyBox
                  program="Corporate Launchpad"
                  appliedReferral={appliedReferral}
                  onApply={setAppliedReferral}
                  onRemove={() => setAppliedReferral(null)}
                  onDraftChange={setDraftReferralCode}
                  disabled={isSubmitting || !isPricingReady}
                  accentColor="#083D9B"
                />
              </div>

              <div className="mt-2 bg-blue-50/90 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#062873]">Payable Today</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">One-time registration charge</div>
                </div>
                <div className="text-xl sm:text-2xl font-extrabold text-[#083D9B] tracking-tight">
                  {formattedAmount}
                </div>
              </div>
            </div>
          </section>

          {/* Policy Note */}
          <div className="bg-[#F8FAFC] border border-slate-200/90 border-l-[3px] border-l-[#083D9B] rounded-r-2xl rounded-l-md px-4 py-3.5 text-[11px] text-slate-600 leading-relaxed">
            <strong className="font-bold text-slate-800 block mb-0.5">
              {deploymentCommitment}-Day Deployment Commitment
            </strong>
            For eligible candidates, the deployment commitment is measured from the registration start date defined in the written agreement. Applicable eligibility, candidate obligations and refund conditions will be shared before payment.
          </div>

          {/* Terms & Conditions */}
          <div>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.terms}
                onChange={(e) => setField("terms", e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#083D9B] cursor-pointer shrink-0"
              />
             <span className="text-xs text-slate-600 leading-relaxed">
  I have reviewed and agree to the Corporate Launchpad{" "}
  <a
    href="/terms&services"
    className="font-semibold text-[#083D9B] underline hover:text-[#062f7a] cursor-pointer"
  >
    Terms &amp; Conditions
  </a>
  , including the registration fee adjustment, payment schedule,
  deployment commitment and applicable refund policy.
</span>

              
            </label>
            {errors.terms && <p className={errCls}>{errors.terms}</p>}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 sm:px-8 py-4 space-y-2.5">
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm transition disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleProceed}
              disabled={isSubmitting || isCheckingProfile || !isPricingReady}
              className="flex-1 px-6 py-2.5 rounded-lg bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm shadow-sm transition disabled:opacity-65 disabled:cursor-not-allowed disabled:pointer-events-none cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" size={16} />
                  Proceeding...
                </>
              ) : !isPricingReady ? (
                loadingQuote ? "Checking Fee..." : "Pricing Unavailable"
              ) : (
                <>
                  <span>Proceed to Pay {formattedAmount}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>

          <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-slate-400">
            <Lock className="w-3 h-3" />
            <span>Secure registration</span>
            <span>·</span>
            <span>Hireshala Corporate Launchpad</span>
          </div>
        </div>

        <PaymentApprovalModal
          isOpen={showPaymentConfirm}
          onClose={() => {
            setShowPaymentConfirm(false);
            setActiveOrder(null);
          }}
          amount={pricing.amount}
          formattedAmount={formattedAmount}
          title={programName}
          subtitle="HireShala Corporate Launchpad"
          onConfirmPayment={handleConfirmPaymentYes}
          isSubmitting={isSubmitting}
        />

        <ProfileIncompleteModal
          isOpen={isProfileModalOpen}
          onClose={closeProfileModal}
        />
      </dialog>
        </>
      )}

      <PaymentProcessingOverlay isOpen={isVerifyingPayment} />
    </div>
  );
}
