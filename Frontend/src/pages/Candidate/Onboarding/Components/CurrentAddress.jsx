import CustomSelect from "./CustomSelect";
import { ADDRESS_LINE_MAX_LENGTH, INDIAN_STATES } from "../constants/onboarding";
import { getCitiesForState } from "../../../../constants/indianCities";

// Matches the CustomSelect trigger height/text so State, City and Pin Code
// line up. mt-1 mirrors the spacing CustomSelect puts under its label.
const inputStyle =
  "w-full h-12 md:h-[46px] mt-1 border border-[#C3C6D5] rounded-lg px-4 text-base md:text-[15px] " +
  "text-[#31373F] outline-none focus:border-[#012C95]";

function CurrentAddress({ formData, errors, onChange }) {
  const cityOptions = getCitiesForState(formData.currentState);

  return (
    // Tighter top padding than bottom, so the heading sits higher in the card
    <div className="bg-white rounded-2xl md:rounded-[28px] border border-[#C3C6D5] px-4 pt-3 pb-5 md:px-8 md:pt-3 md:pb-6 mt-4 md:mt-6">
      <h2 className="text-[18px] md:text-[20px] font-semibold text-[#171E21]">Current Address</h2>

      {/* Single column on phones, 3-column grid from 768px up with a wider
          gap between columns. */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-4 md:gap-x-10 md:gap-y-6 mt-3">
        <div className="md:col-span-1">
          <CustomSelect
            label="State"
            required
            name="currentState"
            value={formData.currentState}
            onChange={onChange}
            options={INDIAN_STATES}
            placeholder="Select State"
            error={errors.currentState}
          />
        </div>

        <div className="md:col-span-1">
          <CustomSelect
            label="City"
            required
            name="currentCity"
            value={formData.currentCity || ""}
            onChange={onChange}
            options={cityOptions}
            placeholder={formData.currentState ? "Select City" : "Select State first"}
            searchPlaceholder="Search or type your city..."
            error={errors.currentCity}
            disabled={!formData.currentState}
            searchable
            creatable
            creatableText="Use"
          />
        </div>

        <div className="md:col-span-1">
          <label htmlFor="currentPin" className="text-sm font-medium text-[#64748B]">
            <b>Pin Code</b><span className="text-red-500">*</span>
          </label>
          <input
            id="currentPin"
            type="text"
            inputMode="numeric"
            name="currentPin"
            value={formData.currentPin || ""}
            onChange={onChange}
            maxLength={6}
            placeholder="6 digit Pin Code"
            className={inputStyle}
          />
          {errors.currentPin && <p className="text-red-500 text-sm mt-1">{errors.currentPin}</p>}
        </div>
      </div>

      <div className="mt-4 md:mt-3">
        <label htmlFor="currentAddress" className="text-sm font-medium text-[#64748B]">
          <b>Full Address</b><span className="text-red-500">*</span>
        </label>

        <div className="relative mt-1">
          {/* Taller on phones so the address stays readable above its character counter. */}
          <textarea
            id="currentAddress"
            name="currentAddress"
            value={formData.currentAddress}
            onChange={onChange}
            maxLength={ADDRESS_LINE_MAX_LENGTH}
            rows={2}
            placeholder="Enter Your Current Address"
            className="w-full h-[86px] md:h-[62px] resize-none rounded-xl border border-[#C3CADB]
                       px-4 pt-3 pb-7 md:py-3 text-[16px] text-[#2D3748] placeholder:text-[#718096]
                       focus:outline-none focus:border-[#012C95]"
          />
          <span
            role="status"
            aria-live="polite"
            className="absolute bottom-2 right-3 text-[12px] text-[#7A7F8E]"
          >
            {formData.currentAddress.length}/{ADDRESS_LINE_MAX_LENGTH}
          </span>
        </div>
        {errors.currentAddress && <p className="text-red-500 text-sm mt-1">{errors.currentAddress}</p>}
      </div>
    </div>
  );
}

export default CurrentAddress;