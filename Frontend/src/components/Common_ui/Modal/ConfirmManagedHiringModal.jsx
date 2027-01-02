import PaymentApprovalModal from "./PaymentApprovalModal";
import PaymentProcessingOverlay from "./PaymentProcessingOverlay";
import {
  startOverlayTimer,
  waitMinimumOverlayDuration,
} from "../../../utils/helper/paymentOverlayTiming";
import ProfileIncompleteModal from "./ProfileIncompleteModal";
import { usePurchaseProfileGate } from "../../../hooks/usePurchaseProfileGate";
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  X,
  Briefcase,
  Clock,
  ShieldCheck,
  Check,
  Info,
  Loader2,
  Lock,
  MapPin,
  Sparkles,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import toast from "react-hot-toast";
import LogoAvatar from "../../../pages/Candidate/Internships/ExploreInternship/components/LogoAvatar";
import {
  formatReapplyCooldownLabel,
  formatReapplyCooldownShortUnit,
  getLiveQuoteCooldownState,
  toValidDate,
} from "../../../utils/helper/reapplyCooldown";
import useCooldownClock from "../../../hooks/useCooldownClock";
import { getCandidateProfile } from "../../../services/candidate/candidateServices";
import {
  getManagedPaymentQuote,
  createManagedPaymentOrder,
  verifyManagedPayment,
} from "../../../services/candidate/managedPaymentApi";
import { loadRazorpay, dismissRazorpayCheckout, shouldUseApprovalBypass } from "../../../utils/helper/loadRazorpay";
import { tokenStorage } from "../../../utils/helper/tokenStorage";

