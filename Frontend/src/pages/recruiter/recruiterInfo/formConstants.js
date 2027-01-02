export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
export const PHONE_REGEX = /^\d{10}$/;
export const HEADQUARTERS_LOCATION_REGEX = /^(?=.*[a-zA-Z])[a-zA-Z0-9\s,.\-/]+$/;

export const INPUT_CLASS =
  "w-full h-[42px] sm:h-[44px] rounded-[8px] border bg-white px-3 sm:px-3.5 " +
  "text-[13px] sm:text-[14px] text-[#0F172A] placeholder-[#98A2B3] outline-none " +
  "transition focus:border-[#0D5BEB] focus:ring-1 focus:ring-[#0D5BEB]";

export const LABEL_CLASS =
  "text-[12px] sm:text-[13px] font-semibold text-[#334155] mb-1 sm:mb-1.5 flex items-center gap-0.5";

export const ERROR_CLASS = "text-[11px] sm:text-xs text-red-500 mt-1 font-medium";

export const SUBMIT_BUTTON_STYLE = {
  background: "linear-gradient(180deg, #003996 0%, #005DF6 100%)",
};

