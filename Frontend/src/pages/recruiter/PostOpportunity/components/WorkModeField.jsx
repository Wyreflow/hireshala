const WORK_MODE_OPTIONS = [
  { id: "Remote", label: "Remote" },
  { id: "On-site", label: "On-site" },
  { id: "Hybrid", label: "Hybrid" },
];

export default function WorkModeField({
  inputName = "workMode",
  selectedModes = [],
  onToggle,
}) {
  return (
    <fieldset className="border-none p-0 m-0">
      <legend className="block text-xs font-semibold text-slate-700 mb-1 select-none">
        Work Mode <span className="text-red-500">*</span>
      </legend>
      <div className="flex items-center gap-2.5 h-10">
        {WORK_MODE_OPTIONS.map((mode) => {
          const isSelected = selectedModes.includes(mode.id);
          return (
            <label
              key={mode.id}
              className={`flex-1 flex items-center justify-center gap-2 h-full px-3 rounded-xl border cursor-pointer text-xs font-medium transition-all ${
                isSelected
                  ? "border-[#2563EB] bg-blue-50/30 text-gray-900 shadow-2xs"
                  : "border-[#D1D5DB] bg-white text-gray-700 hover:border-[#9CA3AF] hover:bg-slate-50"
              }`}
            >
              <input
                type="checkbox"
                name={inputName}
                value={mode.id}
                checked={isSelected}
                onChange={() => onToggle(mode.id)}
                className="w-3.5 h-3.5 rounded text-blue-600 border-[#D1D5DB] focus:ring-blue-500 cursor-pointer accent-[#2563EB]"
              />
              <span className="select-none">{mode.label}</span>
            </label>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-400 mt-1">
        Select one or more work modes (up to 3).
      </p>
    </fieldset>
  );
}