const formatRupees = (value) =>
  `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const looksLikeInternship = (opportunity) =>
  String(opportunity?.opportunityType || opportunity?.type || opportunity?.category || opportunity?.applicationType || "")
    .toLowerCase()
    .includes("intern");

/**
 * ConfirmManagedHiringModal
 * Premium (Managed) opportunity application fee popup.
 *
 * Flow (everything about money is decided and verified by the backend):
 *  1. On open: GET quote  -> shows the real fee from the backend (or "already paid").
 *  2. Pay click: POST order -> opens Razorpay Checkout with the backend order.
 *  3. Checkout success: POST verify -> only after the backend confirms do we call
 *     onConfirmSuccess (which continues to the apply form).
 *
 * Props:
 *  - opportunityType: "JOB" | "INTERNSHIP" (derived from the opportunity when omitted)
 */
export default function ConfirmManagedHiringModal({
  isOpen,
  onClose,
  opportunity = null,
  userName = "",
  opportunityType: opportunityTypeProp = null,
  onConfirmSuccess,
}) {
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dynamicUserName, setDynamicUserName] = useState(() => {
    if (userName) return userName;
    const stored =
      localStorage.getItem("candidateName") ||
      localStorage.getItem("userName");
    if (stored) return stored;
    try {
      const userObjStr =
        localStorage.getItem("user") ||
        localStorage.getItem("candidateProfile") ||
        localStorage.getItem("candidate");
      if (userObjStr) {
        const userObj = JSON.parse(userObjStr);
        return (
          userObj?.name ||
          userObj?.fullName ||
          `${userObj?.firstName || ""} ${userObj?.lastName || ""}`.trim() ||
          ""
        );
      }
    } catch {
      // ignore
    }
    return "";
  });

  // Payment state
  const [quote, setQuote] = useState(null);
  const [quoteStatus, setQuoteStatus] = useState("idle"); // idle | loading | ready | error | login
  const [quoteError, setQuoteError] = useState("");
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [pendingVerification, setPendingVerification] = useState(null); // checkout result still to be verified
  const isMountedRef = useRef(true);
  const isBusyRef = useRef(false);
  const {
    isProfileModalOpen,
    isCheckingProfile,
    closeProfileModal,
    ensureProfileComplete,
    handleProfileGateError,
  } = usePurchaseProfileGate();

  const isBusy = isSubmitting || isVerifying || isCheckingProfile;

  const targetId = opportunity?._id || opportunity?.id || null;
  const targetType = opportunityTypeProp || (looksLikeInternship(opportunity) ? "INTERNSHIP" : "JOB");
  const quoteUnlockAtMs = quote?.inCooldown
    ? toValidDate(quote.reapplyAvailableAt)?.getTime() || null
    : null;
  const nowMs = useCooldownClock(isOpen ? quoteUnlockAtMs : null);
  const liveQuote = getLiveQuoteCooldownState(quote, nowMs);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    isBusyRef.current = isBusy;
  }, [isBusy]);

  const loadQuote = useCallback(async ({ reset = false } = {}) => {
    if (reset) {
      setPendingVerification(null);
      setActiveOrder(null);
      setQuote(null);
    }
    if (!targetId) {
      setQuoteStatus("error");
      setQuoteError("This opportunity cannot be applied to right now.");
      return;
    }
    if (!tokenStorage.hasToken()) {
      setQuoteStatus("login");
      return;
    }

    setQuoteStatus("loading");
    setQuoteError("");
    const result = await getManagedPaymentQuote({
      opportunityType: targetType,
      opportunityId: targetId,
    });
    if (!isMountedRef.current) return;

    const data = result?.data?.data;
    if (!result.success || !data) {
      setQuoteStatus("error");
      setQuoteError(result?.message || "Could not load the application fee.");
      return;
    }
    setQuote(data);
    setQuoteStatus("ready");
  }, [targetId, targetType]);

  useEffect(() => {
    if (!isOpen || !quote?.inCooldown || !quoteUnlockAtMs) return undefined;
    const delayMs = quoteUnlockAtMs - Date.now();
    if (delayMs <= 0 || delayMs > 24 * 60 * 60 * 1000) return undefined;
    const timerId = window.setTimeout(() => {
      void loadQuote();
    }, delayMs + 200);
    return () => window.clearTimeout(timerId);
  }, [isOpen, quote?.inCooldown, quoteUnlockAtMs, loadQuote]);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void loadQuote({ reset: true });
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, loadQuote]);

  // Close modal on Escape key press
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen && !isBusyRef.current) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  // Dynamically load candidate profile name if not available
  useEffect(() => {
    if (isOpen && !dynamicUserName) {
      getCandidateProfile()
        .then((res) => {
          if (res?.success) {
            const p = res.data?.data || res.data;
            const fetchedName =
              p?.fullName ||
              p?.name ||
              `${p?.firstName || ""} ${p?.lastName || ""}`.trim();
            if (fetchedName) {
              setDynamicUserName(fetchedName);
              localStorage.setItem("candidateName", fetchedName);
            }
          }
        })
        .catch(() => { });
    }
  }, [isOpen, dynamicUserName]);

  // Lock background scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Extract dynamic opportunity details
  const roleTitle =
    opportunity?.title ||
    opportunity?.jobTitle ||
    opportunity?.internshipTitle ||
    opportunity?.roleTitle ||
    opportunity?.role ||
    opportunity?.profile ||
    opportunity?.designation ||
    "Premium Opportunity";

  const companyName =
    opportunity?.company ||
    opportunity?.companyName ||
    opportunity?.companyId?.companyName ||
    opportunity?.companyId?.name ||
    opportunity?.companyDetails?.companyName ||
    opportunity?.recruiterId?.companyName ||
    "Hireshala Partner";

  const isInternship =
    String(opportunity?.opportunityType || opportunity?.type || opportunity?.category || "")
      .toLowerCase()
      .includes("intern") ||
    String(opportunity?.applicationType || "")
      .toLowerCase()
      .includes("intern");

  const opportunityBadge = isInternship
    ? "Premium Internship"
    : "Premium Job";

  const rawWorkMode =
    opportunity?.workMode ||
    opportunity?.mode ||
    opportunity?.workType ||
    opportunity?.jobType ||
    opportunity?.employmentType ||
    "On-site";

  const formatMode = (m) => {
    const s = String(m || "").toUpperCase();
    if (s === "REMOTE") return "Remote";
    if (s === "HYBRID") return "Hybrid";
    return "On-site";
  };
  const workType = formatMode(rawWorkMode);

  const rawLocation =
    (typeof opportunity?.location === "string" ? opportunity.location : opportunity?.location?.city) ||
    "India";
  const cleanLocation = rawLocation
    .replace(/^location:\s*/i, "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)[0] || "India";

  const durationOrExp = isInternship
    ? opportunity?.duration || opportunity?.internshipDuration || "3 Months"
    : opportunity?.experience || opportunity?.experienceRequired || "0-1 Years";

  const handleClose = () => {
    if (isBusyRef.current) return;
    onClose?.();
  };

  const finishSuccess = () => {
    if (onConfirmSuccess) {
      onConfirmSuccess(opportunity);
    }
    onClose?.();
  };

  const verifyCheckoutResult = async (checkoutResult) => {
    setIsVerifying(true);
    const startedAt = startOverlayTimer();
    const result = await verifyManagedPayment({
      razorpay_order_id: checkoutResult.razorpay_order_id,
      razorpay_payment_id: checkoutResult.razorpay_payment_id,
      razorpay_signature: checkoutResult.razorpay_signature,
    });
    if (result?.success) {
      await waitMinimumOverlayDuration(startedAt);
    }
    if (!isMountedRef.current) return;
    setIsVerifying(false);

    if (!result.success) {
      setPendingVerification(checkoutResult);
      toast.error(
        result?.message ||
        "We could not confirm your payment yet. Please retry. Your payment is safe.",
        { duration: 6000 }
      );
      return;
    }

    setPendingVerification(null);
    toast.success("Payment successful. Continue with your application.", {
      duration: 4000,
      style: {
        background: "#0047BA",
        color: "#fff",
        borderRadius: "14px",
        fontWeight: "bold",
        fontSize: "14px",
      },
    });
    finishSuccess();
  };

  const handleContinueAndPay = async ({ forceNewOrder = false } = {}) => {
    if (isBusyRef.current) return;

    if (pendingVerification && !forceNewOrder) {
      await verifyCheckoutResult(pendingVerification);
      return;
    }
    if (forceNewOrder) setPendingVerification(null);

    if (liveQuote?.inCooldown) {
      toast.error(formatReapplyCooldownLabel(liveQuote));
      return;
    }
    if (quote?.alreadyApplied) {
      toast.success("You have already applied for this opportunity.");
      onClose?.();
      return;
    }
    if (quote?.alreadyPaid || quote?.paymentRequired === false) {
      finishSuccess();
      return;
    }

    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) return;

    setIsSubmitting(true);
    const proceedStartedAt = startOverlayTimer();
    try {
      let order = forceNewOrder ? null : activeOrder;
      if (!order?.id || String(order.id).startsWith("order_sim_")) {
        const orderResult = await createManagedPaymentOrder({
          opportunityType: targetType,
          opportunityId: targetId,
        });
        order = orderResult?.data?.data || orderResult?.data;

        if (!orderResult.success || !order?.id) {
          if (handleProfileGateError(orderResult)) {
            setIsSubmitting(false);
            return;
          }
          toast.error(orderResult?.message || "Could not start the payment. Please try again.");
          void loadQuote();
          setIsSubmitting(false);
          return;
        }

        setActiveOrder(order);
      }

      const razorpayKey = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (shouldUseApprovalBypass(order, razorpayKey)) {
        setIsSubmitting(false);
        setShowApprovalModal(true);
        return;
      }

      const sdkLoaded = await loadRazorpay();
      if (sdkLoaded && razorpayKey && window.Razorpay) {
        let checkoutInstance = null;
        let paymentFailed = false;

        const closeGatewayAndShowApproval = () => {
          paymentFailed = true;
          dismissRazorpayCheckout(checkoutInstance);
          setIsSubmitting(false);
          setShowApprovalModal(true);
        };

        const checkout = new window.Razorpay({
          key: razorpayKey,
          amount: order.amount,
          currency: order.currency || "INR",
          order_id: order.id,
          name: "Hireshala",
          description: `Application fee: ${roleTitle}`,
          prefill: {
            name: dynamicUserName || undefined,
            contact: "9999999999",
            email: "candidate@hireshala.com",
          },
          // Return control to the app after a failed attempt so the
          // Payment Process Approval prompt can be shown.
          retry: { enabled: false },
          theme: { color: "#0047BA" },
          handler: (checkoutResult) => {
            setIsGatewayOpen(false);
            dismissRazorpayCheckout(checkoutInstance);
            setIsSubmitting(false);
            setShowApprovalModal(false);
            void verifyCheckoutResult(checkoutResult);
          },
          modal: {
            confirm_close: false,
            ondismiss: () => {
              if (!isMountedRef.current) return;
              setIsGatewayOpen(false);
              setIsSubmitting(false);
              if (!paymentFailed) setActiveOrder(null);
            },
          },
        });

        checkoutInstance = checkout;

        checkout.on("payment.failed", (err) => {
          console.log("Razorpay payment failed, closing gateway and prompting approval:", err);
          setIsGatewayOpen(false);
          closeGatewayAndShowApproval();
        });

        await waitMinimumOverlayDuration(proceedStartedAt, { minMs: 350 });
        if (!isMountedRef.current) return;
        setIsSubmitting(false);
        setIsGatewayOpen(true);
        checkout.open();
      } else {
        setIsSubmitting(false);
        setShowApprovalModal(true);
      }
    } catch (err) {
      setIsSubmitting(false);
      if (handleProfileGateError(err)) {
        return;
      }
      console.error("Payment gateway initiation error:", err);
      setShowApprovalModal(true);
    }
  };

  const handleApprovePayment = async () => {
    if (isBusyRef.current) return;
    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) {
      setShowApprovalModal(false);
      return;
    }
    setIsSubmitting(true);
    const proceedStartedAt = startOverlayTimer();
    try {
      let order = activeOrder;
      if (!order?.id) {
        const orderResult = await createManagedPaymentOrder({
          opportunityType: targetType,
          opportunityId: targetId,
        });
        if (!orderResult?.success && handleProfileGateError(orderResult)) {
          setIsSubmitting(false);
          setShowApprovalModal(false);
          return;
        }
        order = orderResult?.data?.data || orderResult?.data;
      }

      if (!order?.id) {
        toast.error("Could not complete verification. Please retry payment.");
        void loadQuote();
        setIsSubmitting(false);
        setShowApprovalModal(false);
        return;
      }

      const simulatedResult = {
        razorpay_order_id: order.id,
        razorpay_payment_id: `pay_sim_${Date.now()}`,
        razorpay_signature: "simulated_signature",
      };

      setShowApprovalModal(false);
      await verifyCheckoutResult(simulatedResult);
    } catch (err) {
      if (handleProfileGateError(err)) {
        setIsSubmitting(false);
        setShowApprovalModal(false);
        return;
      }
      console.error("Payment approval error:", err);
      toast.error("Something went wrong while confirming payment. Please try again.");
      setIsSubmitting(false);
      setShowApprovalModal(false);
    }
  };

  const feeLabel =
    quoteStatus === "loading" || quoteStatus === "idle"
      ? "Loading..."
      : quoteStatus === "ready" && quote?.paymentRequired !== false
        ? formatRupees(quote?.amount)
        : quoteStatus === "ready"
          ? "No fee"
          : "Not available";

  const canPay = quoteStatus === "ready";

  const payButtonLabel = pendingVerification
    ? "Retry Confirmation"
    : liveQuote?.inCooldown
      ? `Re-Apply Locked (${formatReapplyCooldownShortUnit(liveQuote)} left)`
      : liveQuote?.alreadyApplied
        ? "Already applied"
        : liveQuote?.alreadyPaid || liveQuote?.paymentRequired === false
          ? liveQuote?.canReapply
            ? "Continue to Re-Apply"
            : "Continue to Apply"
          : liveQuote?.canReapply
            ? `Pay ${feeLabel} & Re-Apply`
            : `Proceed to Pay ${feeLabel}`;

  const handlePolicyClick = (e) => {
    e.preventDefault();
    onClose?.();
    void navigate("/student/dashboard");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200 overflow-y-auto overscroll-contain"
    >
      {!(isGatewayOpen || isVerifying) && (
        <>
          <button
            type="button"
            aria-label="Close modal"
            onClick={handleClose}
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
          />
          {/* Modal Card */}
          <div className="relative z-10 w-full max-w-[480px] max-h-[92vh] overflow-y-auto overflow-x-hidden bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 transform transition-all animate-in zoom-in-95 duration-200 font-sans min-w-0 break-words [overflow-wrap:anywhere]">
        {/* Header - Royal Brand Blue Gradient with clean accents */}
        <div className="relative bg-gradient-to-r from-[#003896] via-[#0047BA] to-[#0A58CA] px-5 sm:px-6 py-4 text-white overflow-hidden">
          {/* Subtle Ambient Glow */}
          <div
            className="absolute -top-12 -right-12 w-40 h-40 rounded-full pointer-events-none opacity-25"
            style={{
              background: "radial-gradient(circle, #93C5FD 0%, transparent 70%)",
            }}
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center text-white shrink-0 shadow-inner">
                <ShieldCheck className="w-5 h-5 text-white stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base sm:text-[17px] font-bold text-white tracking-tight leading-snug truncate">
                  Confirm Your Application
                </h3>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                  <p className="text-xs text-blue-100/90 font-medium leading-tight truncate">
                    HireShala Verified Managed Hiring
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              disabled={isBusy}
              className="text-white/80 hover:text-white p-1.5 rounded-full hover:bg-white/15 transition cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X size={18} strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5.5 bg-white space-y-3.5">
          {/* Opportunity Snapshot Card */}
          <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-3.5 flex items-start gap-3.5 transition-all">
            <LogoAvatar
              item={opportunity}
              size={48}
              className="rounded-xl flex-shrink-0 border border-slate-200/90 shadow-2xs bg-white"
            />

            <div className="flex flex-col flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider truncate">
                  {companyName}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full shrink-0">
                  <Sparkles className="w-2.5 h-2.5 text-amber-500 fill-amber-500" />
                  Premium
                </span>
              </div>

              <h4 className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug mt-0.5 truncate">
                {roleTitle}
              </h4>

              {/* Badges / Specifications Row */}
              <div className="flex items-center gap-2 mt-2 flex-wrap text-[11px]">
                <span className="inline-flex items-center gap-1 font-semibold text-blue-700 bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md">
                  <Briefcase className="w-3 h-3 text-blue-600" />
                  {opportunityBadge}
                </span>

                <span className="inline-flex items-center gap-1 text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md font-medium">
                  <Clock className="w-3 h-3 text-slate-400" />
                  {workType}
                </span>

                <span className="inline-flex items-center gap-1 text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md font-medium">
                  <MapPin className="w-3 h-3 text-slate-400" />
                  {cleanLocation}
                </span>

                {durationOrExp && (
                  <span className="text-slate-500 text-[11px] font-medium hidden sm:inline-block">
                    • {durationOrExp}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Value Inclusions Strip */}
          <div className="bg-white rounded-xl border border-slate-100 p-3.5 space-y-2.5">
            <h5 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <span>What's Included in Your Application</span>
            </h5>

            <ul className="space-y-2.5 text-left">
              {[
                "100% Interview Guarantee",
                "Complete Hiring Management",
                "Selection / Rejection Updates",
                "Dedicated Candidate Support",
                "Joining Assistance",
              ].map((benefit) => (
                <li key={benefit} className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#FBBF24] text-white shadow-2xs"
                  >
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  </span>
                  <span className="text-xs font-semibold text-slate-900 leading-snug">
                    {benefit}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Application Fee Summary Box */}
          <div className="bg-gradient-to-br from-blue-50/70 via-indigo-50/30 to-white rounded-2xl p-4 flex items-center justify-between border border-blue-200/70 shadow-2xs">
            <div>
              <span className="text-[11px] text-slate-600 font-semibold uppercase tracking-wider block leading-tight">
                Application Fee
              </span>
              <div className="text-2xl sm:text-[26px] font-extrabold text-[#0047BA] leading-tight my-0.5 tracking-tight">
                {feeLabel}
              </div>
              <span className="text-[11px] text-slate-500 font-normal leading-tight flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                One opportunity · Single application
              </span>
            </div>

            <div className="flex flex-col items-end gap-1 shrink-0">
              <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700 bg-white/90 border border-slate-200/90 rounded-lg px-2.5 py-1.5 shadow-2xs">
                <Lock className="w-3.5 h-3.5 text-emerald-600 stroke-[2.2]" />
                <span>Secure Checkout</span>
              </div>
              <span className="text-[9.5px] font-medium text-slate-400">
                Razorpay Verified
              </span>
            </div>
          </div>

          {/* Payment Status Messages */}
          {quoteStatus === "login" && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2" role="status">
              <Info className="w-4 h-4 text-amber-600 shrink-0" />
              <span>Please log in as a candidate to apply and process the application fee.</span>
            </div>
          )}

          {quoteStatus === "error" && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between gap-3" role="alert">
              <span>{quoteError}</span>
              <button
                type="button"
                onClick={loadQuote}
                className="font-bold text-[#0047BA] hover:underline cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {pendingVerification && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs" role="alert">
              Payment received. Click below to verify reference: <strong className="font-mono">{pendingVerification.razorpay_payment_id}</strong>
            </div>
          )}

          {liveQuote?.inCooldown && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2" role="status">
              <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">{formatReapplyCooldownLabel(liveQuote)}</p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  You can pay the application fee and submit a fresh application once the cooldown period ends, provided this opportunity is still open.
                </p>
              </div>
            </div>
          )}

          {quote?.canReapply && !quote?.alreadyPaid && !pendingVerification && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-start gap-2" role="status">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>Cooldown complete. Pay the application fee below to submit a fresh re-application.</span>
            </div>
          )}

          {quote?.alreadyPaid && !quote?.alreadyApplied && !quote?.inCooldown && !pendingVerification && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2" role="status">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Fee already paid for this opportunity. Proceed to complete your application.</span>
            </div>
          )}

          {/* Transparency & Refund Policy Note */}
          <div className="flex items-start gap-2 pt-0.5 text-[11px] text-slate-500 leading-normal">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" strokeWidth={2} />
            <div>
              <span>
                Fee covers priority screening & review for this role. Does not guarantee selection.
              </span>{" "}
              <button
                type="button"
                onClick={handlePolicyClick}
                className="text-[#0047BA] font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>View Refund Policy</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleClose}
              disabled={isBusy}
              className="w-1/3 h-11 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-100/70 hover:border-slate-300 transition-all cursor-pointer flex items-center justify-center disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Cancel
            </button>

            {quoteStatus === "login" ? (
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  void navigate("/candidate-login");
                }}
                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#0047BA] to-[#0052CC] hover:from-[#003896] hover:to-[#0047BA] text-white font-semibold text-sm transition-all shadow-sm hover:shadow-md active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2"
              >
                <span>Log in to Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  isBusy ||
                  !canPay ||
                  Boolean(quote?.inCooldown) ||
                  Boolean(quote?.alreadyApplied && !pendingVerification)
                }
                onClick={handleContinueAndPay}
                className="flex-1 h-11 rounded-xl bg-gradient-to-r from-[#0047BA] to-[#0052CC] hover:from-[#003896] hover:to-[#0047BA] text-white font-semibold text-sm transition-all shadow-sm hover:shadow-md active:scale-[0.99] cursor-pointer flex items-center justify-center gap-2 disabled:opacity-65 disabled:cursor-not-allowed disabled:pointer-events-none disabled:shadow-none"
              >
                {isBusy ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>{isVerifying ? "Confirming..." : "Proceeding..."}</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <span>{payButtonLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </span>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
        </>
      )}
      {/* Payment Credentials & Approval Modal */}
      <PaymentApprovalModal
        isOpen={showApprovalModal && !isVerifying}
        onClose={() => {
          setShowApprovalModal(false);
          setActiveOrder(null);
          setPendingVerification(null);
          void handleContinueAndPay({ forceNewOrder: true });
        }}
        amount={quote?.amount}
        formattedAmount={feeLabel}
        title={`Application Fee: ${roleTitle}`}
        subtitle={companyName}
        candidateName={dynamicUserName}
        onConfirmPayment={handleApprovePayment}
        isSubmitting={isBusy}
        cancelLabel="No, Try Again"
      />
      <PaymentProcessingOverlay isOpen={isVerifying} />
      <ProfileIncompleteModal
        isOpen={isProfileModalOpen}
        onClose={closeProfileModal}
      />
    </div>
  );
}