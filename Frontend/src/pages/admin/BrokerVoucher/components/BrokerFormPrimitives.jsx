import { STATUS_BADGE_MAP } from "../utils/brokerVoucherHelpers";

export const FIELD_INPUT_CLS =
  "w-full h-10 px-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all disabled:bg-slate-50 disabled:text-slate-400";
export const FIELD_TEXTAREA_CLS =
  "w-full p-3 text-xs bg-white border border-slate-200 hover:border-slate-300 focus:border-[#005DF6] focus:ring-2 focus:ring-[#005DF6]/15 rounded-xl text-slate-700 outline-none transition-all resize-y disabled:bg-slate-50";
export const FIELD_LABEL_CLS = "block text-xs font-semibold text-slate-700 mb-1";
export const FIELD_ERR_CLS = "text-[11px] font-medium text-rose-600 mt-1";
export const FIELD_HELP_CLS = "text-[11px] text-slate-400 mt-1 leading-relaxed";

export function BrokerFormField({
  id,
  label,
  required = false,
  error,
  helpText,
  fullWidth = false,
  multiline = false,
  rows = 2,
  className = "",
  ...inputProps
}) {
  const Control = multiline ? "textarea" : "input";
  const baseCls = multiline ? FIELD_TEXTAREA_CLS : FIELD_INPUT_CLS;
  return (
    <div className={fullWidth ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className={FIELD_LABEL_CLS}>
        {label} {required && <span className="text-rose-500">*</span>}
      </label>
      <Control
        id={id}
        rows={multiline ? rows : undefined}
        className={`${baseCls} ${className}`.trim()}
        {...inputProps}
      />
      {helpText && <p className={FIELD_HELP_CLS}>{helpText}</p>}
      {error && <p className={FIELD_ERR_CLS}>{error}</p>}
    </div>
  );
}

export function BrokerRadioGroup({ label, name, value, options, onChange }) {
  return (
    <div className="sm:col-span-2">
      <span className={FIELD_LABEL_CLS}>
        {label} <span className="text-rose-500">*</span>
      </span>
      <div className="grid grid-cols-2 gap-3">
        {options.map((opt) => (
          <label
            key={opt.value}
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer transition ${
              value === opt.value
                ? "border-[#005DF6] bg-blue-50/70 text-[#012C95]"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="accent-[#005DF6]"
            />
            {opt.label}
          </label>
        ))}
      </div>
    </div>
  );
}

export function BrokerNotice({ children, className = "" }) {
  return (
    <div
      className={`rounded-xl bg-[#EFF6FF] border border-blue-200/70 px-3.5 py-2.5 text-xs text-[#1E40AF] leading-relaxed ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export function BrokerSectionHeading({ title, notice }) {
  return (
    <>
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3.5">
        {title}
      </h3>
      {notice && <BrokerNotice className="mb-3.5">{notice}</BrokerNotice>}
    </>
  );
}

export function VoucherStatusBadge({ status }) {
  const effective = status || "Active";
  const cls = STATUS_BADGE_MAP[effective] || STATUS_BADGE_MAP.Active;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold border ${cls}`}
    >
      {effective}
    </span>
  );
}
