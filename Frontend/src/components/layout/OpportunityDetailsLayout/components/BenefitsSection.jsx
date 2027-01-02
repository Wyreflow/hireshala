const BENEFIT_LABELS = {
  healthInsurance: "Health Insurance",
  paidLeaves: "Paid Sick & Casual Leaves",
  flexibleHours: "Flexible Working Hours",
  remoteWork: "Work from Home / Remote Option",
  learningBudget: "Learning & Development Budget",
  wellnessPrograms: "Wellness & Mental Health Programs",
  gymMembership: "Gym / Fitness Membership",
  performanceBonus: "Performance Bonus",
  stockOptions: "Stock Options / ESOPs",
  freeMeals: "Free Meals & Snacks",
  commuteAssistance: "Commute / Cab Assistance",
  relocationBonus: "Relocation Assistance",
  parentalLeave: "Parental Leave",
  deviceAllowance: "Device / Laptop Allowance",
  internetReimbursement: "Internet Reimbursement",
  teamOutings: "Team Outings & Retreats",
};

const formatBenefitLabel = (val) => {
  if (!val || typeof val !== "string") return String(val || "");
  if (BENEFIT_LABELS[val]) return BENEFIT_LABELS[val];
  return val
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();
};

export default function BenefitsSection({ isJob, benefits }) {
  let items = [];
  if (Array.isArray(benefits) && benefits.length > 0) {
    items = benefits;
  } else if (typeof benefits === "string" && benefits.trim()) {
    try {
      const parsed = JSON.parse(benefits);
      if (Array.isArray(parsed)) items = parsed;
      else items = [benefits];
    } catch {
      items = benefits.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }

  if (items.length === 0 && !isJob) {
    items = [
      "Real-world Project Exposure",
      "Mentorship from Industry Experts",
      "Certificate of Internship",
      "Performance-based Stipend",
    ];
  }

  if (items.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 mt-8 min-w-0">
      <h2 className="text-lg font-bold text-[#0D1B3E] tracking-tight">
        {isJob ? "Employee Benefits" : "Perks & Benefits"}
      </h2>

      <div className="flex flex-wrap gap-2.5 min-w-0">
        {items.map((item, index) => {
          const rawText =
            typeof item === "string"
              ? item
              : item?.title || item?.label || item?.name || String(item);
          const text = formatBenefitLabel(rawText);
          return (
            <span
              key={`${text}-${index}`}
              className="px-4 py-1.5 bg-[#E8F1FF] text-[#0D6EFD] border border-[#BBD9FF] text-xs font-semibold rounded-full select-none max-w-full wrap-anywhere"
            >
              {text}
            </span>
          );
        })}
      </div>
    </div>
  );
}
