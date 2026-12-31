import { useState } from "react";

const WORK_MODE_OPTIONS = [
  { id: "Remote", label: "Remote" },
  { id: "On-site", label: "On-site" },
  { id: "Hybrid", label: "Hybrid" },
];

const getOptionBorderClass = (isSelected, hasEmptyError) => {
  if (isSelected) {
    return "border-[#2563EB] bg-blue-50/30 text-gray-900 shadow-2xs";
  }
  if (hasEmptyError) {
    return "border-red-500 bg-white text-gray-700 hover:border-red-600 hover:bg-red-50/30";
  }
  return "border-[#D1D5DB] bg-white text-gray-700 hover:border-[#9CA3AF] hover:bg-slate-50";
};

export default function WorkModeField({
  inputName = "workMode",
  selectedModes = [],
  onToggle,
  error = "",
}) {
  const [minSelectionNotice, setMinSelectionNotice] = useState(false);

  const handleCheckboxChange = (modeId, isSelected) => {
    if (isSelected && selectedModes.length <= 1) {
      setMinSelectionNotice(true);
    } else if (minSelectionNotice) {
      setMinSelectionNotice(false);
    }
    onToggle(modeId);
  };

  const hasEmptyError = Boolean(error) && selectedModes.length === 0;
  const showNotice = minSelectionNotice && selectedModes.length === 1;

  const renderHelperMessage = () => {
    if (hasEmptyError) {
      return (
        <p role="alert" className="text-[11px] text-red-600 mt-1">
          {error}
        </p>
      );
    }
    if (showNotice) {
      return (
        <p role="status" className="text-[11px] text-amber-600 font-medium mt-1">
          At least one work mode must be selected.
        </p>
      );
    }
    return (
      <p className="text-[11px] text-slate-400 mt-1">
        Select at least one work mode (up to 3).
      </p>
    );
  };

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
              className={`flex-1 flex items-center justify-center gap-2 h-full px-3 rounded-xl border cursor-pointer text-xs font-medium transition-all ${getOptionBorderClass(
                isSelected,
                hasEmptyError,
              )}`}
            >
              <input
                type="checkbox"
                name={inputName}
                value={mode.id}
                checked={isSelected}
                aria-invalid={hasEmptyError ? "true" : "false"}
                onChange={() => handleCheckboxChange(mode.id, isSelected)}
                className="w-3.5 h-3.5 rounded text-blue-600 border-[#D1D5DB] focus:ring-blue-500 cursor-pointer accent-[#2563EB]"
              />
              <span className="select-none">{mode.label}</span>
            </label>
          );
        })}
      </div>
      {renderHelperMessage()}
    </fieldset>
  );
}
