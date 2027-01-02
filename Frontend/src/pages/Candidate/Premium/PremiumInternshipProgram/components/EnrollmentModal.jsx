import PaymentApprovalModal from "../../../../../components/Common_ui/Modal/PaymentApprovalModal";
import PaymentProcessingOverlay from "../../../../../components/Common_ui/Modal/PaymentProcessingOverlay";
import {
  startOverlayTimer,
  waitMinimumOverlayDuration,
} from "../../../../../utils/helper/paymentOverlayTiming";
import ProfileIncompleteModal from "../../../../../components/Common_ui/Modal/ProfileIncompleteModal";

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Briefcase,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  Phone,
  User,
  UserCheck,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { loadRazorpay, dismissRazorpayCheckout, shouldUseApprovalBypass } from "../../../../../utils/helper/loadRazorpay";
import {
  createInternshipProgramPaymentOrder,
  verifyInternshipProgramPayment,
} from "../../../../../services/student/internshipProgramPayment.service";
import { useCandidateProfile } from "../../../../../hooks/useCandidateProfile";
import {
  usePurchaseModalLifecycle,
  usePurchaseProfileGate,
} from "../../../../../hooks/usePurchaseProfileGate";
import { tokenStorage } from "../../../../../utils/helper/tokenStorage";
import { resolveSelectionTimelineDays } from "../utils/selectionTimeline";
import {
  formatProgramCurrency,
  getInternshipPricingView,
} from "../../../../../utils/internshipPricing";
import {
  DiscountPercentBadge,
  OfferCountdownBadge,
} from "../../../../../components/InternshipDiscountBadges";
import CouponApplyBox from "../../../../../components/CouponApplyBox";
import ReferralCodeApplyBox from "../../../../../components/ReferralCodeApplyBox";

const CANDIDATE_TYPES = [
  "Student",
  "Fresher",
  "College Student",
  "Recent Graduate",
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

const JOINING_OPTIONS = [
  "Immediately",
  "Within 15 Days",
  "Within 1 Month",
  "Within 2 Months",
  "Within 3 Months",
  "After 3 Months",
];
const INDIAN_MOBILE_PATTERN = /^[6-9]\d{9}$/;
const EMAIL_PATTERN = /^[^\s@]+@(?:[^\s@.]+\.)+[^\s@.]+$/;

// The profiles the admin set up in Pricing Management.
const readProfiles = (programData) =>
  (Array.isArray(programData?.profiles) ? programData.profiles : [])
    .filter((profile) => profile?.isActive !== false)
    .map((profile) => ({
      name: String(profile?.profileName || "").trim(),
      locationAndWorkmode: String(profile?.locationAndWorkmode || "").trim(),
      description: String(profile?.description || "").trim(),
    }))
    .filter((profile) => profile.name);

// "Remote / Hybrid | Pan India" -> ["Remote / Hybrid", "Pan India"]
const buildProfilePills = (profile) =>
  profile.locationAndWorkmode
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean);

const normalizeMobile = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91")
    ? digits.slice(2)
    : digits;
};

