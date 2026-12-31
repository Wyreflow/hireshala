import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  X,
  UserCheck,
  ClipboardCheck,
  BadgeCheck,
  Wallet,
  Clock,
  Copy,
  RefreshCw,
  Hourglass,
} from "lucide-react";
import { getCorporateLaunchpadStatus } from "../../../../../services/candidate/corporateLaunchpadServices";
import { getCandidateReferEarnOverview } from "../../../../../services/student/referEarn.service";
import useProgramPricing from "../../../../../hooks/useProgramPricing";
import { resolveInternshipPriceDisplay } from "../../../../../utils/internshipPricing";
import StudentReferEarnCard from "../../../../../components/StudentReferEarnCard";

// One colour family per status: the edge, the icon tile and the badge.
const STATUS_THEME = {
  PENDING: {
    edge: "from-amber-400 to-amber-300",
    badge: "bg-amber-50 text-amber-700 ring-amber-200",
    tile: "bg-amber-50 text-amber-600 ring-amber-100",
    dot: "bg-amber-500",
    soft: "bg-amber-50 text-amber-700",
    Icon: Clock,
  },
  ONGOING: {
    edge: "from-[#0052CC] to-sky-400",
    badge: "bg-blue-50 text-[#0B2E7A] ring-blue-200",
    tile: "bg-blue-50 text-[#0052CC] ring-blue-100",
    dot: "bg-[#0052CC]",
    soft: "bg-blue-50 text-[#0052CC]",
    Icon: BadgeCheck,
  },
  COMPLETED: {
    edge: "from-emerald-500 to-emerald-300",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    tile: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    dot: "bg-emerald-500",
    soft: "bg-emerald-50 text-emerald-700",
    Icon: Check,
  },
  ONBOARDED: {
    edge: "from-emerald-500 to-teal-400",
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    tile: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    dot: "bg-emerald-500",
    soft: "bg-emerald-50 text-emerald-700",
    Icon: BadgeCheck,
  },
  REJECTED: {
    edge: "from-rose-500 to-rose-300",
    badge: "bg-rose-50 text-rose-700 ring-rose-200",
    tile: "bg-rose-50 text-rose-600 ring-rose-100",
    dot: "bg-rose-500",
    soft: "bg-rose-50 text-rose-700",
    Icon: X,
  },
  REFUND: {
    edge: "from-purple-500 to-purple-300",
    badge: "bg-purple-50 text-purple-700 ring-purple-200",
    tile: "bg-purple-50 text-purple-600 ring-purple-100",
    dot: "bg-purple-500",
    soft: "bg-purple-50 text-purple-700",
    Icon: Check,
  },
  CLOSED: {
    edge: "from-slate-500 to-slate-300",
    badge: "bg-slate-100 text-slate-700 ring-slate-200",
    tile: "bg-slate-100 text-slate-600 ring-slate-200",
    dot: "bg-slate-500",
    soft: "bg-slate-100 text-slate-700",
    Icon: BadgeCheck,
  },
};

// What the headline says for each status. Plain facts only: nothing here promises
// a date or a result the team has not given.
const HEADLINES = {
  PENDING: {
    title: "Enrollment progress tracker",
    text: "We are reviewing it. The decision will show up here as soon as it is made.",
  },
  ONGOING: {
    title: "You are approved",
    text: "Your registration has been approved and your enrollment is now active.",
  },
  COMPLETED: {
    title: "Your program payment is complete",
    text: "Every step of your registration has been completed.",
  },
  ONBOARDED: {
    title: "You have been onboarded",
    text: "Your Corporate Launchpad enrollment is now onboarded.",
  },
  REJECTED: {
    title: "Your registration was not approved",
    text: "The team reviewed it and did not approve it this time. You can reach out through Help & Enquiry.",
  },
  REFUND: {
    title: "Your registration has been refunded",
    text: "The refund for your Corporate Launchpad registration has been processed.",
  },
  CLOSED: {
    title: "Your enrollment is closed",
    text: "Your Corporate Launchpad enrollment has been marked as closed.",
  },
};

