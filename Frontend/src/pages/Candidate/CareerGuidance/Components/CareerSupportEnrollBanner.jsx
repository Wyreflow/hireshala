import { useState } from "react";
import { ArrowRight, X } from "lucide-react";
import ConsultationForm from "./ConsultationForm";

const CareerSupportEnrollBanner = ({
  plans,
  selectedPlan,
  onSelectPlan,
  onEnrollSuccess,
  onPriceChanged,
}) => {
  const [showModal, setShowModal] = useState(false);

  const bannerText =
    selectedPlan?.bannerText || "Get personalized career support starting at ₹349/month.";

  return (
    <>
      <div className="mt-4 flex flex-col gap-4">
        {/* ================= BANNER CARD ================= */}
        <div className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#DCE6FF] bg-[#F0F5FF] p-6 shadow-sm sm:flex-row sm:items-center sm:p-7">
          {/* Left: Rocket + Text */}
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E5EEFF] shadow-xs">
              <span
                className="select-none text-2xl"
                role="img"
                aria-label="rocket"
              >
                🚀
              </span>
            </div>

            <div>
              <h2 className="text-xl font-bold text-[#172033] sm:text-2xl">
                Ready to get started?
              </h2>
              <p className="mt-0.5 text-xs text-[#667085] sm:text-sm">
                {bannerText}
              </p>
            </div>
          </div>

          {/* Right: Button */}
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#012C95] px-6 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#001F6B] hover:shadow-md active:scale-95"
          >
            <span>Enroll Now</span>
            <ArrowRight size={18} />
          </button>
        </div>

        {/* ================= DISCLAIMER NOTE ================= */}
        <p className="mx-auto max-w-4xl text-center text-xs leading-relaxed text-[#8A96A6]">
          Career opportunities and interview support depend on candidate profile
          and available openings. Enrollment does not guarantee a job or
          internship.
        </p>
      </div>

      {/* ================= ENROLLMENT MODAL ================= */}
      {showModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto px-4 py-6"
        >
          <button
            type="button"
            aria-label="Dismiss modal"
            onClick={() => setShowModal(false)}
            className="fixed inset-0 bg-black/60 cursor-default border-0"
          />
          <div className="relative z-10 w-full max-w-[760px] max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-[20px] bg-white shadow-2xl transition-all min-w-0 break-words [overflow-wrap:anywhere]">
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F5FF] text-[#526078] transition hover:bg-[#E2E9FF] hover:text-[#172033] cursor-pointer"
              aria-label="Close modal"
            >
              <X size={20} />
            </button>

            {/* Consultation Form inside modal */}
            <ConsultationForm
              plans={plans}
              selectedPlan={selectedPlan}
              onSelectPlan={onSelectPlan}
              onSuccess={onEnrollSuccess}
              onPriceChanged={onPriceChanged}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default CareerSupportEnrollBanner;