export default function EnrollmentModal({ isOpen, onClose, programData }) {
  const navigate = useNavigate();
  const { profile } = useCandidateProfile({ enabled: isOpen });
  const {
    isProfileModalOpen,
    isCheckingProfile,
    closeProfileModal,
    ensureProfileComplete,
    handleProfileGateError,
    confirmGatedApproval,
  } = usePurchaseProfileGate();
  const [storedCandidate] = useState(() => ({
    fullName: tokenStorage.getUserName(),
    email: tokenStorage.getUserEmail(),
  }));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [appliedReferral, setAppliedReferral] = useState(null);
  const [draftReferralCode, setDraftReferralCode] = useState("");

  const lockedEmail = tokenStorage.resolveAuthenticatedEmail(profile);
  const isEmailLocked = Boolean(lockedEmail);

  const [form, setForm] = useState({
    fullName: null,
    mobile: null,
    email: null,
    candidateType: "",
    qualification: "",
    joiningAvailability: "",
    profile: "",
    agreed: false,
  });
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "email" && isEmailLocked) {
      return;
    }
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const selectionTimeline = resolveSelectionTimelineDays(programData);
  const profiles = useMemo(() => readProfiles(programData), [programData]);
  const selectedProfile = profiles.find((profile) => profile.name === form.profile);
  const profileFullName =
    `${profile.firstName || ""} ${profile.lastName || ""}`.trim();
  const fullName =
    form.fullName ?? (storedCandidate.fullName || profileFullName);
  const mobile =
    form.mobile ??
    normalizeMobile(profile.personal?.contactNumber ?? profile.contactNumber);
  const email = isEmailLocked ? lockedEmail : (form.email ?? "");
  const emailStateClass = isEmailLocked
    ? "bg-slate-100 text-slate-600 cursor-not-allowed focus:bg-slate-100"
    : "bg-slate-50 text-slate-900 focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15";
  const emailBorderClass = errors.email ? "border-rose-500" : "border-slate-300";

  const programCurrency = programData?.currency || "INR";

  const {
    formattedPrice,
    formattedActualPrice,
    discountPctLabel,
    offerDaysLabel,
  } = getInternshipPricingView(programData, "—");

  const hasCouponDiscount =
    appliedCoupon && Number(appliedCoupon.discountAmount || 0) > 0;

  const formattedCouponDiscount = hasCouponDiscount
    ? formatProgramCurrency(appliedCoupon.discountAmount, programCurrency)
    : "";

  const effectivePayableText = appliedCoupon
    ? formatProgramCurrency(appliedCoupon.finalAmount, programCurrency)
    : formattedPrice;

  const programName = programData?.name || "Premium Internship Program";

  usePurchaseModalLifecycle({
    isOpen,
    isSubmitting,
    isProfileModalOpen,
    onClose,
  });

  if (!isOpen) return null;

  const handlePayment = async () => {
    if (isSubmitting || isCheckingProfile || !form.agreed) return;
    const cleanName = String(fullName || "").trim();
    const cleanEmail = String(email || "").trim();
    const cleanMobile = normalizeMobile(mobile);
    const validationErrors = {
      fullName: cleanName ? "" : "Full name is required.",
      mobile: INDIAN_MOBILE_PATTERN.test(cleanMobile)
        ? ""
        : "Enter a valid 10-digit Indian mobile number.",
      email: EMAIL_PATTERN.test(cleanEmail)
        ? ""
        : "Enter a valid email address.",
      candidateType: CANDIDATE_TYPES.includes(form.candidateType)
        ? ""
        : "Select your candidate type.",
      joiningAvailability: JOINING_OPTIONS.includes(form.joiningAvailability)
        ? ""
        : "Please select when you can start.", 
      profile:
        profiles.length === 0 || profiles.some(({ name }) => name === form.profile)
          ? ""
          : "Select an internship profile.",
    };
    setErrors(validationErrors);
    if (Object.values(validationErrors).some(Boolean)) return;

    const effectiveReferralCode =
      appliedReferral?.code || draftReferralCode.trim().toUpperCase();

    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) return;
    setIsSubmitting(true);
    const proceedStartedAt = startOverlayTimer();

    try {
      const paymentResp = await createInternshipProgramPaymentOrder({
        fullName: cleanName,
        mobile: cleanMobile,
        email: cleanEmail,
        profile: form.profile,
        joiningAvailability :form.joiningAvailability,
        candidateType: form.candidateType,
        agreed: form.agreed,
        ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
        ...(effectiveReferralCode ? { referralCode: effectiveReferralCode } : {}),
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
          description: "Premium Internship Program Enrollment",
          order_id: order.id,
          theme: { color: "#0052CC" },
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

        await waitMinimumOverlayDuration(proceedStartedAt, { minMs: 350 });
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
      if ([400, 422].includes(Number(error?.response?.status))) {
        toast.error(
          error?.response?.data?.message ||
            error?.message ||
            "Please check your internship enrollment details."
        );
        return;
      }
      console.error("Internship program payment error:", error);
      setShowPaymentConfirm(true);
    }
  };

  const verifyAndRedirect = async (paymentData) => {
    setIsVerifyingPayment(true);
    const startedAt = startOverlayTimer();
    try {
      const verifyResp = await verifyInternshipProgramPayment({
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

      toast.success(
        "Payment successful! Complete your internship application.",
        { duration: 5000 }
      );

      setShowPaymentConfirm(false);
      onClose();
      void navigate("/student/internship-program/enrolled", {
        replace: true,
      });
    } catch (error) {
      console.error("Internship program payment verification error:", error);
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

  const handleConfirmPaymentYes = () => {
    const effectiveReferralCode =
      appliedReferral?.code || draftReferralCode.trim().toUpperCase();
    return confirmGatedApproval({
      isBlocked: isSubmitting,
      activeOrder,
      createOrder: () =>
        createInternshipProgramPaymentOrder({
          fullName: String(fullName || "").trim(),
          mobile: normalizeMobile(mobile),
          email: String(email || "").trim(),
          profile: form.profile,
          ...(form.joiningAvailability
            ? { joiningAvailability: form.joiningAvailability }
            : {}),
          candidateType: form.candidateType,
          agreed: form.agreed,
          ...(appliedCoupon?.code ? { couponCode: appliedCoupon.code } : {}),
          ...(effectiveReferralCode ? { referralCode: effectiveReferralCode } : {}),
        }),
      verifyOrder: verifyAndRedirect,
      setShowPaymentConfirm,
      setIsSubmitting,
      logLabel: "Internship program payment error:",
      errorToast: "Could not process payment.",
    });
  };

  return (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
    {!(isGatewayOpen || isVerifyingPayment) && (
      <>
        <button
          type="button"
          aria-label="Close enrollment modal"
          onClick={onClose}
          disabled={isSubmitting}
          className="absolute inset-0 h-full w-full border-0 bg-slate-950/65 p-0 backdrop-blur-sm disabled:cursor-not-allowed"
        />
        <dialog
          open
          className="relative z-10 m-0 flex flex-col w-full max-w-2xl max-h-[92vh] overflow-hidden border border-slate-200 bg-white text-slate-900 [color-scheme:light] p-0 rounded-[26px] shadow-2xl font-['Inter',Arial,sans-serif] min-w-0 break-words [overflow-wrap:anywhere] transform-gpu"
          aria-labelledby="enrollment-title"
        >
      {/* Rich Blue Gradient Header with Enriched Icon */}
      <div className="relative shrink-0 overflow-hidden bg-gradient-to-r from-[#041F5E] via-[#06328A] to-[#0B52CC] border-b border-[#062873]/40 px-6 sm:px-7 py-5 text-white flex items-start justify-between gap-4 min-w-0">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-10 h-36 w-36 rounded-full opacity-25"
          style={{
            background: "radial-gradient(circle, #93C5FD 0%, transparent 70%)",
          }}
        />
        <div className="relative z-10 flex items-start gap-3.5 min-w-0 flex-1">
          <div className="h-10 w-10 rounded-lg bg-white/15 border border-white/25 shadow-inner text-white flex items-center justify-center shrink-0 mt-0.5">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-blue-200">
              Internship Program · Enrollment
            </p>
            <h2
              id="enrollment-title"
              className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5"
            >
              Internship Program Enrollment
            </h2>
            <p className="m-0 text-xs text-blue-100/90 mt-0.5 leading-relaxed">
              Complete your details to enroll in our guaranteed 8-week structured
              internship program with live industry projects.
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

      {/* Form Content */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 sm:px-8 py-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#0052CC]" />
            <span>Candidate Details</span>
          </h3>
          <span className="text-[11px] font-medium text-slate-500">
            * Required fields
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Full Name (full width) */}
          <div className="sm:col-span-2 min-w-0">
            <label
              htmlFor="fullName"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
            >
              <User className="w-3.5 h-3.5 text-slate-400" />
              <span>Full Name <span className="text-rose-600">*</span></span>
            </label>
            <input
              id="fullName"
              name="fullName"
              value={fullName}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.fullName)}
              maxLength={120}
              placeholder="Enter your full name"
              className={`w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 border rounded-lg focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition ${
                errors.fullName ? "border-rose-500" : "border-slate-300"
              }`}
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
            )}
          </div>

          {/* Mobile No */}
          <div className="min-w-0">
            <label
              htmlFor="mobile"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
            >
              <Phone className="w-3.5 h-3.5 text-slate-400" />
              <span>Mobile No <span className="text-rose-600">*</span></span>
            </label>
            <div
              className={`flex rounded-lg border bg-slate-50 focus-within:bg-white focus-within:border-[#083D9B] focus-within:ring-2 focus-within:ring-[#083D9B]/15 overflow-hidden transition ${
                errors.mobile ? "border-rose-500" : "border-slate-300"
              }`}
            >
              <span className="flex items-center px-3.5 py-2.5 bg-slate-100 text-sm font-semibold text-slate-600 border-r border-slate-300 select-none">
                +91
              </span>
              <input
                id="mobile"
                type="tel"
                name="mobile"
                value={mobile}
                onChange={handleChange}
                required
                aria-invalid={Boolean(errors.mobile)}
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile number"
                className="flex-1 min-w-0 px-3.5 py-2.5 text-sm text-slate-900 bg-transparent focus:outline-none"
              />
            </div>
            {errors.mobile && (
              <p className="mt-1 text-xs text-red-600">{errors.mobile}</p>
            )}
          </div>

          {/* Email ID */}
          <div className="min-w-0">
            <label
              htmlFor="email"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
            >
              <Mail className="w-3.5 h-3.5 text-slate-400" />
              <span>Email ID <span className="text-rose-600">*</span></span>
            </label>
            <input
              id="email"
              type="email"
              name="email"
              value={email}
              readOnly={isEmailLocked}
              onChange={handleChange}
              onPaste={(e) => {
                if (isEmailLocked) e.preventDefault();
              }}
              required
              aria-invalid={Boolean(errors.email)}
              maxLength={254}
              placeholder="you@example.com"
              className={`w-full px-3.5 py-2.5 text-sm border rounded-lg focus:outline-none transition ${emailStateClass} ${emailBorderClass}`}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-600">{errors.email}</p>
            )}
          </div>

          {/* Candidate Type */}
          <div className="min-w-0">
            <label
              htmlFor="candidateType"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
            >
              <Briefcase className="w-3.5 h-3.5 text-slate-400" />
              <span>Candidate Type <span className="text-rose-600">*</span></span>
            </label>
            <select
              id="candidateType"
              name="candidateType"
              value={form.candidateType}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.candidateType)}
              className={`w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 border rounded-lg focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition ${
                errors.candidateType ? "border-rose-500" : "border-slate-300"
              }`}
            >
              <option value="">Select candidate type</option>
              {CANDIDATE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
            {errors.candidateType && (
              <p className="mt-1 text-xs text-red-600">
                {errors.candidateType}
              </p>
            )}
          </div>

          {/* Qualification / Course */}
          <div className="min-w-0">
            <label
              htmlFor="qualification"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Qualification / Course
            </label>
            <select
              id="qualification"
              name="qualification"
              value={form.qualification}
              onChange={handleChange}
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition"
            >
              <option value="">Select qualification</option>
              {QUALIFICATION_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          {/* Admin-managed Profiles */}
          {profiles.length > 0 && (
            <div className="sm:col-span-2 min-w-0">
              <label
                htmlFor="profile"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Preferred Internship Domain / Profile{" "}
                <span className="text-rose-600">*</span>
              </label>
              <select
                id="profile"
                name="profile"
                value={form.profile}
                onChange={handleChange}
                required
                aria-invalid={Boolean(errors.profile)}
                className={`w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 border rounded-lg focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition ${
                  errors.profile ? "border-rose-500" : "border-slate-300"
                }`}
              >
                <option value="">
                  Choose an internship profile to view track details
                </option>
                {profiles.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
              {errors.profile && (
                <p className="mt-1 text-xs text-red-600">{errors.profile}</p>
              )}
            </div>
          )}

          {selectedProfile && (
            <div className="sm:col-span-2 bg-[#f8fafc] border border-[#e2e8f0] border-l-[3px] border-l-[#083D9B] rounded-r-lg rounded-l-[4px] px-4 py-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172033]">
                  {selectedProfile.name}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {buildProfilePills(selectedProfile).map((tag, index) => (
                    <span
                      key={tag}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                        index === 0
                          ? "bg-[#083D9B] text-white"
                          : "bg-[#eff6ff] text-[#1e40af] border border-[#bfdbfe]"
                      }`}
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {selectedProfile.description && (
                <p className="text-[12.5px] text-[#475569] leading-relaxed whitespace-pre-line">
                  {selectedProfile.description}
                </p>
              )}
            </div>
          )}

          {/* When Can You Join */}
          <div className="sm:col-span-2 min-w-0">
            <label
              htmlFor="joiningAvailability"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              When Can You Start?
              <span className="text-rose-600">*</span>
            </label>
            <select
              id="joiningAvailability"
              name="joiningAvailability"
              value={form.joiningAvailability}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.joiningAvailability)}
              className={`w-full px-3.5 py-2.5 text-sm bg-slate-50 text-slate-900 border rounded-lg focus:outline-none focus:bg-white focus:border-[#083D9B] focus:ring-2 focus:ring-[#083D9B]/15 transition ${
                errors.joiningAvailability ? "border-rose-500" : "border-slate-300"
              }`}
            >
              <option value="">Select joining availability</option>
              {JOINING_OPTIONS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            {errors.joiningAvailability && (
              <p className="mt-1 text-xs text-red-600">
                {errors.joiningAvailability}
              </p>
            )}
          </div>
        </div>

        {/* Program Fee Summary */}
        <section className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
          <div className="bg-slate-50 border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Program Fee Summary
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                One-time enrollment fee
              </p>
            </div>
            <OfferCountdownBadge label={offerDaysLabel} className="mt-0" />
          </div>

          <div className="px-5 py-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3 text-slate-600">
              <span>Program Service Charge</span>
              <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                <strong className="font-semibold text-slate-900">
                  {formattedPrice}
                </strong>
                {formattedActualPrice && (
                  <span className="text-[11px] font-medium text-slate-400 line-through">
                    {formattedActualPrice}
                  </span>
                )}
                <DiscountPercentBadge label={discountPctLabel} compact />
              </span>
            </div>

            {hasCouponDiscount && (
              <div className="flex items-center justify-between gap-3 text-emerald-700 font-medium">
                <span>Coupon Discount ({appliedCoupon.code})</span>
                <strong>− {formattedCouponDiscount}</strong>
              </div>
            )}

            <div className="border-t border-slate-200 pt-2.5 flex items-center justify-between gap-3">
              <div>
                <span className="font-semibold text-slate-700">
                  Payable Program Fee
                </span>
                <p className="text-[10.5px] text-slate-400">
                  Coupons &amp; vouchers apply to program fee
                </p>
              </div>
              <span className="inline-flex items-baseline gap-2">
                {hasCouponDiscount && (
                  <span className="text-xs font-medium text-slate-400 line-through">
                    {formattedPrice}
                  </span>
                )}
                <strong className="text-base sm:text-lg font-extrabold text-slate-900">
                  {effectivePayableText}
                </strong>
              </span>
            </div>

            <div className="mt-2">
              <CouponApplyBox
                program="Internship Program"
                appliedCoupon={appliedCoupon}
                onApply={setAppliedCoupon}
                onRemove={() => setAppliedCoupon(null)}
                disabled={isSubmitting}
                enableCelebration={programData?.couponCelebrationEnabled !== false}
                accentColor="#083D9B"
                placeholder="Have a coupon or voucher for program fee?"
                discountScopeLabel="off program fee"
              />
            </div>

            <div className="mt-2">
              <ReferralCodeApplyBox
                program="Internship Program"
                appliedReferral={appliedReferral}
                onApply={setAppliedReferral}
                onRemove={() => setAppliedReferral(null)}
                onDraftChange={setDraftReferralCode}
                disabled={isSubmitting}
                accentColor="#083D9B"
              />
            </div>

            <div className="mt-2 bg-blue-50/90 border border-blue-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[#062873]">
                  Payable Today
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  One-time enrollment charge
                </div>
              </div>
              <div className="text-xl sm:text-2xl font-extrabold text-[#083D9B] tracking-tight">
                {effectivePayableText}
              </div>
            </div>
          </div>
        </section>

        {/* Selection Guarantee Note */}
        <div className="bg-[#F8FAFC] border border-slate-200/90 border-l-[3px] border-l-[#083D9B] rounded-r-2xl rounded-l-md px-4 py-3.5 text-[11px] text-slate-600 leading-relaxed">
          <strong className="font-bold text-slate-800 block mb-0.5">
            {selectionTimeline}-Day Selection Guarantee
          </strong>
          100% refund if not selected within {selectionTimeline} days, subject
          to the applicable program terms and eligibility conditions.
        </div>

        {/* Terms */}
        <label className="flex items-start gap-[9px] text-[12px] text-[#475569] leading-[1.6] cursor-pointer">
          <input
            type="checkbox"
            name="agreed"
            checked={form.agreed}
            onChange={handleChange}
            className="mt-[2px] h-[15px] w-[15px] shrink-0 accent-[#083D9B] cursor-pointer"
          />
         <span>
  I agree to the Internship Program{" "}
  <a
    href="/terms&services"
    className="text-[#172033] no-underline font-bold"
  >
    Terms &amp; Conditions
  </a>{" "}
  and understand the{" "}
  <b className="text-[#172033]">{effectivePayableText}</b> program service
  charge and {selectionTimeline}-Day Selection Guarantee, including its
  applicable conditions.
</span>
        </label>
      </div>

      {/* Footer */}
      <div className="shrink-0 bg-slate-50 border-t border-slate-200 px-6 sm:px-8 py-4 space-y-2.5">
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
            onClick={handlePayment}
            disabled={isSubmitting || isCheckingProfile || !form.agreed}
            className="flex-1 px-6 py-2.5 rounded-lg bg-[#083D9B] hover:bg-[#062f7a] text-white font-bold text-xs sm:text-sm shadow-sm transition disabled:opacity-65 disabled:cursor-not-allowed disabled:pointer-events-none cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" size={16} />
                Proceeding...
              </>
            ) : (
              <>
                <span>Proceed to Pay {effectivePayableText}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[10.5px] text-slate-400">
          <Lock className="w-3 h-3" />
          <span>
            Your details will be used for enrollment verification and internship
            opportunity processing.
          </span>
        </div>
      </div>

      <PaymentApprovalModal
        isOpen={showPaymentConfirm}
        onClose={() => {
          setShowPaymentConfirm(false);
          setActiveOrder(null);
        }}
        formattedAmount={effectivePayableText}
        title={programName}
        subtitle="HireShala Internship Program"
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

