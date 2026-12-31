import { AlertCircle, CheckCircle2, Info, Loader2, X } from "lucide-react";
import toast, { Toaster, resolveValue } from "react-hot-toast";

const VARIANT_STYLES = {
  success: {
    tile: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80",
    accent: "border-l-[3px] border-l-emerald-500",
    bar: "bg-emerald-500/75",
    Icon: CheckCircle2,
  },
  error: {
    tile: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/80",
    accent: "border-l-[3px] border-l-rose-500",
    bar: "bg-rose-500/75",
    Icon: AlertCircle,
  },
  loading: {
    tile: "bg-blue-50 text-[#083D9B] ring-1 ring-blue-200/80",
    accent: "border-l-[3px] border-l-[#083D9B]",
    bar: "bg-[#083D9B]/75",
    Icon: Loader2,
    spin: true,
  },
  blank: {
    tile: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
    accent: "border-l-[3px] border-l-slate-400",
    bar: "bg-slate-400/75",
    Icon: Info,
  },
};

function ToastCard({ t }) {
  if (t.type === "custom") {
    return resolveValue(t.message, t);
  }

  const style = VARIANT_STYLES[t.type] || VARIANT_STYLES.blank;
  const Icon = style.Icon;
  const duration = Number(t.duration);
  const showProgress =
    t.type !== "loading" && Number.isFinite(duration) && duration > 0;

  return (
    <div
      {...t.ariaProps}
      className={`group relative w-full max-w-[380px] overflow-hidden rounded-xl border border-slate-200/90 bg-white ${style.accent} px-3.5 py-2.5 shadow-[0_10px_25px_-6px_rgba(15,23,42,0.14)] flex items-start gap-2.5 font-['Inter',sans-serif] transition-all duration-200 ${
        t.visible
          ? "opacity-100 translate-x-0 scale-100"
          : "opacity-0 translate-x-3 scale-[0.98]"
      }`}
    >
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${style.tile}`}
      >
        <Icon className={`h-4 w-4 ${style.spin ? "animate-spin" : ""}`} />
      </span>

      <div className="min-w-0 flex-1 py-0.5 text-[13px] font-medium leading-snug text-slate-900 break-words">
        {resolveValue(t.message, t)}
      </div>

      <button
        type="button"
        onClick={() => toast.dismiss(t.id)}
        aria-label="Close notification"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052CC] cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      {showProgress && (
        <div
          key={`${t.id}-${t.type}-${duration}`}
          aria-hidden="true"
          className={`hireshala-toast-progress absolute bottom-0 left-0 right-0 h-[2px] origin-left ${style.bar}`}
          style={{
            "--toast-duration": `${duration}ms`,
          }}
        />
      )}
    </div>
  );
}

/** Global top-right toast container with semantic icons, close button, and progress bar. */
export default function AppToaster() {
  return (
    <Toaster
      position="top-right"
      gutter={10}
      containerStyle={{ zIndex: 999999 }}
      toastOptions={{
        duration: 3000,
        error: { duration: 4500 },
      }}
    >
      {(t) => <ToastCard t={t} />}
    </Toaster>
  );
}
