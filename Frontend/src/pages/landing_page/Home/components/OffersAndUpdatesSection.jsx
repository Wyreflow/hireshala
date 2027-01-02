import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  Tag,
  Wrench,
  Sparkles,
  Copy,
  Check,
  Clock,
  ArrowRight,
  CheckCircle2,
  Calendar,
  Megaphone,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";

const CATEGORY_TABS = [
  { id: "ALL", label: "All Updates" },
  { id: "OFFER", label: "New Offers" },
  { id: "COUPON", label: "Coupon Codes" },
  { id: "MAINTENANCE", label: "Maintenance" },
];

const ANNOUNCEMENT_ITEMS = [
  {
    id: "offer-career-launch",
    type: "OFFER",
    categoryLabel: "New Offer",
    badge: "30% OFF",
    title: "Career Support & Premium Programs Offer",
    description:
      "Unlock 1-on-1 industry mentorship, ATS resume reviews, and priority placement support at a special seasonal price.",
    highlights: ["1-on-1 Mentorship", "ATS Resume Review", "Priority Support"],
    meta: "Valid till 31 Jan 2027",
    ctaLabel: "Explore Programs",
    ctaTo: "/premium-opportunities",
    featured: true,
  },
  {
    id: "coupon-welcome20",
    type: "COUPON",
    categoryLabel: "Coupon Code",
    badge: "20% OFF",
    title: "First-Time Student Enrollment",
    description:
      "Apply at checkout on Career Support plans or Corporate Launchpad enrollments.",
    couponCode: "HIRESHALA20",
    meta: "Min. order ₹499 • Active now",
    ctaLabel: "Redeem Now",
    ctaTo: "/candidate-login",
  },
  {
    id: "coupon-prem150",
    type: "COUPON",
    categoryLabel: "Coupon Code",
    badge: "FLAT ₹150 OFF",
    title: "Premium Opportunities Boost Pass",
    description:
      "Instant discount on HireShala Managed Hiring & Premium Opportunities access.",
    couponCode: "BOOST150",
    meta: "All Premium Plans • No min. order",
    ctaLabel: "Use on Premium",
    ctaTo: "/premium-opportunities",
  },
  {
    id: "maint-testing-mode",
    type: "MAINTENANCE",
    categoryLabel: "Testing Notice",
    badge: "Testing Mode",
    title: "Hireshala is Currently Under Testing",
    description:
      "This website is currently available for testing purposes only. Some features may not function as expected. Thank you for your understanding.",
    meta: "Notice • Active Now",
    statusNote: "Testing Environment",
  },
  {
    id: "maint-window-01",
    type: "MAINTENANCE",
    categoryLabel: "Maintenance",
    badge: "Scheduled",
    title: "Scheduled Server & Payment Gateway Upgrade",
    description:
      "Routine 15-minute infrastructure upgrade to improve checkout reliability. All job & internship applications remain accessible.",
    meta: "Sun, 02:00 AM – 02:15 AM IST",
    statusNote: "Job browsing stays 100% online",
  },
];

const DEFAULT_STRIP_HEADING = "Hireshala is Currently Under Testing";
const DEFAULT_STRIP_MESSAGE =
  "This website is currently available for testing purposes only. Some features may not function as expected. Thank you for your understanding.";
const LEGACY_STRIP_PLACEHOLDER =
  "Top testing/announcement notice strip displayed below the public navbar.";

