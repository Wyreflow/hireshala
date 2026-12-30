import PaymentApprovalModal from "../../../components/Common_ui/Modal/PaymentApprovalModal";
import PaymentProcessingOverlay from "../../../components/Common_ui/Modal/PaymentProcessingOverlay";
import {
  startOverlayTimer,
  waitMinimumOverlayDuration,
} from "../../../utils/helper/paymentOverlayTiming";
import ProfileIncompleteModal from "../../../components/Common_ui/Modal/ProfileIncompleteModal";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X, ArrowRight, Loader2, Crown, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import { loadRazorpay, dismissRazorpayCheckout, shouldUseApprovalBypass } from "../../../utils/helper/loadRazorpay";
import usePremiumOpportunityPrice, { formatRupees } from "../../../hooks/usePremiumOpportunityPrice";
import useCooldownClock from "../../../hooks/useCooldownClock";
import {
  formatReapplyCooldownLabel,
  formatReapplyCooldownShortUnit,
  getLiveQuoteCooldownState,
  toValidDate,
} from "../../../utils/helper/reapplyCooldown";
import { usePurchaseProfileGate } from "../../../hooks/usePurchaseProfileGate";
import {
  getPremiumOpportunityQuote,
  createPremiumOpportunityOrder,
  verifyPremiumOpportunityPayment,
} from "../../../services/student/premiumOpportunity.service";

