import PaymentApprovalModal from "../../../../../components/Common_ui/Modal/PaymentApprovalModal";
import PaymentProcessingOverlay from "../../../../../components/Common_ui/Modal/PaymentProcessingOverlay";
import ProfileIncompleteModal from "../../../../../components/Common_ui/Modal/ProfileIncompleteModal";

import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Loader2 } from "lucide-react";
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
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [appliedReferral, setAppliedReferral] = useState(null);
  const [draftReferralCode, setDraftReferralCode] = useState("");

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
  const email = form.email ?? (storedCandidate.email || profile.email);

  const {
    formattedPrice,
    formattedActualPrice,
    discountPctLabel,
    offerDaysLabel,
  } = getInternshipPricingView(programData, "—");

  const effectivePayableText = appliedCoupon
    ? formatProgramCurrency(appliedCoupon.finalAmount)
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
    <button
      type="button"
      aria-label="Close enrollment modal"
      onClick={onClose}
      disabled={isSubmitting}
      className="absolute inset-0 h-full w-full border-0 bg-slate-950/65 p-0 backdrop-blur-sm disabled:cursor-not-allowed"
    />
    <dialog
      open
      className="relative z-10 m-0 w-full max-w-[650px] max-h-[92vh] overflow-y-auto overflow-x-hidden no-scrollbar border border-[#e2e8f0] bg-white p-0 rounded-[14px] shadow-[0_8px_28px_rgba(15,23,42,0.12)] font-['Inter',Arial,sans-serif] text-[#172033] min-w-0 break-words [overflow-wrap:anywhere]"
      aria-labelledby="enrollment-title"
    >
      {/* Header */}
      <div className="relative bg-[#eff6ff] border-b border-[#dbeafe] px-5 sm:px-[28px] py-5 sm:py-[24px]">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[21px] font-extrabold text-[#2563eb] tracking-tight">
            Hireshala
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-[8px] border border-[#bfdbfe] bg-white hover:bg-[#f8faff] px-3.5 py-1.5 text-xs font-semibold text-[#1e40af] disabled:opacity-50 cursor-pointer transition"
          >
            Close
          </button>
        </div>
        <h2
          id="enrollment-title"
          className="mt-3.5 mb-1.5 text-[21px] sm:text-[23px] font-bold text-[#172033] leading-snug"
        >
          Internship Program Enrollment
        </h2>
        <p className="m-0 text-[13px] text-[#64748b] leading-[1.6]">
          Complete your details to enroll in our guaranteed 8-week structured
          internship program with live industry projects.
        </p>
      </div>

      {/* Form Content */}
      <div className="px-5 sm:px-[28px] py-5 sm:py-[25px]">
        <div className="text-[15px] font-bold text-[#172033] mb-[18px]">
          Candidate Details
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-[17px]">
          {/* Full Name (full width) */}
          <div className="sm:col-span-2 min-w-0">
            <label
              htmlFor="fullName"
              className="block text-[13px] font-semibold text-[#172033] mb-[7px]"
            >
              Full Name <span className="text-[#dc2626]">*</span>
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
              className="w-full h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white px-[12px] text-[13px] text-[#172033] outline-none transition focus:border-[#2563eb] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]"
            />
            {errors.fullName && (
              <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>
            )}
          </div>

          {/* Mobile No */}
          <div className="min-w-0">
            <label
              htmlFor="mobile"
              className="block text-[13px] font-semibold text-[#172033] mb-[7px]"
            >
              Mobile No <span className="text-[#dc2626]">*</span>
            </label>
            <div className="flex h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white overflow-hidden focus-within:border-[#2563eb] focus-within:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]">
              <span className="flex items-center px-3 bg-[#f8fafc] text-[13px] font-semibold text-[#475569] border-r border-[#dbe2ea]">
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
                className="flex-1 min-w-0 px-[12px] text-[13px] text-[#172033] outline-none"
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
              className="block text-[13px] font-semibold text-[#172033] mb-[7px]"
            >
              Email ID <span className="text-[#dc2626]">*</span>
            </label>
            <input
              id="email"
              type="email"
              name="email"
              value={email}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.email)}
              maxLength={254}
              placeholder="you@example.com"
              className="w-full h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white px-[12px] text-[13px] text-[#172033] outline-none transition focus:border-[#2563eb] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-600">{errors.email}</p>
            )}
          </div>

          {/* Candidate Type */}
          <div className="min-w-0">
            <label
              htmlFor="candidateType"
              className="block text-[13px] font-semibold text-[#172033] mb-[7px]"
            >
              Candidate Type <span className="text-[#dc2626]">*</span>
            </label>
            <select
              id="candidateType"
              name="candidateType"
              value={form.candidateType}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.candidateType)}
              className="w-full h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white px-[12px] text-[13px] text-[#172033] outline-none transition focus:border-[#2563eb] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]"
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
              className="block text-[13px] font-semibold text-[#172033] mb-[7px]"
            >
              Qualification / Course
            </label>
            <select
              id="qualification"
              name="qualification"
              value={form.qualification}
              onChange={handleChange}
              className="w-full h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white px-[12px] text-[13px] text-[#172033] outline-none transition focus:border-[#2563eb] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]"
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
                className="block text-[13px] font-semibold text-[#172033] mb-[7px]"
              >
                Preferred Internship Domain / Profile{" "}
                <span className="text-[#dc2626]">*</span>
              </label>
              <select
                id="profile"
                name="profile"
                value={form.profile}
                onChange={handleChange}
                required
                aria-invalid={Boolean(errors.profile)}
                className="w-full h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white px-[12px] text-[13px] text-[#172033] outline-none transition focus:border-[#2563eb] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]"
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
            <div className="sm:col-span-2 bg-[#f8fafc] border border-[#e2e8f0] border-l-[3px] border-l-[#2563eb] rounded-r-[10px] rounded-l-[4px] px-4 py-3.5 space-y-2">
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
                          ? "bg-[#2563eb] text-white"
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
              className="block text-[13px] font-semibold text-[#172033] mb-[7px]" 
            >
              When Can You Start?
              <span className="text-[#dc2626]">*</span>

            </label>
            <select
              id="joiningAvailability"
              name="joiningAvailability"
              value={form.joiningAvailability}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.joiningAvailability)}
              className="w-full h-[43px] rounded-[8px] border border-[#dbe2ea] bg-white px-[12px] text-[13px] text-[#172033] outline-none transition focus:border-[#2563eb] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.08)]"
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

        {/* Dynamic Fee Box */}
        <div className="mt-[25px] p-[18px] bg-[#eff6ff] border border-[#bfdbfe] rounded-[10px]">
          <div className="flex justify-between items-center gap-2.5">
            <div>
              <div className="text-[14px] font-bold text-[#172033]">
                Program Service Charge
              </div>
              <div className="text-[12px] text-[#64748b] mt-[5px]">
                One-time enrollment fee
              </div>
              <OfferCountdownBadge label={offerDaysLabel} className="mt-1" />
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="text-[25px] font-extrabold text-[#1e40af]">
                {effectivePayableText}
              </span>
              {(Number(appliedCoupon?.discountAmount || 0) > 0
                ? formattedPrice
                : formattedActualPrice) && (
                <span className="text-[14px] font-semibold text-slate-400 line-through">
                  {Number(appliedCoupon?.discountAmount || 0) > 0
                    ? formattedPrice
                    : formattedActualPrice}
                </span>
              )}
              <DiscountPercentBadge label={discountPctLabel} compact />
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-[#dbeafe] space-y-2.5">
            <CouponApplyBox
              program="Internship Program"
              appliedCoupon={appliedCoupon}
              onApply={setAppliedCoupon}
              onRemove={() => setAppliedCoupon(null)}
              disabled={isSubmitting}
              enableCelebration={programData?.couponCelebrationEnabled !== false}
              accentColor="#2563eb"
            />
            <ReferralCodeApplyBox
              program="Internship Program"
              appliedReferral={appliedReferral}
              onApply={setAppliedReferral}
              onRemove={() => setAppliedReferral(null)}
              onDraftChange={setDraftReferralCode}
              disabled={isSubmitting}
              accentColor="#2563eb"
            />
          </div>

          <div className="mt-[13px] pt-[12px] border-t border-[#dbeafe] text-[#334155] text-[12px] leading-[1.6]">
            <strong>{selectionTimeline}-Day Selection Guarantee</strong>
            <br />
            100% refund if not selected within {selectionTimeline} days, subject
            to the applicable program terms and eligibility conditions.
          </div>
        </div>

        {/* Terms */}
        <label className="flex items-start gap-[9px] mt-[20px] text-[12px] text-[#475569] leading-[1.6] cursor-pointer">
          <input
            type="checkbox"
            name="agreed"
            checked={form.agreed}
            onChange={handleChange}
            className="mt-[2px] h-[15px] w-[15px] shrink-0 accent-[#2563eb] cursor-pointer"
          />
          <span>
            I agree to the Internship Program{" "}
            <b className="text-[#172033]">Terms &amp; Conditions</b> and
            understand the{" "}
            <b className="text-[#172033]">{effectivePayableText}</b> program service
            charge and {selectionTimeline}-Day Selection Guarantee, including its
            applicable conditions.
          </span>
        </label>

        {/* Actions */}
        <div className="flex flex-col-reverse sm:flex-row gap-[10px] mt-[23px]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-[45px] w-full sm:w-auto px-[20px] rounded-[8px] bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-[13px] font-bold disabled:opacity-50 cursor-pointer transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePayment}
            disabled={isSubmitting || isCheckingProfile || !form.agreed}
            className="h-[45px] w-full sm:flex-1 px-[20px] inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-[13px] font-bold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" size={18} />
                Processing...
              </>
            ) : (
              <>
                Proceed to Pay {effectivePayableText}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>

        <div className="text-center text-[11px] text-[#94a3b8] leading-[1.6] mt-[16px]">
          Your details will be used for enrollment verification and internship
          opportunity processing.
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

      <PaymentProcessingOverlay isOpen={isVerifyingPayment} />

      <ProfileIncompleteModal
        isOpen={isProfileModalOpen}
        onClose={closeProfileModal}
      />
    </dialog>
  </div>
);
}