export function TopAnnouncementBar({
  showNoticeBoard = true,
  heading,
  message,
}) {
  const handleScrollToSection = () => {
    const el = document.getElementById("offers-updates-section");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const displayHeading =
    typeof heading === "string" && heading.trim()
      ? heading.trim()
      : DEFAULT_STRIP_HEADING;
  const rawMessage = typeof message === "string" ? message.trim() : "";
  const displayMessage =
    rawMessage && rawMessage !== LEGACY_STRIP_PLACEHOLDER
      ? rawMessage
      : DEFAULT_STRIP_MESSAGE;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Testing notice banner"
      className="w-full bg-[#0047C0] pt-2 pb-1 px-4 sm:px-6 font-inter text-white flex justify-center"
    >
      <div className="w-fit max-w-full mx-auto flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 rounded-2xl sm:rounded-full bg-white/[0.10] border border-white/15 backdrop-blur-sm px-3.5 sm:px-5 py-2 shadow-[0_4px_16px_-6px_rgba(0,0,0,0.18)]">
        <div className="flex flex-wrap items-center justify-center gap-2 text-center min-w-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDE047] text-[#0F172A] text-[10px] font-extrabold uppercase tracking-wider shrink-0">
            <AlertTriangle className="w-3 h-3 shrink-0 stroke-[2.4]" />
            <span>Notice</span>
          </span>

          <p className="text-xs sm:text-[13px] leading-snug text-blue-50 min-w-0">
            <strong className="font-bold text-[#FEF08A]">
              {displayHeading}
            </strong>
            <span className="mx-1.5 text-blue-200/70 hidden sm:inline">—</span>
            <span className="block sm:inline text-white/95">
              {displayMessage}
            </span>
          </p>
        </div>

        {showNoticeBoard && (
          <button
            type="button"
            onClick={handleScrollToSection}
            className="inline-flex items-center gap-1 rounded-full bg-white text-[#0049C5] hover:bg-blue-50 px-3 py-1 text-[11px] sm:text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors shadow-xs shrink-0"
          >
            <span>Offers &amp; Coupons</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function FeaturedOfferCard({ item }) {
  return (
    <article
      className="relative overflow-hidden rounded-2xl p-6 sm:p-7 text-white shadow-[0_14px_34px_-10px_rgba(0,73,197,0.38)] flex flex-col justify-between min-w-0 h-full"
      style={{
        background: "linear-gradient(145deg, #0056E0 0%, #003B9E 58%, #012878 100%)",
      }}
    >
      {/* Subtle decorative rings */}
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/[0.07]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-10 -bottom-14 h-36 w-36 rounded-full bg-[#38BDF8]/[0.10]"
        aria-hidden="true"
      />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2 mb-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-blue-50">
            <Sparkles className="w-3.5 h-3.5 text-[#FDE047]" />
            <span>Featured Admin Offer</span>
          </span>

          <span className="inline-flex items-center rounded-full bg-[#FDE047] px-3 py-1 text-xs font-extrabold text-[#0F172A] shadow-xs shrink-0">
            {item.badge}
          </span>
        </div>

        <h3 className="text-xl sm:text-[22px] font-bold leading-snug text-white mb-2.5">
          {item.title}
        </h3>
        <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed mb-5">
          {item.description}
        </p>

        {Array.isArray(item.highlights) && item.highlights.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {item.highlights.map((highlight) => (
              <span
                key={highlight}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 text-[11px] font-medium text-white"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>{highlight}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-100">
          <Calendar className="w-3.5 h-3.5 text-blue-200 shrink-0" />
          <span>{item.meta}</span>
        </span>

        {item.ctaTo && (
          <Link
            to={item.ctaTo}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-blue-50 text-[#0049C5] px-4 py-2 text-xs sm:text-sm font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <span>{item.ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        )}
      </div>
    </article>
  );
}

function CouponVoucherCard({ item, isCopied, onCopy }) {
  return (
    <article className="group relative rounded-2xl border border-[#DCE8FF] bg-white p-5 sm:p-6 shadow-[0_4px_20px_-6px_rgba(0,73,197,0.10)] hover:border-[#60A5FA] hover:shadow-[0_12px_28px_-8px_rgba(0,73,197,0.18)] transition-all duration-200 flex flex-col justify-between min-w-0 h-full overflow-hidden">
      {/* Top gradient bar */}
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{
          background: "linear-gradient(90deg, #005FF9 0%, #38BDF8 100%)",
        }}
        aria-hidden="true"
      />

      <div>
        <div className="flex items-start justify-between gap-2 mb-4 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EEF5FF] border border-[#BFDBFE] text-[#0049C5] flex items-center justify-center shrink-0">
              <Tag className="w-4 h-4 stroke-[2.2]" />
            </div>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                Promo Voucher
              </span>
              <span className="block text-sm font-extrabold text-[#0049C5]">
                {item.badge}
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Active
          </span>
        </div>

        <h3 className="text-[16px] sm:text-[17px] font-bold text-[#0F172A] leading-snug mb-1.5">
          {item.title}
        </h3>
        <p className="text-xs sm:text-[13px] text-[#64748B] leading-relaxed">
          {item.description}
        </p>

        {/* Perforated ticket-style coupon box */}
        {item.couponCode && (
          <div className="relative mt-4 flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#60A5FA] bg-[#F4F8FF] px-3.5 py-2.5">
            <span
              className="pointer-events-none absolute -left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-r border-[#60A5FA]/60"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full bg-white border-l border-[#60A5FA]/60"
              aria-hidden="true"
            />

            <div className="min-w-0 pl-1">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-[#64748B]">
                Code
              </span>
              <code className="block text-sm font-extrabold tracking-widest text-[#003893] select-all truncate">
                {item.couponCode}
              </code>
            </div>

            <button
              type="button"
              onClick={() => onCopy(item.id, item.couponCode)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                isCopied
                  ? "bg-emerald-600 text-white shadow-xs"
                  : "bg-[#0049C5] text-white hover:bg-[#003893] shadow-xs"
              }`}
            >
              {isCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>

      <div className="mt-5 pt-3.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[#64748B] font-medium min-w-0 truncate">
          <Clock className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" />
          <span className="truncate">{item.meta}</span>
        </span>

        {item.ctaTo && (
          <Link
            to={item.ctaTo}
            className="inline-flex items-center gap-1 font-semibold text-[#0049C5] hover:text-[#003893] hover:underline shrink-0"
          >
            <span>{item.ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </article>
  );
}

function MaintenanceNoticeCard({ item, compact = false }) {
  return (
    <article
      className={`rounded-2xl border border-amber-200/90 bg-gradient-to-r from-[#FFFBEB] via-[#FEFCE8] to-white p-4 sm:p-5 shadow-[0_2px_12px_-4px_rgba(217,119,6,0.12)] ${
        compact ? "h-full flex flex-col justify-between" : ""
      }`}
    >
      <div
        className={`flex ${
          compact ? "flex-col gap-4" : "flex-col lg:flex-row lg:items-center justify-between gap-4"
        }`}
      >
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
            <Wrench className="w-4.5 h-4.5 stroke-[2]" />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                <span>
                  {item.badge === "Scheduled" ? "Scheduled Maintenance" : item.badge}
                </span>
              </span>
              <span className="text-[11px] font-semibold text-[#64748B]">
                Posted by HireShala Admin
              </span>
            </div>

            <h3 className="text-[15px] sm:text-[16px] font-bold text-[#0F172A] leading-snug">
              {item.title}
            </h3>
            <p className="mt-1 text-xs sm:text-[13px] text-[#475569] leading-relaxed">
              {item.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0 pl-13 lg:pl-0">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-amber-200 px-3 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs">
            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>{item.meta}</span>
          </div>

          {item.statusNote && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{item.statusNote}</span>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export default function OffersAndUpdatesSection() {
  const [activeTab, setActiveTab] = useState("ALL");
  const [copiedId, setCopiedId] = useState(null);
  const copyTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const counts = {
    ALL: ANNOUNCEMENT_ITEMS.length,
    OFFER: ANNOUNCEMENT_ITEMS.filter((i) => i.type === "OFFER").length,
    COUPON: ANNOUNCEMENT_ITEMS.filter((i) => i.type === "COUPON").length,
    MAINTENANCE: ANNOUNCEMENT_ITEMS.filter((i) => i.type === "MAINTENANCE").length,
  };

  const offerItems = ANNOUNCEMENT_ITEMS.filter((i) => i.type === "OFFER");
  const couponItems = ANNOUNCEMENT_ITEMS.filter((i) => i.type === "COUPON");
  const maintenanceItems = ANNOUNCEMENT_ITEMS.filter((i) => i.type === "MAINTENANCE");

  const handleCopyCoupon = async (id, code) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopiedId(id);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <section
      id="offers-updates-section"
      aria-label="Offers, coupon codes and maintenance updates"
      className="w-full bg-gradient-to-b from-[#F4F8FF] via-white to-white py-10 md:py-14 font-inter border-b border-slate-100"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
        {/* Section Header */}
        <div className="mb-7 sm:mb-9">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF4FF] border border-[#BFDBFE] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0049C5] mb-3">
            <Megaphone className="w-3.5 h-3.5" />
            <span>Admin Notice Board</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <div className="inline-block w-fit">
                <h2 className="font-inter text-[20px] sm:text-[34px] font-bold text-[#0049C5] tracking-tight leading-none">
                  Offers, Coupons &amp; Platform Updates
                </h2>
                <div className="w-full h-[2.5px] sm:h-[3.5px] bg-[#005FF9] rounded-full mt-2" />
              </div>
              <p className="font-inter mt-3 text-[13px] sm:text-[17px] text-[#6B7280] font-normal max-w-2xl leading-relaxed">
                Active student discounts, redeemable promo vouchers, and scheduled maintenance notices posted by HireShala Admin.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Filter announcements"
              className="flex flex-wrap items-center gap-1.5 rounded-xl bg-white p-1.5 border border-[#DCE8FF] shadow-[0_2px_10px_-4px_rgba(0,73,197,0.10)] w-fit shrink-0"
            >
              {CATEGORY_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    style={
                      isActive
                        ? {
                            background:
                              "linear-gradient(270.23deg, #005FF9 0.01%, #003893 99.82%)",
                          }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-inter text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "text-white shadow-sm"
                        : "text-[#475569] hover:text-[#0049C5] hover:bg-[#F0F6FF]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-[#EEF5FF] text-[#0049C5]"
                      }`}
                    >
                      {counts[tab.id]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* All Updates: Bento Spotlight + Voucher Grid + Maintenance Strip */}
        {activeTab === "ALL" && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {offerItems.map((item) => (
                <div key={item.id} className="lg:col-span-5">
                  <FeaturedOfferCard item={item} />
                </div>
              ))}

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
                {couponItems.map((item) => (
                  <CouponVoucherCard
                    key={item.id}
                    item={item}
                    isCopied={copiedId === item.id}
                    onCopy={handleCopyCoupon}
                  />
                ))}
              </div>
            </div>

            {maintenanceItems.map((item) => (
              <MaintenanceNoticeCard key={item.id} item={item} />
            ))}
          </div>
        )}

        {/* Filtered Views */}
        {activeTab === "OFFER" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {offerItems.map((item) => (
              <FeaturedOfferCard key={item.id} item={item} />
            ))}
          </div>
        )}

        {activeTab === "COUPON" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {couponItems.map((item) => (
              <CouponVoucherCard
                key={item.id}
                item={item}
                isCopied={copiedId === item.id}
                onCopy={handleCopyCoupon}
              />
            ))}
          </div>
        )}

        {activeTab === "MAINTENANCE" && (
          <div className="space-y-4">
            {maintenanceItems.map((item) => (
              <MaintenanceNoticeCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