const STEP_ICONS = {
  registered: UserCheck,
  review: ClipboardCheck,
  decision: BadgeCheck,
  completed: Wallet,
};

// Shown when a step is hovered or focused. These only say what each step is.
const STEP_HINTS = {
  registered: "Your details and the registration fee were received.",
  review: "The Hireshala team looks at your registration.",
  decision: "The team's decision on your registration shows up here.",
  completed: "The program payment is recorded here once it is done.",
};

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
};

// The colour the green line fades into, by what the next step is.
const LINE_END_COLORS = { rejected: "#f43f5e", current: "#0052CC" };

// The line from one step to the next. It is solid and green once the step is finished,
// and fades into the colour of the step it leads to. From the step in progress onward it
// is dashed, because that part of the way has not been travelled yet.
const connectorStyle = (step, next, vertical) => {
  const direction = vertical ? "to bottom" : "to right";

  if (step.state === "done") {
    const end = LINE_END_COLORS[next?.state] || "#34d399";
    return { background: `linear-gradient(${direction}, #10b981, ${end})` };
  }

  if (step.state === "current") {
    return {
      background: `repeating-linear-gradient(${direction}, #94a3b8 0 6px, transparent 6px 11px)`,
    };
  }

  return { background: "#e2e8f0" };
};

function StepNode({ step }) {
  const Icon = STEP_ICONS[step.key] || Clock;
  const base =
    "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-slate-50 transition-transform duration-200 group-hover:scale-110 group-focus-within:scale-110";

  if (step.state === "done") {
    return (
      <span className={`${base} bg-emerald-500 text-white shadow-md shadow-emerald-500/30`}>
        <Check size={15} strokeWidth={3} />
      </span>
    );
  }

  if (step.state === "rejected") {
    return (
      <span className={`${base} bg-rose-500 text-white shadow-md shadow-rose-500/30`}>
        <X size={15} strokeWidth={3} />
      </span>
    );
  }

  if (step.state === "current") {
    return (
      <span className={`${base} bg-[#0052CC] text-white shadow-md shadow-blue-600/30`}>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0052CC] opacity-20" />
        <Icon size={14} className="relative" />
      </span>
    );
  }

  return (
    <span className={`${base} border border-slate-200 bg-white text-slate-300`}>
      <Icon size={14} />
    </span>
  );
}

function Detail({ label, children, action }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs">
      <span className="text-slate-400">{label}</span>
      <span className="truncate font-semibold text-slate-700">{children}</span>
      {action}
    </span>
  );
}

/**
 * Shown on the candidate's Corporate Launchpad page once they have registered:
 * the profile they chose, where their registration stands and the steps so far.
 * Renders nothing for anyone who has not registered, or if the status cannot be loaded.
 */