export default function PremiumApplyModal({
  isOpen,
  onClose,
  opportunityId,
  opportunityType = "JOB",
  opportunityTitle = "Premium Opportunity",
  companyName = "Company",
}) {
  const navigate = useNavigate();
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGatewayOpen, setIsGatewayOpen] = useState(false);
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);
  const [showPaymentConfirm, setShowPaymentConfirm] = useState(false);
  const [activeOrder, setActiveOrder] = useState(null);
  const [quote, setQuote] = useState(null);
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const { amount: livePrice } = usePremiumOpportunityPrice();
  const {
    isProfileModalOpen,
    isCheckingProfile,
    closeProfileModal,
    ensureProfileComplete,
    handleProfileGateError,
    confirmGatedApproval,
  } = usePurchaseProfileGate();

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setActiveOrder(null);
      setShowPaymentConfirm(false);
      if (!opportunityId) return;
      setLoadingQuote(true);
      setQuoteFailed(false);
      getPremiumOpportunityQuote({
        opportunityType: String(opportunityType).toUpperCase(),
        opportunityId,
      })
        .then((res) => {
          if (cancelled) return;
          if (res?.data?.data) {
            setQuote(res.data.data);
          } else {
              setQuoteFailed(true);
            }
          })
          .catch((err) => {
            console.error("Failed to fetch premium opportunity quote:", err);
            if (!cancelled) setQuoteFailed(true);
          })
          .finally(() => {
            if (!cancelled) {
              setLoadingQuote(false);
            }
          });
      });

    return () => {
      cancelled = true;
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, opportunityId, opportunityType, quoteAttempt]);

  const quoteUnlockAtMs =
    isOpen && quote?.inCooldown
      ? toValidDate(quote.reapplyAvailableAt)?.getTime() || null
      : null;
  const nowMs = useCooldownClock(quoteUnlockAtMs);

  useEffect(() => {
    if (!isOpen || !quote?.inCooldown || !quoteUnlockAtMs) return undefined;
    const delayMs = quoteUnlockAtMs - Date.now();
    if (delayMs <= 0 || delayMs > 24 * 60 * 60 * 1000) return undefined;
    const timerId = window.setTimeout(() => {
      setQuoteAttempt((attempt) => attempt + 1);
    }, delayMs + 200);
    return () => window.clearTimeout(timerId);
  }, [isOpen, quote?.inCooldown, quoteUnlockAtMs]);

  if (!isOpen) return null;

  const liveQuote = getLiveQuoteCooldownState(quote, nowMs);

  // The server's quote is the fee that will be charged. Until it arrives, show the fee the
  // admin has set; if neither is known, show nothing instead of a made-up number.
  const amount = liveQuote?.amount != null ? Number(liveQuote.amount) : livePrice;
  const formattedAmount = amount === null ? "—" : formatRupees(amount);
  const alreadyPaid = liveQuote?.alreadyPaid;
  const alreadyApplied = liveQuote?.alreadyApplied;
  const inCooldown = Boolean(liveQuote?.inCooldown);
  const canReapply = Boolean(liveQuote?.canReapply);

  const handlePayment = async ({ forceNewOrder = false } = {}) => {
    if (isSubmitting || isCheckingProfile || !opportunityId) return;

    if (inCooldown) {
      toast.error(formatReapplyCooldownLabel(liveQuote));
      return;
    }

    if (alreadyApplied) {
      toast.success("You have already applied for this opportunity.");
      onClose();
      void navigate("/student/applications");
      return;
    }

    if (alreadyPaid) {
      onClose();
      void navigate("/student/applications");
      return;
    }

    const gateResult = await ensureProfileComplete();
    if (!gateResult.allowed) return;

    setIsSubmitting(true);
    const proceedStartedAt = startOverlayTimer();
    try {
      let order = forceNewOrder ? null : activeOrder;
      if (!order?.id || String(order.id).startsWith("order_sim_")) {
        const orderResp = await createPremiumOpportunityOrder({
          opportunityType: String(opportunityType).toUpperCase(),
          opportunityId,
        });

        order = orderResp?.data?.data || orderResp?.data;

        if (!orderResp?.data?.success && !order?.id) {
          const errCode = orderResp?.data?.code;
          const errMsg =
            orderResp?.data?.message || "Could not initiate payment. Please try again.";
          if (errCode === "REAPPLY_COOLDOWN_ACTIVE") {
            toast.error(errMsg);
            setIsSubmitting(false);
            setQuoteAttempt((attempt) => attempt + 1);
            return;
          }
          throw new Error(errMsg);
        }

        setActiveOrder(order);
      }

      const razorpayKey = order.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
      if (shouldUseApprovalBypass(order, razorpayKey)) {
        setIsSubmitting(false);
        setShowPaymentConfirm(true);
        return;
      }

      const sdkLoaded = await loadRazorpay();
      if (sdkLoaded && razorpayKey && window.Razorpay) {
        let razorpayInstance = null;
        let paymentFailed = false;

        const closeGatewayAndShowApproval = () => {
          paymentFailed = true;
          dismissRazorpayCheckout(razorpayInstance);
          setIsSubmitting(false);
          setShowPaymentConfirm(true);
        };

        const razorpay = new window.Razorpay({
          key: razorpayKey,
          amount: order.amount,
          currency: order.currency || "INR",
          name: "Hireshala",
          description: `Premium Opportunity Fee - ${opportunityTitle}`,
          order_id: order.id,
          // Return control to the app after a failed attempt so the
          // Payment Process Approval prompt can be shown.
          retry: { enabled: false },
          theme: { color: "#0046BD" },
          modal: {
            confirm_close: false,
            ondismiss: () => {
              setIsGatewayOpen(false);
              setIsSubmitting(false);
              if (!paymentFailed) setActiveOrder(null);
            },
          },
          handler: async (razorpayResponse) => {
            setIsGatewayOpen(false);
            dismissRazorpayCheckout(razorpayInstance);
            await verifyAndProceed(razorpayResponse);
          },
        });

        razorpayInstance = razorpay;

        razorpay.on("payment.failed", (err) => {
          console.log("Razorpay card rejected/failed, dismissing gateway and prompting approval:", err);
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
      const errCode = error?.response?.data?.code || error?.code;
      if (errCode === "REAPPLY_COOLDOWN_ACTIVE") {
        toast.error(error?.response?.data?.message || error?.message || "Re-apply cooldown is active.");
        setQuoteAttempt((attempt) => attempt + 1);
        return;
      }
      console.error("Premium opportunity payment error:", error);
      setShowPaymentConfirm(true);
    }
  };

  const verifyAndProceed = async (paymentData) => {
    setIsVerifyingPayment(true);
    const startedAt = startOverlayTimer();
    try {
      const verifyResp = await verifyPremiumOpportunityPayment({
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
        "Payment verified successfully! Redirecting to application status...",
        { duration: 4000 }
      );

      setShowPaymentConfirm(false);
      onClose();
      void navigate("/student/applications", { replace: true });
    } catch (error) {
      console.error("Premium payment verification error:", error);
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
      isBlocked: isSubmitting || !opportunityId,
      activeOrder,
      createOrder: () =>
        createPremiumOpportunityOrder({
          opportunityType: String(opportunityType).toUpperCase(),
          opportunityId,
        }),
      verifyOrder: verifyAndProceed,
      setShowPaymentConfirm,
      setIsSubmitting,
      logLabel: "Payment confirmation error:",
      errorToast: "An error occurred during verification.",
    });

  const renderStatusBanner = () => {
    if (inCooldown) {
      return (
        <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed font-medium">
          <p className="font-semibold">{formatReapplyCooldownLabel(liveQuote)}</p>
          <p className="mt-0.5 text-[11px] text-amber-800">
            Re-application and fee payment are locked until the cooldown period ends.
          </p>
        </div>
      );
    }
    if (canReapply && !alreadyPaid) {
      return (
        <div className="mt-4 p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed font-medium">
          Your cooldown is complete. Pay the application fee below to submit a fresh re-application.
        </div>
      );
    }
    if (alreadyApplied) {
      return (
        <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <p className="text-xs text-emerald-800 leading-relaxed font-medium">
            You have already applied for this opportunity. You can view its status in your Applications.
          </p>
        </div>
      );
    }
    if (alreadyPaid) {
      return (
        <div className="mt-4 p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-[#0046BD] shrink-0 mt-0.5" />
          <p className="text-xs text-blue-800 leading-relaxed font-medium">
            You have already completed the application fee for this opportunity. You can proceed directly to complete your application.
          </p>
        </div>
      );
    }
    return (
      <>
        <p className="mt-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
          This opportunity is managed directly by <strong>HireShala</strong>. A one-time application processing fee applies as set by the platform.
        </p>
        <div className="mt-4 p-4 rounded-xl bg-blue-50/60 border border-blue-100 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Application Fee
            </p>
            <p className="text-xs text-slate-600">Managed Hiring Processing</p>
          </div>
          <div className="text-right">
            {loadingQuote ? (
              <Loader2 className="w-5 h-5 text-[#0046BD] animate-spin" />
            ) : (
              <span className="text-xl sm:text-2xl font-black text-[#0046BD]">
                {formattedAmount}
              </span>
            )}
          </div>
        </div>
        {amount === null && !loadingQuote && (
          <p className="mt-2 text-xs text-slate-600">
            {quoteFailed ? "We could not load the fee. " : "The fee is not available yet. "}
            <button
              type="button"
              onClick={() => setQuoteAttempt((attempt) => attempt + 1)}
              className="font-semibold text-[#0046BD] underline cursor-pointer"
            >
              Try again
            </button>
          </p>
        )}
      </>
    );
  };
  const statusBanner = renderStatusBanner();

  const buttonContent = (() => {
    if (isSubmitting) {
      return (
        <>
          <Loader2 className="animate-spin" size={19} />
          Proceeding...
        </>
      );
    }
    if (inCooldown) {
      return <span>Re-Apply Locked ({formatReapplyCooldownShortUnit(liveQuote)} left)</span>;
    }
    if (alreadyApplied) {
      return <span>View Application Status</span>;
    }
    if (alreadyPaid) {
      return (
        <>
          <span>{canReapply ? "Continue to Re-Apply" : "Continue to Apply"}</span>
          <ArrowRight size={17} />
        </>
      );
    }
    return (
      <>
        <span>Proceed to Pay {formattedAmount}</span>
        <ArrowRight size={17} />
      </>
    );
  })();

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
            className="relative w-full max-w-[500px] max-h-[92vh] overflow-y-auto overflow-x-hidden bg-white rounded-[24px] sm:rounded-[28px] p-5 sm:p-7 shadow-[0_25px_70px_rgba(0,18,60,0.25)] border border-slate-150/70 m-0 z-10 min-w-0 break-words [overflow-wrap:anywhere]"
            aria-labelledby="premium-apply-title"
          >
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[11px] tracking-wider uppercase">
            <Crown className="w-3 h-3 text-amber-600 fill-amber-500" />
            PREMIUM OPPORTUNITY
          </span>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-9 h-9 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#64748B] flex items-center justify-center disabled:opacity-50 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4 stroke-[2.5]" />
          </button>
        </div>

        <h2
          id="premium-apply-title"
          className="font-black text-2xl sm:text-[26px] text-[#0F172A] tracking-tight leading-tight mt-4"
        >
          Apply for Premium Opportunity
        </h2>

        <div className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 min-w-0">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider break-words [overflow-wrap:anywhere]">
            {companyName}
          </p>
          <p className="text-sm font-bold text-slate-900 mt-0.5 break-words [overflow-wrap:anywhere]">
            {opportunityTitle}
          </p>
        </div>

        {statusBanner}

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handlePayment}
            disabled={isSubmitting || isCheckingProfile || loadingQuote || inCooldown || (amount === null && !alreadyPaid && !alreadyApplied)}
            className="w-full flex items-center justify-center gap-2 bg-[#0046BD] hover:bg-[#003796] active:scale-[0.99] text-white font-bold px-5 py-3 rounded-full shadow-[0_4px_14px_rgba(0,70,189,0.25)] hover:shadow-[0_6px_20px_rgba(0,70,189,0.35)] transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {buttonContent}
          </button>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="w-full py-2.5 text-xs text-slate-500 hover:text-slate-700 font-semibold transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>

        <PaymentApprovalModal
          isOpen={showPaymentConfirm}
          onClose={() => {
            setShowPaymentConfirm(false);
            setActiveOrder(null);
            void handlePayment({ forceNewOrder: true });
          }}
          amount={amount}
          formattedAmount={formattedAmount}
          title={`Application Fee: ${opportunityTitle}`}
          subtitle={companyName}
          onConfirmPayment={handleConfirmPaymentYes}
          isSubmitting={isSubmitting}
          cancelLabel="No, Try Again"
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
