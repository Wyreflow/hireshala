import PaymentApprovalModal from "../../../../../components/Common_ui/Modal/PaymentApprovalModal";
import ProfileIncompleteModal from "../../../../../components/Common_ui/Modal/ProfileIncompleteModal";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {Loader2} from "lucide-react"
import toast from "react-hot-toast";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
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

// Used only when the admin has not set a candidate type yet.
const DEFAULT_CANDIDATE_TYPES = ["Student", "Fresher", "Experienced"];

// "Student / Fresher / Experienced" -> ["Student", "Fresher", "Experienced"]
const splitCandidateTypes = (value) => {
  const list = String(value || "")
    .split("/")
    .map((item) => item.trim())
    .filter(Boolean);
  return list.length > 0 ? list : DEFAULT_CANDIDATE_TYPES;
};

// The active profiles the admin set up on the Corporate Launchpad Profiles page.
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
  "w-full px-4 py-2.5 text-sm bg-slate-50 text-slate-900 border border-slate-300 rounded-xl focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition";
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
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);

  const pricing = mergeLaunchpadQuote(quote, programData);
  const isPricingReady = pricing.isConfigured && pricing.amount > 0;

  const {
    formattedTotal: formattedProgramFee,
    formattedReg,
    formattedAmount,
    formattedRemaining,
  } = formatLaunchpadPricing(pricing);
  const programName = programData?.name || "Corporate Launchpad";
  const profiles = useMemo(() => readProfiles(programData), [programData]);
  const candidateTypes = useMemo(
    () => splitCandidateTypes(programData?.candidateType),
    [programData?.candidateType]
  );

    const [form, setForm] = useState({
    fullName: "",
    mobileNo: "",
    emailId: "",
    candidateType: "",
    profile: "",
    terms: false,
  });
  const [errors, setErrors] = useState({});

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
  };

  const validateForm = () => {
    const next = {};
    if (form.fullName.trim().length < 2) next.fullName = "Please enter your full name (minimum 2 characters).";
    if (!/^[6-9]\d{9}$/.test(form.mobileNo)) next.mobileNo = "Please enter a valid 10-digit Indian mobile number.";
    if (!isValidEmail(form.emailId)) next.emailId = "Please enter a valid email address.";
    if (!form.candidateType) next.candidateType = "Please select your candidate type.";
    if (profiles.length > 0 && !profiles.some((p) => p.name === form.profile)) next.profile = "Please select a profile to continue.";
    if (!form.terms) next.terms = "Please accept the Terms & Conditions to proceed.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const selectedProfile = profiles.find((p) => p.name === form.profile);
  const prefillName =
    `${profile.firstName || ""} ${profile.lastName || ""}`.trim();
  const prefillEmail = profile.email || "";

  const prefillKey = `${isOpen}|${isProfileLoading}|${prefillName}|${prefillEmail}`;
  const [prevPrefillKey, setPrevPrefillKey] = useState("");
  if (prefillKey !== prevPrefillKey) {
    setPrevPrefillKey(prefillKey);
    if (isOpen && !isProfileLoading) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || prefillName,
        emailId: prev.emailId || prefillEmail,
      }));
    }
  }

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

  const handlePayment = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      const paymentResp = await createCareerLaunchpadOrder({
        profile: form.profile,
        candidateType: form.candidateType,
      });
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
          theme: { color: "#0052CC" },
          modal: {
            confirm_close: false,
            ondismiss: () => {
              setIsSubmitting(false);
            },
          },
          handler: async (razorpayResponse) => {
            dismissRazorpayCheckout(razorpayInstance);
            await verifyAndRedirect(razorpayResponse);
          },
        });

        razorpayInstance = razorpay;

        razorpay.on("payment.failed", (err) => {
          console.log("Razorpay card payment failed, closing gateway and prompting approval:", err);
          closeGatewayAndShowApproval();
        });

        setIsSubmitting(false);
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
      setIsSubmitting(false);
    }
  };

  const handleConfirmPaymentYes = () =>
    confirmGatedApproval({
      isBlocked: isSubmitting,
      activeOrder,
      createOrder: () =>
        createCareerLaunchpadOrder({
          profile: form.profile,
          candidateType: form.candidateType,
        }),
      verifyOrder: verifyAndRedirect,
      setShowPaymentConfirm,
      setIsSubmitting,
      logLabel: "Corporate Launchpad payment error:",
      errorToast: "Could not process payment verification.",
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <button
        type="button"
        aria-label="Dismiss backdrop"
        tabIndex={-1}
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-sm cursor-default border-0"
        onClick={!isSubmitting ? onClose : undefined}
      />
            <dialog
        open
        className="relative w-full max-w-2xl bg-white text-slate-900 [color-scheme:light] rounded-3xl p-0 overflow-hidden shadow-2xl border border-slate-200 m-0 z-10"
        aria-labelledby="corporate-enrollment-title"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#062873] to-[#083D9B] px-6 sm:px-8 py-5 text-white flex items-start justify-between gap-4">
          <div>
            <h2 id="corporate-enrollment-title" className="text-xl sm:text-2xl font-extrabold tracking-tight">
              Corporate Launchpad 
            </h2>
            <p className="text-xs sm:text-[13px] text-blue-100/90 mt-1">
              Complete your details to reserve your seat and begin deployment onboarding.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
            className="shrink-0 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition disabled:opacity-50 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Fee strip */}
        <div className="bg-blue-50/90 border-b border-blue-100 px-6 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
              PROGRAM FEE
            </p>
            <div className="flex flex-wrap items-baseline gap-2 mt-0.5">
              <span className="text-base sm:text-lg font-extrabold text-[#083D9B]">
                {formattedProgramFee}
              </span>
              <span className="text-xs font-medium text-slate-600">
                Registration charge: {formattedReg}
                {pricing.isConfigured && pricing.registrationCharge > 0
                  ? ` · Adjusted against ${formattedProgramFee} total program fee`
                  : ""}
              </span>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <span className="inline-block px-3 py-1 rounded-full bg-white border border-blue-200 text-[11.5px] font-semibold text-slate-700">
              Payable now: {formattedAmount}
            </span>
            <p className="mt-1 text-[11px] font-medium text-slate-500">
              Remaining Fee: {formattedRemaining} (Payable post-selection)
            </p>
          </div>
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

        {/* Form */}
        <div className="px-6 sm:px-8 py-6 space-y-5 max-h-[55vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cl-fullName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="cl-fullName"
                type="text"
                value={form.fullName}
                onChange={(e) => setField("fullName", e.target.value)}
                placeholder="Enter your full name"
                className={`${inputCls} ${errors.fullName ? "border-rose-500" : ""}`}
              />
              {errors.fullName && <p className={errCls}>{errors.fullName}</p>}
            </div>

            <div>
              <label htmlFor="cl-mobileNo" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Mobile No <span className="text-rose-600">*</span>
              </label>
              <div
                className={`flex rounded-xl border bg-slate-50 focus-within:bg-white focus-within:border-[#083D9B] focus-within:ring-2 focus-within:ring-[#083D9B]/15 overflow-hidden transition ${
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
              <label htmlFor="cl-emailId" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email ID <span className="text-rose-600">*</span>
              </label>
              <input
                id="cl-emailId"
                type="email"
                value={form.emailId}
                onChange={(e) => setField("emailId", e.target.value)}
                placeholder="you@example.com"
                className={`${inputCls} ${errors.emailId ? "border-rose-500" : ""}`}
              />
              {errors.emailId && <p className={errCls}>{errors.emailId}</p>}
            </div>

            <div>
              <label htmlFor="cl-candidateType" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Candidate Type <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <select
                  id="cl-candidateType"
                  value={form.candidateType}
                  onChange={(e) => setField("candidateType", e.target.value)}
                  className={`${inputCls} appearance-none pr-10 ${errors.candidateType ? "border-rose-500" : ""}`}
                >
                  <option value="" disabled>Select candidate type</option>
                  {candidateTypes.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 border-x-[5px] border-x-transparent border-t-[6px] border-t-slate-600" />
              </div>
              {errors.candidateType && <p className={errCls}>{errors.candidateType}</p>}
            </div>
          </div>

          {profiles.length > 0 && (
            <div>
              <label htmlFor="cl-profile" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Profile <span className="text-rose-600">*</span>
              </label>
              <div className="relative">
                <select
                  id="cl-profile"
                  value={form.profile}
                  onChange={(e) => setField("profile", e.target.value)}
                  className={`${inputCls} appearance-none pr-10 ${errors.profile ? "border-rose-500" : ""}`}
                >
                  <option value="" disabled>Choose a Corporate Launchpad profile to view deployment details</option>
                  {profiles.map((p) => (
                    <option key={p.name} value={p.name}>{p.name}</option>
                  ))}
                </select>
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 border-x-[5px] border-x-transparent border-t-[6px] border-t-slate-600" />
              </div>
              {errors.profile && <p className={errCls}>{errors.profile}</p>}
            </div>
          )}

          {selectedProfile && (
            <div className="bg-[#F8FAFC] border border-slate-200/90 border-l-[3px] border-l-[#0B2E7A] rounded-r-2xl rounded-l-md px-4 sm:px-5 py-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">{selectedProfile.name}</h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {buildProfilePills(selectedProfile, programData).map((tag, i) => (
                    <span
                      key={tag}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight ${
                        i === 0
                          ? "bg-[#0B2E7A] text-white"
                          : "bg-blue-100/80 text-[#0B2E7A] border border-blue-200/80"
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
              {programData?.candidateType && (
                <p className="text-[11.5px] font-medium text-slate-500 pt-1 border-t border-slate-200/75">
                  <span className="font-semibold text-slate-700">Eligible:</span> {programData.candidateType}
                </p>
              )}
            </div>
          )}

          <div>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.terms}
                onChange={(e) => setField("terms", e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-300 accent-[#083D9B] cursor-pointer shrink-0"
              />
              <span className="text-xs text-slate-600 leading-relaxed">
                I agree to the Corporate Launchpad <strong className="font-semibold text-slate-800">Terms &amp; Conditions</strong>
                {isPricingReady ? (
                  pricing.registrationCharge > 0 ? (
                    <> and understand that <strong className="font-semibold text-slate-800">{formattedReg}</strong> is an adjustable registration charge towards the <strong className="font-semibold text-slate-800">{formattedProgramFee}</strong> total program fee.</>
                  ) : (
                    <> and understand that the full <strong className="font-semibold text-slate-800">{formattedAmount}</strong> program fee is payable at registration.</>
                  )
                ) : (
                  <> and understand that the registration charge and total program fee will be shown before payment.</>
                )}
              </span>
            </label>
            {errors.terms && <p className={errCls}>{errors.terms}</p>}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total Due Today</p>
            <p className="text-sm sm:text-base font-extrabold text-slate-950">
              Amount payable: <span className="text-[#083D9B]">{formattedAmount}</span>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs sm:text-sm transition disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleProceed}
              disabled={isSubmitting || isCheckingProfile || !isPricingReady}
              className="px-6 py-2.5 rounded-xl bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm shadow-md transition disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer inline-flex items-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="animate-spin" size={16} />
                  Processing Payment...
                </>
              ) : !isPricingReady ? (
                loadingQuote ? "Checking Fee..." : "Pricing Unavailable"
              ) : (
                <>Proceed to Pay {formattedAmount}</>
              )}
            </button>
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

      
    </div>
  );
}
