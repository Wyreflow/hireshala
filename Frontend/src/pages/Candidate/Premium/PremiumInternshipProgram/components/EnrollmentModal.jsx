import PaymentApprovalModal from "../../../../../components/Common_ui/Modal/PaymentApprovalModal";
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

const CANDIDATE_TYPES = ["Student", "Fresher"];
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
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);

  const [form, setForm] = useState({
    fullName: null,
    mobile: null,
    email: null,
    candidateType: "",
    profile: "",
    agreed: false,
  });
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const selectionTimeline = Math.max(
    Number(programData?.selectionTimeline) || 0,
    100
  );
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

  const formattedPrice =
    programData?.price != null
      ? `₹${Number(programData.price).toLocaleString("en-IN")}`
      : "—";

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
      profile:
        profiles.length === 0 || profiles.some(({ name }) => name === form.profile)
          ? ""
          : "Select an internship profile.",
    };
    setErrors(validationErrors);
    if (Object.values(validationErrors).some(Boolean)) return;

    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) return;
    setIsSubmitting(true);

    try {
      const paymentResp = await createInternshipProgramPaymentOrder({
        fullName: cleanName,
        mobile: cleanMobile,
        email: cleanEmail,
        profile: form.profile,
        candidateType: form.candidateType,
        agreed: form.agreed,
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
      setIsSubmitting(false);
    }
  };

  const handleConfirmPaymentYes = () =>
    confirmGatedApproval({
      isBlocked: isSubmitting,
      activeOrder,
      createOrder: () =>
        createInternshipProgramPaymentOrder({
          fullName: String(fullName || "").trim(),
          mobile: normalizeMobile(mobile),
          email: String(email || "").trim(),
          profile: form.profile,
          candidateType: form.candidateType,
          agreed: form.agreed,
        }),
      verifyOrder: verifyAndRedirect,
      setShowPaymentConfirm,
      setIsSubmitting,
      logLabel: "Internship program payment error:",
      errorToast: "Could not process payment.",
    });

  return (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
  >
    <button
      type="button"
      aria-label="Close enrollment modal"
      onClick={onClose}
      disabled={isSubmitting}
      className="absolute inset-0 h-full w-full border-0 bg-slate-950/65 p-0 backdrop-blur-sm disabled:cursor-not-allowed"
    />
    <dialog
      open
      className="relative z-10 m-0 w-full max-w-3xl max-h-[92vh] overflow-y-auto border-0 bg-white p-0 rounded-[24px] sm:rounded-[28px] shadow-[0_25px_70px_rgba(0,18,60,0.25)]"
      aria-labelledby="enrollment-title"
    >
      {/* Header */}
      <div className="relative bg-[#0A3A8F] text-white px-5 sm:px-8 py-5 sm:py-6">
        <h2 id="enrollment-title" className="font-bold text-xl sm:text-2xl pr-24">
          Internship Program Enrollment
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-blue-100 pr-24">
          {formattedPrice} One-Time Program Service Charge — Guaranteed 8-week
          structured internship
        </p>
        <button
          type="button"
          onClick={onClose}
          disabled={isSubmitting}
          className="absolute top-4 right-4 sm:top-5 sm:right-6 rounded-full bg-white/15 hover:bg-white/25 px-4 py-1.5 text-sm font-semibold disabled:opacity-50 cursor-pointer"
        >
          Close
        </button>
      </div>

      {/* Charge strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#EEF4FF] px-5 sm:px-8 py-3 text-xs sm:text-sm">
        <span className="font-bold text-[#0052CC]">
          Program Service Charge: {formattedPrice} (One-Time)
        </span>
        <span className="text-slate-600">
          100% refundable if not selected within {selectionTimeline} days*
        </span>
      </div>

      {/* Form */}
      <div className="px-5 sm:px-8 py-5 sm:py-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="fullName" className="block text-sm font-semibold text-slate-800 mb-1.5">
            Full Name <span className="text-red-500">*</span>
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
            className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#0052CC] focus:ring-2 focus:ring-blue-100"
          />
          {errors.fullName && <p className="mt-1 text-xs text-red-600">{errors.fullName}</p>}
        </div>

        <div>
          <label htmlFor="mobile" className="block text-sm font-semibold text-slate-800 mb-1.5">
            Mobile No <span className="text-red-500">*</span>
          </label>
          <div className="flex h-12 rounded-xl border border-slate-200 overflow-hidden focus-within:border-[#0052CC] focus-within:ring-2 focus-within:ring-blue-100">
            <span className="flex items-center px-4 bg-slate-50 text-sm font-semibold border-r border-slate-200">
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
              className="flex-1 min-w-0 px-4 text-sm outline-none"
            />
          </div>
          {errors.mobile && <p className="mt-1 text-xs text-red-600">{errors.mobile}</p>}
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-semibold text-slate-800 mb-1.5">
            Email ID <span className="text-red-500">*</span>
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
            className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#0052CC] focus:ring-2 focus:ring-blue-100"
          />
          {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
        </div>

        <div>
          <label htmlFor="candidateType" className="block text-sm font-semibold text-slate-800 mb-1.5">
            Candidate Type <span className="text-red-500">*</span>
          </label>
          <select
            id="candidateType"
            name="candidateType"
            value={form.candidateType}
            onChange={handleChange}
            required
            aria-invalid={Boolean(errors.candidateType)}
            className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#0052CC] bg-white"
          >
            <option value="">Select candidate type</option>
            {CANDIDATE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          {errors.candidateType && <p className="mt-1 text-xs text-red-600">{errors.candidateType}</p>}
        </div>

        {profiles.length > 0 && (
          <div className="sm:col-span-2">
            <label htmlFor="profile" className="block text-sm font-semibold text-slate-800 mb-1.5">
              Profile <span className="text-red-500">*</span>
            </label>
            <select
              id="profile"
              name="profile"
              value={form.profile}
              onChange={handleChange}
              required
              aria-invalid={Boolean(errors.profile)}
              className="w-full h-12 rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#0052CC] bg-white"
            >
              <option value="">Choose an internship profile to view track details</option>
              {profiles.map((profile) => (
                <option key={profile.name} value={profile.name}>
                  {profile.name}
                </option>
              ))}
            </select>
            {errors.profile && <p className="mt-1 text-xs text-red-600">{errors.profile}</p>}
          </div>
        )}

        {selectedProfile && (
          <div className="sm:col-span-2 bg-[#F8FAFC] border border-slate-200 border-l-[3px] border-l-[#0B2E7A] rounded-r-2xl rounded-l-md px-4 sm:px-5 py-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-slate-900 tracking-tight">
                {selectedProfile.name}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                {buildProfilePills(selectedProfile).map((tag, index) => (
                  <span
                    key={tag}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-tight ${
                      index === 0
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
              <p className="text-[13px] text-slate-600 leading-relaxed whitespace-pre-line">
                {selectedProfile.description}
              </p>
            )}
          </div>
        )}

        <label className="sm:col-span-2 flex items-start gap-3 text-sm text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            name="agreed"
            checked={form.agreed}
            onChange={handleChange}
            className="mt-1 h-4 w-4 shrink-0"
          />
          <span>
            I agree to the Internship Program{" "}
            <b className="text-slate-900">Terms &amp; Conditions</b> and understand
            that the <b className="text-slate-900">{formattedPrice}</b> one-time
            program service charge includes the {selectionTimeline}-Day Selection
            Guarantee.
          </span>
        </label>
      </div>

      {/* Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 px-5 sm:px-8 py-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {formattedPrice} one-time program service charge
          </p>
          <p className="text-2xl font-extrabold text-slate-900">{formattedPrice}</p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="h-12 px-6 rounded-xl border border-slate-200 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handlePayment}
            disabled={isSubmitting || isCheckingProfile || !form.agreed}
            className="h-12 flex-1 sm:flex-none px-6 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0052CC] hover:bg-[#0041a8] text-white text-sm font-bold disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="animate-spin" size={18} />
                Processing...
              </>
            ) : (
              <>
                Proceed to Pay {formattedPrice}
                <ArrowRight size={16} />
              </>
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
        formattedAmount={formattedPrice}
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
  </div>
);
}