const formatRupees = (value) =>
  `\u20B9${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// The amount worth showing under a step: what was paid at registration, and what is
// still due (or settled) on the program-payment step.
const stepAmount = (step, fees) => {
  if (!fees) return null;
  if (step.key === "registered" && step.state === "done" && fees.registrationPaid > 0) {
    return `${formatRupees(fees.registrationPaid)} paid`;
  }
  if (step.key === "completed" && fees.remaining > 0) {
    return `${formatRupees(fees.remaining)} remaining`;
  }
  return null;
};

function FeeStat({ label, value, dot, valueClass }) {
  return (
    <div className="min-w-0 px-4 first:pl-0 last:pr-0">
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
        <span className={`h-2 w-2 rounded-full ${dot}`} />
        {label}
      </p>
      <p className={`mt-1 truncate text-lg font-bold leading-tight tracking-tight ${valueClass}`}>{value}</p>
    </div>
  );
}

function FeeSummary({ fees, currentProgramFee }) {
  const percent = Math.min(100, Math.round((fees.paid / fees.total) * 100));
  const cleared = fees.remaining <= 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      aria-label="Program fee summary"
      className="mb-4 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition-shadow duration-200 hover:shadow-md"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-medium text-slate-500">
          Enrollment payment summary
        </p>
        {Number.isFinite(Number(currentProgramFee)) && Number(currentProgramFee) > 0 && (
          <p className="text-xs font-medium text-slate-600">
            Current published program fee:{" "}
            <strong className="text-slate-900">{formatRupees(currentProgramFee)}</strong>
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <div
          role="progressbar"
          aria-label="Program fee paid"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="relative h-16 w-16 shrink-0"
        >
          <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
            <circle cx="32" cy="32" r={radius} fill="none" strokeWidth="7" className="stroke-slate-100" />
            <circle
              cx="32"
              cy="32"
              r={radius}
              fill="none"
              strokeWidth="7"
              strokeLinecap="round"
              className={cleared ? "stroke-emerald-500" : "stroke-[#0052CC]"}
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - percent / 100)}
              style={{ transition: "stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)" }}
            />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold text-slate-800">
            {percent}%
          </span>
        </div>

        <div className="grid flex-1 grid-cols-3 divide-x divide-slate-200">
          <FeeStat label="Amount Paid" value={formatRupees(fees.paid)} dot="bg-emerald-500" valueClass="text-emerald-600" />
          <FeeStat
            label="Remaining Amount"
            value={formatRupees(fees.remaining)}
            dot={cleared ? "bg-emerald-500" : "bg-amber-500"}
            valueClass={cleared ? "text-emerald-600" : "text-amber-600"}
          />
          <FeeStat label="Total Program Fee" value={formatRupees(fees.total)} dot="bg-slate-400" valueClass="text-slate-800" />
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1 text-[11px] font-semibold ring-1 ring-inset sm:self-center ${cleared ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-blue-50 text-[#0052CC] ring-blue-200"
            }`}
        >
          {cleared ? <BadgeCheck size={13} /> : <Hourglass size={13} />}
          {cleared ? "All dues cleared" : `${percent}% paid`}
        </span>
      </div>
    </div>
  );
}

