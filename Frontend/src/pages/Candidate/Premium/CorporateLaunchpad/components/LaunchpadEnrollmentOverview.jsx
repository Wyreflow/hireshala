import { useState } from "react";
import { Briefcase, Calendar, Check, Clock, Copy, FileText, Hash, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { useSafeTimeout } from "../../../../../hooks/useSafeTimeout";
import StudentReferEarnCard from "../../../../../components/StudentReferEarnCard";
import LaunchpadStatusCard from "./LaunchpadStatusCard";

const formatRupees = (value) =>
  `\u20B9${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

const getStatusBadgeConfig = (code) => {
  switch (code) {
    case "ONGOING":
      return {
        label: "Approved · Payment Due",
        pill: "bg-blue-50 text-[#1D4ED8] border-blue-200",
        dot: "bg-[#2563EB]",
      };
    case "COMPLETED":
      return {
        label: "Payment Completed",
        pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dot: "bg-emerald-500",
      };
    case "ONBOARDED":
      return {
        label: "Onboarded",
        pill: "bg-emerald-50 text-emerald-700 border-emerald-200",
        dot: "bg-emerald-500",
      };
    case "CLOSED":
      return {
        label: "Closed",
        pill: "bg-slate-100 text-slate-700 border-slate-200",
        dot: "bg-slate-500",
      };
    case "REJECTED":
      return {
        label: "Not Approved",
        pill: "bg-rose-50 text-rose-700 border-rose-200",
        dot: "bg-rose-500",
      };
    case "REFUND":
      return {
        label: "Refunded",
        pill: "bg-purple-50 text-purple-700 border-purple-200",
        dot: "bg-purple-500",
      };
    default:
      return {
        label: "Approval Pending",
        pill: "bg-amber-50 text-amber-700 border-amber-200",
        dot: "bg-amber-500",
      };
  }
};

export default function LaunchpadEnrollmentOverview({ info }) {
  const [copiedId, setCopiedId] = useState(false);
  const scheduleTimeout = useSafeTimeout();

  if (!info?.registered) return null;

  const handleCopyEnrollmentId = async (value) => {
    if (!value || value === "—") return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      scheduleTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard access may be restricted; ignore safely.
    }
  };

  const code = String(info.status?.code || "PENDING").toUpperCase();
  const statusBadge = getStatusBadgeConfig(code);

  const registeredStepDate =
    info.registrationDate ||
    info.history?.find((step) => step.key === "registered")?.date;
  const formattedRegDate = formatDate(registeredStepDate);

  const fees = info.fees || {};
  const totalFee = Number(fees.total) || Number(info.publishedProgramFee) || 120000;
  const paid = Number(fees.paid) || 0;
  const remaining = Number.isFinite(Number(fees.remaining))
    ? Math.max(0, Number(fees.remaining))
    : Math.max(0, totalFee - paid);
  const registrationPaid = Number(fees.registrationPaid) || paid;
  const installmentsPaid = Number(fees.installmentsPaid) || 0;
  const discountAmount = Number(info.discountAmount) || 0;
  const publishedProgramFee =
    Number(info.publishedProgramFee) ||
    (discountAmount > 0 ? totalFee + discountAmount : totalFee);

  const commitmentDays =
    Number.isInteger(Number(info.commitmentDays)) && Number(info.commitmentDays) >= 1
      ? Number(info.commitmentDays)
      : 60;
  const remainingDays = Number.isFinite(Number(info.remainingDays))
    ? Math.max(0, Number(info.remainingDays))
    : commitmentDays;
  const daysPassed = Number.isFinite(Number(info.daysPassed))
    ? Math.min(commitmentDays, Math.max(0, Number(info.daysPassed)))
    : Math.max(0, commitmentDays - remainingDays);
  const commitmentPercent =
    commitmentDays > 0
      ? Math.min(100, Math.max(0, Math.round((daysPassed / commitmentDays) * 100)))
      : 0;

  const isApproved = ["ONGOING", "COMPLETED", "ONBOARDED", "CLOSED"].includes(code);
  const isOnboarded = code === "ONBOARDED";
  const isPaymentFullyDone =
    ["COMPLETED", "ONBOARDED"].includes(code) && remaining <= 0;
  const paymentCompletionStepDate =
    info.paymentCompletionDate ||
    info.paymentCompletedAt ||
    info.completedAt ||
    info.history?.find((step) => step.key === "completed")?.date;
  const formattedPaymentCompletionDate = formatDate(paymentCompletionStepDate);

  if (isOnboarded) {
    return (
      <div className="mx-auto flex flex-1 w-full max-w-6xl flex-col space-y-3 px-4 py-2 sm:px-6 sm:py-3 lg:px-8">
        <section
          aria-label="Corporate Launchpad onboarded confirmation"
          className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_4px_18px_-8px_rgba(15,23,42,0.12)]"
        >
          <div className="border-b border-slate-100 bg-gradient-to-r from-[#F8FAFF] via-white to-[#F0FDF7] px-5 pb-3.5 pt-3.5 sm:px-6 sm:pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#0052CC] ring-1 ring-inset ring-blue-200/80">
                <ShieldCheck className="h-3.5 w-3.5" />
                Corporate Launchpad
              </span>

              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold shadow-2xs ${statusBadge.pill}`}
              >
                <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
                {statusBadge.label}
              </span>
            </div>

            <div className="mt-3 flex items-start gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm shadow-emerald-200/80">
                <Check className="h-5 w-5 stroke-[2.75]" />
              </span>
              <div className="min-w-0">
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                  Thank you for choosing Hireshala
                </h1>
                <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 sm:text-base">
                  <Sparkles className="h-4 w-4 text-emerald-600" />
                  <span>You are onboarded</span>
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">
                  Your Corporate Launchpad enrollment is complete and your onboarding access is active. Welcome aboard!
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 p-4 sm:px-6 sm:py-3">
            <dl className="grid grid-cols-1 divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-[#F8FAFC] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-[#0052CC]">
                  <Hash className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500">Enrollment ID</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <span className="font-mono tabular-nums">{info.enrollmentId || "—"}</span>
                    {info.enrollmentId && (
                      <button
                        type="button"
                        onClick={() => handleCopyEnrollmentId(info.enrollmentId)}
                        aria-label={copiedId ? "Enrollment ID copied" : "Copy enrollment ID"}
                        title={copiedId ? "Copied" : "Copy"}
                        className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md transition ${
                          copiedId
                            ? "bg-emerald-50 text-emerald-600"
                            : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        }`}
                      >
                        {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      </button>
                    )}
                  </dd>
                </div>
              </div>

              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-[#0052CC]">
                  <Briefcase className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500">Profile name</dt>
                  <dd className="mt-0.5 truncate text-sm font-bold text-slate-900">
                    {info.selectedProfile || "—"}
                  </dd>
                </div>
              </div>

              <div className="flex items-center gap-3 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-[#0052CC]">
                  <Calendar className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <dt className="text-[11px] font-medium text-slate-500">Registration date</dt>
                  <dd className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                    {formattedRegDate}
                  </dd>
                </div>
              </div>
            </dl>

            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-2 text-xs">
              <span className="text-slate-400">Corporate Launchpad · Enrollment Record</span>
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified &amp; Active
              </span>
            </div>
          </div>
        </section>

        <StudentReferEarnCard
          programLabel="Corporate Launchpad"
          expanded
          className="flex-1"
        />
      </div>
    );
  }

  return (
    <div
      className={`mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8 ${
        isPaymentFullyDone
          ? "flex flex-1 flex-col space-y-3 py-2.5 sm:py-3"
          : "space-y-5 py-6"
      }`}
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#0052CC] ring-1 ring-inset ring-blue-200/80">
            <ShieldCheck className="h-3.5 w-3.5" />
            Corporate Launchpad
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px]">
            Your enrollment overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your registration, approval and program onboarding in one place.
          </p>
        </div>

        <span
          className={`inline-flex w-fit shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-2xs ${statusBadge.pill}`}
        >
          <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
          {statusBadge.label}
        </span>
      </div>

      {/* Card 1: Enrollment details */}
      <section
        aria-label="Enrollment details"
        className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_12px_-6px_rgba(15,23,42,0.08)] ${
          isPaymentFullyDone ? "p-4 sm:p-5" : "p-5 sm:p-6"
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 ${
            isPaymentFullyDone ? "pb-3" : "pb-4"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#0052CC]">
              <FileText className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900">Enrollment details</h2>
          </div>
          {formattedRegDate !== "—" && (
            <p className="text-xs font-medium text-slate-400 sm:text-sm">
              Registration completed · {formattedRegDate}
            </p>
          )}
        </div>

        <dl
          className={`grid grid-cols-2 gap-x-6 ${
            isPaymentFullyDone
              ? "mt-3.5 gap-y-3.5 lg:grid-cols-3"
              : "mt-5 gap-y-5 lg:grid-cols-4"
          }`}
        >
          <div>
            <dt className="text-xs font-medium text-slate-400">Enrollment ID</dt>
            <dd className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-900 sm:text-[15px]">
              <span className="tabular-nums">{info.enrollmentId || "—"}</span>
              {info.enrollmentId && (
                <button
                  type="button"
                  onClick={() => handleCopyEnrollmentId(info.enrollmentId)}
                  aria-label={copiedId ? "Enrollment ID copied" : "Copy enrollment ID"}
                  title={copiedId ? "Copied" : "Copy"}
                  className={`inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md transition ${
                    copiedId
                      ? "bg-emerald-50 text-emerald-600"
                      : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  }`}
                >
                  {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                </button>
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-400">Profile name</dt>
            <dd className="mt-1.5 text-sm font-bold text-slate-900 sm:text-[15px]">
              {info.selectedProfile || "—"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-400">Enrollment status</dt>
            <dd className="mt-1.5">
              <span
                className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${statusBadge.pill}`}
              >
                {statusBadge.label}
              </span>
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-400">Registration date</dt>
            <dd className="mt-1.5 text-sm font-bold tabular-nums text-slate-900 sm:text-[15px]">
              {formattedRegDate}
            </dd>
          </div>

          {isPaymentFullyDone && (
            <div>
              <dt className="text-xs font-medium text-slate-400">
                Payment completion date
              </dt>
              <dd className="mt-1.5 text-sm font-bold tabular-nums text-slate-900 sm:text-[15px]">
                {formattedPaymentCompletionDate}
              </dd>
            </div>
          )}

          <div>
            <dt className="text-xs font-medium text-slate-400">Registration</dt>
            <dd className="mt-1.5 text-sm font-bold text-emerald-600 sm:text-[15px]">
              Completed
            </dd>
          </div>

          {!isPaymentFullyDone && (
            <div>
              <dt className="text-xs font-medium text-slate-400">Registration fee paid</dt>
              <dd className="mt-1.5 text-sm font-bold tabular-nums text-slate-900 sm:text-[15px]">
                {formatRupees(registrationPaid)}
              </dd>
            </div>
          )}

          {(!isPaymentFullyDone || Boolean(info.couponCode) || discountAmount > 0) && (
            <>
              <div>
                <dt className="text-xs font-medium text-slate-400">Coupon code used</dt>
                <dd className="mt-1.5 text-sm font-bold text-slate-900 sm:text-[15px]">
                  {info.couponCode ? (
                    <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                      {info.couponCode}
                    </span>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-400">Discount applied</dt>
                <dd
                  className={`mt-1.5 text-sm font-bold tabular-nums sm:text-[15px] ${
                    discountAmount > 0 ? "text-emerald-600" : "text-slate-900"
                  }`}
                >
                  {formatRupees(discountAmount)}
                </dd>
              </div>
            </>
          )}

          {info.referralCode && (
            <div>
              <dt className="text-xs font-medium text-slate-400">Referral code used</dt>
              <dd className="mt-1.5 text-sm font-bold text-slate-900 sm:text-[15px]">
                <span className="inline-flex rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700">
                  {info.referralCode}
                </span>
              </dd>
            </div>
          )}
        </dl>
      </section>

      {/* Card 2: Program fee summary */}
      {!isPaymentFullyDone && (
        <section
        aria-label="Program fee summary"
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-6px_rgba(15,23,42,0.08)] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Wallet className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold text-slate-900">Program fee summary</h2>
          </div>
          <p className="rounded-full bg-slate-50 px-3 py-1 text-xs font-medium text-slate-500 ring-1 ring-inset ring-slate-200/70">
            Published program fee: {formatRupees(publishedProgramFee)}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition duration-200 hover:border-slate-300/80 hover:bg-white hover:shadow-xs">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
              Program fee after discount
            </p>
            <p className="mt-2 text-xl font-bold tracking-tight tabular-nums text-slate-900 sm:text-2xl">
              {formatRupees(totalFee)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {discountAmount > 0 ? "Discount adjusted" : "Standard program fee"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition duration-200 hover:border-emerald-200 hover:bg-white hover:shadow-xs">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Total fees paid
            </p>
            <p className="mt-2 text-xl font-bold tracking-tight tabular-nums text-emerald-600 sm:text-2xl">
              {formatRupees(paid)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {installmentsPaid > 0
                ? "Registration & fee payments received"
                : "Registration payment received"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition duration-200 hover:border-amber-200 hover:bg-white hover:shadow-xs">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  remaining > 0 ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              Pending fees
            </p>
            <p
              className={`mt-2 text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
                remaining > 0 ? "text-amber-600" : "text-emerald-600"
              }`}
            >
              {formatRupees(remaining)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {remaining <= 0
                ? "All dues cleared"
                : isApproved
                  ? "Payment due now"
                  : "Pay after approval"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 transition duration-200 hover:border-blue-200 hover:bg-white hover:shadow-xs">
            <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1D4ED8]" />
              Discount applied
            </p>
            <p className="mt-2 text-xl font-bold tracking-tight tabular-nums text-[#1D4ED8] sm:text-2xl">
              {formatRupees(discountAmount)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {info.couponCode ? `Coupon: ${info.couponCode}` : "No coupon applied"}
            </p>
          </div>
        </div>

        {/* Deployment Commitment Banner */}
        <div className="mt-4 flex flex-col gap-4 rounded-xl border border-blue-100/80 bg-gradient-to-r from-blue-50/60 via-slate-50/60 to-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#1D4ED8] shadow-2xs ring-1 ring-blue-100">
              <Clock className="h-5 w-5" />
            </span>

            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold text-slate-900">
                {commitmentDays}-Day Deployment Commitment
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Your commitment period starts from the registration date.
              </p>

              <div
                role="progressbar"
                aria-label="Deployment commitment progress"
                aria-valuemin={0}
                aria-valuemax={commitmentDays}
                aria-valuenow={daysPassed}
                className="mt-3 h-2 w-full max-w-md overflow-hidden rounded-full bg-slate-200/80"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0052CC] to-sky-500 transition-all duration-500"
                  style={{ width: `${commitmentPercent}%` }}
                />
              </div>
            </div>
          </div>

          <div className="shrink-0 text-left sm:text-right">
            <p className="text-2xl font-bold leading-none tabular-nums text-[#1D4ED8] sm:text-3xl">
              {remainingDays}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">
              days left out of {commitmentDays}
            </p>
          </div>
        </div>
      </section>
      )}

      {/* Card 3: Registration & Progress Card (or Refer & Earn banner once fully paid) */}
      {isPaymentFullyDone ? (
        <StudentReferEarnCard
          programLabel="Corporate Launchpad"
          expanded
          className="flex-1"
        />
      ) : (
        <LaunchpadStatusCard initialInfo={info} compact />
      )}
    </div>
  );
}
