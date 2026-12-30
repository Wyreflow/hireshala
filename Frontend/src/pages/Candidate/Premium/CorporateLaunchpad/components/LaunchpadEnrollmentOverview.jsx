import { useState } from "react";
import { Check, Clock, Copy, FileText, ShieldCheck, Wallet } from "lucide-react";
import { useSafeTimeout } from "../../../../../hooks/useSafeTimeout";
import LaunchpadStatusCard from "./LaunchpadStatusCard";

const formatRupees = (value) =>
  `\u20B9${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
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
    case "REJECTED":
      return {
        label: "Not Approved",
        pill: "bg-rose-50 text-rose-700 border-rose-200",
        dot: "bg-rose-500",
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

  const isApproved = ["ONGOING", "COMPLETED", "ONBOARDED"].includes(code);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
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
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_-6px_rgba(15,23,42,0.08)] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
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

        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4">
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

          <div>
            <dt className="text-xs font-medium text-slate-400">Registration</dt>
            <dd className="mt-1.5 text-sm font-bold text-emerald-600 sm:text-[15px]">
              Completed
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium text-slate-400">Registration fee paid</dt>
            <dd className="mt-1.5 text-sm font-bold tabular-nums text-slate-900 sm:text-[15px]">
              {formatRupees(registrationPaid)}
            </dd>
          </div>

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
        </dl>
      </section>

      {/* Card 2: Program fee summary */}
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

      {/* Card 3: Registration & Progress Card */}
      <LaunchpadStatusCard initialInfo={info} compact />
    </div>
  );
}
