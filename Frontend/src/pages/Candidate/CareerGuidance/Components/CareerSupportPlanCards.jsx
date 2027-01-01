const CareerSupportPlanCards = ({ plans, selectedPlan, onSelectPlan }) => {
  const activePlans = Array.isArray(plans) ? plans : [];

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      {activePlans.map((plan) => {
        const isSelected = selectedPlan?.id === plan.id;

        return (
          <button
            type="button"
            key={plan.id}
            onClick={() => onSelectPlan(plan)}
            className={`group relative flex w-full cursor-pointer flex-col justify-between rounded-xl bg-white text-left shadow-xs transition-all duration-200 ${
              isSelected
                ? "border-2 border-[#0055FF] p-[13px] sm:p-[14px]"
                : "border border-[#E2E8F0] p-3.5 sm:p-4 hover:border-[#CBD5E1] hover:shadow-xs"
            }`}
          >
            {/* Header: Icon + Name + Radio Indicator */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {/* 3x3 Grid Icon */}
                <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-[#EBF2FE] text-[#0055FF]">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 20 20"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <rect x="2" y="2" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="8" y="2" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="14" y="2" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="2" y="8" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="8" y="8" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="14" y="8" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="2" y="14" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="8" y="14" width="4" height="4" rx="1" fill="#0055FF" />
                    <rect x="14" y="14" width="4" height="4" rx="1" fill="#0055FF" />
                  </svg>
                </div>
                <span className="text-xs sm:text-[13px] font-semibold text-[#172033]">
                  {plan.name}
                </span>
              </div>

              {/* Radio Indicator */}
              <div
                className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full transition-all ${
                  isSelected
                    ? "border-2 border-[#0055FF] bg-white"
                    : "border border-[#D0D5DD] bg-white group-hover:border-[#94A3B8]"
                }`}
              >
                {isSelected && (
                  <div className="h-2 w-2 rounded-full bg-[#0055FF]" />
                )}
              </div>
            </div>

            {/* Price Line */}
            <div className="mt-2.5 flex flex-wrap items-baseline gap-1 min-w-0">
              <span className="text-lg sm:text-xl font-bold tracking-tight text-[#172033]">
                {plan.price}
              </span>
              <span className="text-[11px] sm:text-xs font-normal text-[#667085]">
                {plan.billingText}
              </span>
            </div>
            {Number.isInteger(plan.totalSessions) && plan.totalSessions > 0 && (
              <p className="mt-1 text-[11px] sm:text-xs font-medium text-[#0055FF]">
                {plan.totalSessions} {plan.totalSessions === 1 ? "session" : "sessions"} included
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default CareerSupportPlanCards;