export default function LaunchpadStatusCard({
  onRegisteredChange,
  initialInfo = null,
  compact = false,
  onRefresh = null,
}) {
  const { corporateLaunchpad } = useProgramPricing();
  const [fetchedInfo, setFetchedInfo] = useState(null);
  const info = fetchedInfo || initialInfo;
  const [joinedReferral, setJoinedReferral] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef(null);
  const spinTimer = useRef(null);
  const mounted = useRef(true);

  // Asks for the status and gives back the data, or null when there is nothing to show.
  const fetchStatus = useCallback(async () => {
    try {
      const result = await getCorporateLaunchpadStatus();
      const data = result?.data?.data;
      return result?.success && data?.registered ? data : null;
    } catch {
      // The card is optional; the rest of the page works without it.
      return null;
    }
  }, []);

  const fetchJoinedReferral = useCallback(async () => {
    try {
      const res = await getCandidateReferEarnOverview();
      const data = res?.data?.data || res?.data;
      const joined = data?.joinedReferrals?.["Corporate Launchpad"] || null;
      return joined?.code ? joined : null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    // When the parent owns status polling (e.g. CorporateLaunchpad -> LaunchpadEnrollmentOverview),
    // skip duplicate getCorporateLaunchpadStatus polling here.
    if (onRefresh) {
      return () => {
        mounted.current = false;
        clearTimeout(copyTimer.current);
        clearTimeout(spinTimer.current);
      };
    }

    const run = () => {
      void fetchStatus().then((data) => {
        if (mounted.current && data) setFetchedInfo(data);
      });
      void fetchJoinedReferral().then((joined) => {
        if (mounted.current) setJoinedReferral(joined);
      });
    };

    run();

    // Pick up decisions or payment completions while the tab stays open.
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    window.addEventListener("focus", run);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, 30000);

    return () => {
      mounted.current = false;
      window.removeEventListener("focus", run);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
      clearTimeout(copyTimer.current);
      clearTimeout(spinTimer.current);
    };
  }, [fetchStatus, fetchJoinedReferral, onRefresh]);

  // Let the page know, so it can hide the register buttons once the candidate has registered.
  const isRegistered = Boolean(info);
  useEffect(() => {
    onRegisteredChange?.(isRegistered);
  }, [isRegistered, onRegisteredChange]);

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    if (onRefresh) {
      await onRefresh();
    } else {
      const [data, joined] = await Promise.all([fetchStatus(), fetchJoinedReferral()]);
      if (mounted.current && data) setFetchedInfo(data);
      if (mounted.current) setJoinedReferral(joined);
    }
    // Keep the spinner visible for a moment so the click clearly did something.
    spinTimer.current = setTimeout(() => {
      if (mounted.current) setRefreshing(false);
    }, 500);
  };

  const copyId = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      // Copying is a convenience; if the browser refuses, nothing else is affected.
    }
  };

  if (!info) return null;

  const code = info.status?.code || "PENDING";
  const theme = STATUS_THEME[code] || STATUS_THEME.PENDING;
  const StatusIcon = theme.Icon;
  const headline = HEADLINES[code] || HEADLINES.PENDING;
  const steps = info.history || [];
  const doneCount = steps.filter((step) => step.state === "done").length;

  // Facts shown under the headline. A fact with no value is simply left out.
  const registeredOn = formatDate(steps.find((step) => step.key === "registered")?.date);
  const details = [
    info.selectedProfile && { label: "Profile", value: info.selectedProfile },
    info.selectedCandidateType && { label: "Candidate type", value: info.selectedCandidateType },
    info.enrollmentId && { label: "Enrollment ID", value: info.enrollmentId, copy: true },
    registeredOn && { label: "Registered on", value: registeredOn },
    joinedReferral?.code && {
      label: "Referred By Code",
      value: joinedReferral.referrerName
        ? `${joinedReferral.code} (${joinedReferral.referrerName})`
        : joinedReferral.code,
    },
  ].filter(Boolean);

  return (
    <>
      <section
        aria-label="Your Corporate Launchpad registration"
        className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_6px_18px_-12px_rgba(15,23,42,0.2)] transition-shadow duration-300 hover:shadow-[0_14px_30px_-16px_rgba(15,23,42,0.3)]"
      >
        <style>{`
        @keyframes launchpadLineX { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes launchpadLineY { from { transform: scaleY(0); } to { transform: scaleY(1); } }
        @media (prefers-reduced-motion: reduce) { .launchpad-line { animation: none !important; } }
      `}</style>

        <span className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${theme.edge}`} />

        <div className="flex flex-col gap-3 px-5 py-4 pl-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className={`mt-0.5 hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset sm:flex ${theme.tile}`}
            >
              <StatusIcon size={19} strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold leading-snug tracking-tight text-slate-900">
                <span className="sr-only">Your registration: </span>
                {headline.title}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{headline.text}</p>

              {!compact && details.length > 0 && (
                <dl className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {details.map((item) => (
                    <Detail
                      key={item.label}
                      label={item.label}
                      action={
                        item.copy && (
                          <button
                            type="button"
                            onClick={() => copyId(item.value)}
                            aria-label={copied ? "Enrollment ID copied" : "Copy enrollment ID"}
                            title={copied ? "Copied" : "Copy"}
                            className={`inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md transition ${copied
                                ? "bg-emerald-50 text-emerald-600"
                                : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              }`}
                          >
                            {copied ? <Check size={12} strokeWidth={3} /> : <Copy size={12} />}
                          </button>
                        )
                      }
                    >
                      {item.value}
                    </Detail>
                  ))}
                </dl>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-row items-center gap-2.5 sm:flex-col sm:items-end sm:gap-1.5">
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              {code === "REJECTED" && info.rejectionReason && (
                <span
                  title={info.rejectionReason}
                  className="max-w-xs truncate rounded-full bg-rose-50/80 px-3 py-1 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200/80"
                >
                  Reason: {info.rejectionReason}
                </span>
              )}
              <span
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-semibold ring-1 ring-inset ${theme.badge}`}
              >
                <span className={`h-2 w-2 rounded-full ${theme.dot}`} />
                {info.status?.label}
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              {doneCount} of {steps.length} steps done
              <button
                type="button"
                onClick={refresh}
                disabled={refreshing}
                aria-label="Refresh status"
                title="Refresh status"
                className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:cursor-default"
              >
                <RefreshCw size={12} className={refreshing ? "animate-spin" : ""} />
              </button>
            </span>
          </div>
        </div>

        <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 pl-6">
          {!compact && info.fees && (
            <FeeSummary
              fees={info.fees}
              currentProgramFee={
                info.currentProgramFee ??
                resolveInternshipPriceDisplay(corporateLaunchpad).effectivePrice
              }
            />
          )}
          <ol className="grid grid-cols-1 lg:grid-flow-col lg:auto-cols-fr">
            {steps.map((step, index) => {
              const next = steps[index + 1];
              const hintId = `launchpad-step-hint-${step.key}`;

              return (
                <li
                  key={step.key}
                  className="group relative flex gap-3.5 pb-5 last:pb-0 lg:flex-col lg:gap-2.5 lg:pb-0 lg:pr-4"
                >
                  <button
                    type="button"
                    aria-label={step.label}
                    aria-describedby={hintId}
                    className="relative z-10 flex w-fit shrink-0 cursor-default rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC]/50"
                  >
                    <StepNode step={step} />
                  </button>

                  {next && (
                    <>
                      <span
                        aria-hidden="true"
                        className="launchpad-line absolute left-4 top-9 bottom-0 w-[3px] -translate-x-1/2 rounded-full lg:hidden"
                        style={{
                          ...connectorStyle(step, next, true),
                          transformOrigin: "top",
                          animation: `launchpadLineY 500ms ease-out ${index * 160}ms both`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="launchpad-line absolute left-11 right-2 top-4 hidden h-[3px] -translate-y-1/2 rounded-full lg:block"
                        style={{
                          ...connectorStyle(step, next, false),
                          transformOrigin: "left",
                          animation: `launchpadLineX 600ms ease-out ${index * 160}ms both`,
                        }}
                      />
                    </>
                  )}

                  <div className="min-w-0 pt-0.5 lg:pt-0">
                    <p
                      className={`text-xs font-semibold leading-snug ${step.state === "upcoming" ? "text-slate-400" : "text-slate-800"
                        }`}
                    >
                      {step.label}
                    </p>
                    {stepAmount(step, info.fees) && (
                      <p className="mt-0.5 text-[11px] font-semibold text-slate-700">
                        {stepAmount(step, info.fees)}
                      </p>
                    )}
                    {formatDate(step.date) ? (
                      <p className="mt-0.5 text-[11px] font-medium text-slate-500">{formatDate(step.date)}</p>
                    ) : (
                      step.state === "current" && (
                        <p className={`mt-1 inline-block rounded-full px-2 py-px text-[10.5px] font-semibold ${theme.soft}`}>
                          In progress
                        </p>
                      )
                    )}
                  </div>

                  <span
                    id={hintId}
                    role="tooltip"
                    className="pointer-events-none absolute left-12 top-0 z-20 w-52 translate-y-1 rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-medium leading-snug text-white opacity-0 shadow-xl transition duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 lg:bottom-full lg:left-0 lg:top-auto lg:mb-2"
                  >
                    {STEP_HINTS[step.key]}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {["COMPLETED", "ONBOARDED"].includes(code) && (
        <div className="mt-5">
          <StudentReferEarnCard programLabel="Corporate Launchpad" />
        </div>
      )}
    </>
  );
}
