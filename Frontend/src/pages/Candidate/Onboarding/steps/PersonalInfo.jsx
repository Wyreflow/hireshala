import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Header from "../Components/Header";
import Stepper from "../Components/Stepper";
import BasicDetails from "../Components/BasicDetails";
import CurrentAddress from "../Components/CurrentAddress";
import PermanentAddress from "../Components/PermanentAddress";
import SaveAndContinue from "../Components/SaveAndContinue";
import CandidateUpdateEmailModal from "../../../auth/UpdateEmail/CandidateUpdateEmailModal";
import { updateCandidatePersonal } from "../../../../services/candidate/candidateServices.js";
import { formDataStorage } from "../../../../utils/helper/storageHelper";
import { useCandidateProfile } from "../../../../hooks/useCandidateProfile";
import { ADDRESS_LINE_MAX_LENGTH } from "../constants/onboarding";
import {
  INDIAN_PIN_REGEX,
  lookupIndianPincode,
  mapBackendFieldErrors,
  resolveIndianStateOption,
  validateAddressPincodeMatch,
  validatePinMatchesStatePrefix,
} from "../utils/pincodeValidation";

// ================= VALIDATION HELPERS =================
const NAME_REGEX = /^[a-zA-Z\s'-]+$/;
const CITY_REGEX = /^[a-zA-Z\s'-]+$/;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_REGEX = /^[6-9]\d{9}$/;
const PIN_REGEX = INDIAN_PIN_REGEX;
const PIN_LOOKUP_DEBOUNCE_MS = 300;

// Only these domain endings are accepted. Any provider is fine
// (gmail, yahoo, a company domain) as long as it ends in one of these.
// A Set rather than an array — .has() is a direct lookup instead of a scan.
const ALLOWED_TLDS = new Set(["com", "in"]);

const DIGIT_ONLY_FIELDS = {
  contactNumber: 10,
  whatsappNumber: 10,
  currentPin: 6,
  permanentPin: 6,
};

const STORAGE_KEY = "candidate_personal_info";

const INITIAL_FORM_DATA = {
  firstName: "",
  lastName: "",
  email: "",
  gender: "",
  contactNumber: "",
  whatsappNumber: "",
  sameAsContact: false,
  dob: "",
  currentState: "",
  currentCity: "",
  currentPin: "",
  currentAddress: "",
  permanentState: "",
  permanentCity: "",
  permanentPin: "",
  permanentAddress: "",
  sameAsCurrent: false,
};

// Each helper returns an error message, or "" when the value is fine.
// Pulled out of validateForm so no single function carries every branch.

const validateName = (value, label, minLength) => {
  if (!value.trim()) return `${label} is required`;
  if (!NAME_REGEX.test(value.trim()))
    return `${label} must contain only letters`;
  if (minLength && value.trim().length < minLength)
    return `${label} must be at least ${minLength} characters`;
  return "";
};

const validateEmail = (value) => {
  if (!value.trim()) return "Email Address is required";
  if (!EMAIL_REGEX.test(value.trim())) return "Enter a valid email address";

  // Everything after the last dot — "com" in mail.yahoo.com, "in" in company.in
  const tld = value.trim().split("@")[1]?.toLowerCase().split(".").pop();
  if (!ALLOWED_TLDS.has(tld)) return "Email must end in .com or .in";

  return "";
};

const validatePhone = (value, requiredLabel, invalidLabel) => {
  if (!value.trim()) return `${requiredLabel} is required`;
  if (!PHONE_REGEX.test(value)) return `Enter a valid 10-digit ${invalidLabel}`;
  return "";
};

const validateDob = (value) => {
  if (!value) return "Date of Birth is required";
  const selectedDate = new Date(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (selectedDate > today) return "Date of Birth cannot be in the future";
  return "";
};

const validateCity = (value) => {
  if (!value.trim()) return "City is required";
  if (!CITY_REGEX.test(value.trim())) return "City must contain only letters";
  if (value.trim().length < 2) return "City must be at least 2 characters";
  return "";
};

const validatePin = (value, state = "") => {
  if (!value.trim()) return "Pin Code is required";
  if (!/^\d{6}$/.test(value)) return "Pin Code must be exactly 6 digits";
  if (!PIN_REGEX.test(value)) return "Enter a valid 6-digit Pin Code";
  return validatePinMatchesStatePrefix(state, value);
};

const getAddressKeys = (section) => ({
  stateKey: `${section}State`,
  cityKey: `${section}City`,
  pinKey: `${section}Pin`,
});

const scrollToFirstError = (errorMap) => {
  const firstKey = Object.keys(errorMap)[0];
  const firstErrorField = firstKey ? document.getElementById(firstKey) : null;
  if (firstErrorField) {
    firstErrorField.scrollIntoView({ behavior: "smooth", block: "center" });
    firstErrorField.focus({ preventScroll: true });
  }
};

function PersonalInfo() {
  const [formData, setFormData] = useState(() => {
    try {
      const savedData = formDataStorage.get(STORAGE_KEY);
      if (savedData) {
        return {
          ...INITIAL_FORM_DATA,
          ...savedData,
        };
      }
    } catch (e) {
      console.error("Failed to load personal info from localStorage:", e);
    }
    return { ...INITIAL_FORM_DATA };
  });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const { profile, isLoading: isProfileLoading, error: profileError } =
    useCandidateProfile();
  const navigate = useNavigate();
  const latestFormDataRef = useRef(formData);
  const activeLookupSeqRef = useRef({ current: 0, permanent: 0 });
  const debounceTimersRef = useRef({ current: null, permanent: null });

  useEffect(() => {
    if (isProfileLoading || profileError) return;

    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const personal = profile.personal || {};
      const current = personal.currentAddress || {};
      const permanent = personal.permanentAddress || {};
      let dobStr = "";
      if (personal.dateOfBirth) {
        try {
          dobStr = new Date(personal.dateOfBirth).toISOString().split("T")[0];
        } catch {
          dobStr = String(personal.dateOfBirth).slice(0, 10);
        }
      }

      setFormData((prev) => {
        const updated = {
          ...prev,
          firstName: profile.firstName,
          lastName: profile.lastName,
          email: profile.email,
          gender: personal.gender || prev.gender || "",
          contactNumber: personal.contactNumber || prev.contactNumber || "",
          whatsappNumber: personal.whatsappNumber || prev.whatsappNumber || "",
          sameAsContact: Boolean(
            personal.contactNumber &&
              personal.contactNumber === personal.whatsappNumber
          ),
          dob: dobStr || prev.dob || "",
          currentState: current.state || prev.currentState || "",
          currentCity: current.city || prev.currentCity || "",
          currentPin: current.pincode || prev.currentPin || "",
          currentAddress: current.addressLine1 || prev.currentAddress || "",
          permanentState: permanent.state || prev.permanentState || "",
          permanentCity: permanent.city || prev.permanentCity || "",
          permanentPin: permanent.pincode || prev.permanentPin || "",
          permanentAddress: permanent.addressLine1 || prev.permanentAddress || "",
          sameAsCurrent:
            permanent.sameAsCurrent !== undefined
              ? permanent.sameAsCurrent
              : prev.sameAsCurrent,
        };
        formDataStorage.save(STORAGE_KEY, updated);
        return updated;
      });
    });

    return () => {
      active = false;
    };
  }, [profile, isProfileLoading, profileError]);

  useEffect(() => {
    const timers = debounceTimersRef.current;
    return () => {
      clearTimeout(timers.current);
      clearTimeout(timers.permanent);
    };
  }, []);

  useEffect(() => {
    latestFormDataRef.current = formData;
    try {
      formDataStorage.save(STORAGE_KEY, formData);
    } catch (e) {
      console.error("Failed to save personal info to localStorage:", e);
    }
  }, [formData]);

  // Clears a field's error, plus any mirrored field that just changed with it
  const clearFieldErrors = (name, mirrorKeys = []) => {
    setErrors((prev) => {
      const next = { ...prev, [name]: "" };
      mirrorKeys.forEach((key) => {
        next[key] = "";
      });
      return next;
    });
  };

  // First / Last Name — letters only, capped at 30
  const handleNameChange = (name, value) => {
    const lettersOnly = value.replace(/[^a-zA-Z\s'-]/g, "").slice(0, 30);
    setFormData((prev) => ({ ...prev, [name]: lettersOnly }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  // Verifies Pin Code against State & City via backend lookup, auto-populates empty fields on PIN entry, and updates errors
  const verifyAddressPin = async (section, dataSnapshot, { autoPopulate = false } = {}) => {
    const { stateKey, cityKey, pinKey } = getAddressKeys(section);
    const pin = dataSnapshot[pinKey] || "";
    if (!/^\d{6}$/.test(pin)) return "";
    if (!PIN_REGEX.test(pin)) {
      const formatError = "Enter a valid 6-digit Pin Code";
      setErrors((prev) => ({
        ...prev,
        [pinKey]: formatError,
        ...(section === "current" && dataSnapshot.sameAsCurrent
          ? { permanentPin: formatError }
          : {}),
      }));
      return formatError;
    }

    const prefixError = validatePinMatchesStatePrefix(dataSnapshot[stateKey], pin);
    if (prefixError) {
      setErrors((prev) => ({
        ...prev,
        [pinKey]: prefixError,
        ...(section === "current" && dataSnapshot.sameAsCurrent
          ? { permanentPin: prefixError }
          : {}),
      }));
      return prefixError;
    }

    const seq = ++activeLookupSeqRef.current[section];
    const lookupResult = await lookupIndianPincode(pin);
    if (seq !== activeLookupSeqRef.current[section]) return "";

    const currentData = latestFormDataRef.current;
    if (currentData[pinKey] !== pin) return "";

    let effectiveState = currentData[stateKey];
    let effectiveCity = currentData[cityKey];

    // Auto-populate State/City from resolved PIN data only when editing PIN and fields are empty
    if (autoPopulate && lookupResult.status === "valid") {
      const resolvedState = resolveIndianStateOption(lookupResult.state);
      const suggestedCity = lookupResult.cities?.[0] || lookupResult.districts?.[0] || "";
      const nextState = effectiveState || resolvedState;
      const nextCity = effectiveCity || suggestedCity;

      if (nextState !== effectiveState || nextCity !== effectiveCity) {
        effectiveState = nextState;
        effectiveCity = nextCity;
        setFormData((prev) => {
          const next = { ...prev, [stateKey]: nextState, [cityKey]: nextCity };
          if (section === "current" && prev.sameAsCurrent) {
            next.permanentState = nextState;
            next.permanentCity = nextCity;
          }
          return next;
        });
      }
    }

    const matchError = validateAddressPincodeMatch({
      state: effectiveState,
      city: effectiveCity,
      pin,
      lookupResult,
    });

    setErrors((prev) => ({
      ...prev,
      [pinKey]: matchError,
      ...(section === "current" && currentData.sameAsCurrent
        ? { permanentPin: matchError }
        : {}),
    }));
    return matchError;
  };

  const schedulePinVerification = (section, dataSnapshot, options = {}) => {
    clearTimeout(debounceTimersRef.current[section]);
    debounceTimersRef.current[section] = setTimeout(() => {
      void verifyAddressPin(section, dataSnapshot, options);
    }, PIN_LOOKUP_DEBOUNCE_MS);
  };

  // Current / Permanent City — letters only, mirrors when "same as current"
  const handleCityChange = (name, value) => {
    const cityLettersOnly = value.replace(/[^a-zA-Z\s'-]/g, "").slice(0, 30);
    const updated = { ...formData, [name]: cityLettersOnly };
    if (formData.sameAsCurrent && name === "currentCity") {
      updated.permanentCity = cityLettersOnly;
    }
    latestFormDataRef.current = updated;
    setFormData(updated);

    const mirrors =
      formData.sameAsCurrent && name === "currentCity" ? ["permanentCity"] : [];
    clearFieldErrors(name, mirrors);

    const section = name === "currentCity" ? "current" : "permanent";
    if (PIN_REGEX.test(updated[`${section}Pin`])) {
      void verifyAddressPin(section, updated);
    }
  };

  // Phone numbers and pin codes — digits only, capped per field
  const handleDigitChange = (name, value) => {
    const digitsOnly = value
      .replace(/\D/g, "")
      .slice(0, DIGIT_ONLY_FIELDS[name]);
    const updated = { ...formData, [name]: digitsOnly };
    if (formData.sameAsContact && name === "contactNumber") {
      updated.whatsappNumber = digitsOnly;
    }
    if (formData.sameAsCurrent && name === "currentPin") {
      updated.permanentPin = digitsOnly;
    }
    latestFormDataRef.current = updated;
    setFormData(updated);

    const mirrors = [];
    if (formData.sameAsContact && name === "contactNumber")
      mirrors.push("whatsappNumber");
    if (formData.sameAsCurrent && name === "currentPin")
      mirrors.push("permanentPin");
    clearFieldErrors(name, mirrors);

    if (name === "currentPin" || name === "permanentPin") {
      const section = name === "currentPin" ? "current" : "permanent";
      clearTimeout(debounceTimersRef.current[section]);
      if (/^\d{6}$/.test(digitsOnly)) {
        schedulePinVerification(section, updated, { autoPopulate: true });
      }
    }
  };

  // "Same as Current Address" — copies all four fields across
  const handleSameAsCurrentChange = (checked) => {
    const currentAddress = String(formData.currentAddress || "").slice(
      0,
      ADDRESS_LINE_MAX_LENGTH,
    );
    const updated = {
      ...formData,
      sameAsCurrent: checked,
      currentAddress: checked ? currentAddress : formData.currentAddress,
      permanentState: checked ? formData.currentState : "",
      permanentCity: checked ? formData.currentCity : "",
      permanentPin: checked ? formData.currentPin : "",
      permanentAddress: checked ? currentAddress : "",
    };
    latestFormDataRef.current = updated;
    setFormData(updated);
    if (checked) {
      setErrors((prev) => ({
        ...prev,
        permanentState: "",
        permanentCity: "",
        permanentPin: prev.currentPin || "",
        permanentAddress: "",
      }));
      if (PIN_REGEX.test(updated.currentPin)) {
        void verifyAddressPin("current", updated);
      }
    }
  };

  // Everything else — plain text, selects and checkboxes
  const handleGenericChange = (name, value, type, checked) => {
    const isAddressField = name === "currentAddress" || name === "permanentAddress";
    const nextValue =
      isAddressField && type !== "checkbox"
        ? value.slice(0, ADDRESS_LINE_MAX_LENGTH)
        : type === "checkbox"
          ? checked
          : value;
    const isCurrentStateChange = name === "currentState" && value !== formData.currentState;
    const isPermanentStateChange = name === "permanentState" && value !== formData.permanentState;
    const updated = {
      ...formData,
      [name]: nextValue,
      ...(isCurrentStateChange ? { currentCity: "" } : {}),
      ...(isPermanentStateChange ? { permanentCity: "" } : {}),
    };
    if (formData.sameAsCurrent) {
      if (name === "currentState") {
        updated.permanentState = value;
        if (isCurrentStateChange) updated.permanentCity = "";
      }
      if (name === "currentCity") updated.permanentCity = value;
      if (name === "currentAddress") updated.permanentAddress = nextValue;
    }
    latestFormDataRef.current = updated;
    setFormData(updated);

    const mirrors = [];
    if (isCurrentStateChange) mirrors.push("currentCity");
    if (isPermanentStateChange) mirrors.push("permanentCity");
    if (formData.sameAsCurrent) {
      if (name === "currentState") {
        mirrors.push("permanentState");
        if (isCurrentStateChange) mirrors.push("permanentCity");
      }
      if (name === "currentAddress") mirrors.push("permanentAddress");
    }
    clearFieldErrors(name, mirrors);

    if (name === "currentState" && PIN_REGEX.test(updated.currentPin)) {
      void verifyAddressPin("current", updated);
    } else if (name === "permanentState" && PIN_REGEX.test(updated.permanentPin)) {
      void verifyAddressPin("permanent", updated);
    }
  };

  // Dispatches to the handler that matches the field
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    if (name === "firstName" || name === "lastName") {
      handleNameChange(name, value);
    } else if (name === "currentCity" || name === "permanentCity") {
      handleCityChange(name, value);
    } else if (DIGIT_ONLY_FIELDS[name] !== undefined) {
      handleDigitChange(name, value);
    } else if (name === "sameAsCurrent") {
      handleSameAsCurrentChange(checked);
    } else {
      handleGenericChange(name, value, type, checked);
    }
  };

  const handleSameAsContactChange = (e) => {
    const checked = e.target.checked;
    setFormData((prev) => ({
      ...prev,
      sameAsContact: checked,
      whatsappNumber: checked ? prev.contactNumber : "",
    }));
    // The WhatsApp field just took the contact number's value
    if (checked) setErrors((prev) => ({ ...prev, whatsappNumber: "" }));
  };

  const validateForm = () => {
    const newErrors = {};
    // Insertion order matters — handleSubmit scrolls to the first key
    const assign = (key, message) => {
      if (message) newErrors[key] = message;
    };

    assign("firstName", validateName(formData.firstName, "First Name", 2));
    assign("lastName", validateName(formData.lastName, "Last Name"));
    assign("email", validateEmail(formData.email));
    if (!formData.gender) assign("gender", "Please select gender");
    assign(
      "contactNumber",
      validatePhone(formData.contactNumber, "Contact Number", "contact number"),
    );
    assign(
      "whatsappNumber",
      validatePhone(
        formData.whatsappNumber,
        "WhatsApp Number",
        "WhatsApp number",
      ),
    );
    assign("dob", validateDob(formData.dob));

    assign("currentState", formData.currentState ? "" : "State is required");
    assign("currentCity", validateCity(formData.currentCity));
    assign("currentPin", validatePin(formData.currentPin, formData.currentState));
    assign(
      "currentAddress",
      !formData.currentAddress.trim()
        ? "Current Address is required"
        : formData.currentAddress.length > ADDRESS_LINE_MAX_LENGTH
          ? `Current Address cannot exceed ${ADDRESS_LINE_MAX_LENGTH} characters`
          : "",
    );

    assign(
      "permanentState",
      formData.permanentState ? "" : "State is required",
    );
    assign("permanentCity", validateCity(formData.permanentCity));
    assign("permanentPin", validatePin(formData.permanentPin, formData.permanentState));
    assign(
      "permanentAddress",
      !formData.permanentAddress.trim()
        ? "Permanent Address is required"
        : formData.permanentAddress.length > ADDRESS_LINE_MAX_LENGTH
          ? `Permanent Address cannot exceed ${ADDRESS_LINE_MAX_LENGTH} characters`
          : "",
    );

    setErrors(newErrors);
    return newErrors;
  };

  const handleSubmit = async () => {
    const newErrors = validateForm();

    if (Object.keys(newErrors).length === 0) {
      try {
        setIsLoading(true);
        clearTimeout(debounceTimersRef.current.current);
        clearTimeout(debounceTimersRef.current.permanent);

        const [currentPinError, permanentPinError] = await Promise.all([
          verifyAddressPin("current", formData),
          formData.sameAsCurrent
            ? Promise.resolve("")
            : verifyAddressPin("permanent", formData),
        ]);

        const pinErrors = {};
        if (currentPinError) {
          pinErrors.currentPin = currentPinError;
          if (formData.sameAsCurrent) pinErrors.permanentPin = currentPinError;
        }
        if (!formData.sameAsCurrent && permanentPinError) {
          pinErrors.permanentPin = permanentPinError;
        }

        if (Object.keys(pinErrors).length > 0) {
          setErrors((prev) => ({ ...prev, ...pinErrors }));
          scrollToFirstError(pinErrors);
          return;
        }

        // Prepare data in the format expected by backend
        const personalData = {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          gender: formData.gender,
          dateOfBirth: formData.dob,
          contactNumber: formData.contactNumber,
          whatsappNumber: formData.whatsappNumber,
          currentAddress: {
            addressLine1: formData.currentAddress.trim(),
            city: formData.currentCity.trim(),
            state: formData.currentState,
            country: "India",
            pincode: formData.currentPin,
          },
          permanentAddress: {
            addressLine1: formData.permanentAddress.trim(),
            city: formData.permanentCity.trim(),
            state: formData.permanentState,
            country: "India",
            pincode: formData.permanentPin,
            sameAsCurrent: formData.sameAsCurrent,
          },
        };

        // Call the API service
        const response = await updateCandidatePersonal(personalData);

        if (response.success) {
          // Keep data in localStorage - user might come back to this step
          // Data will only be cleared after final form submission
          navigate("/academic-credentials");
        } else {
          const serverErrors = mapBackendFieldErrors(response.fieldErrors);
          if (Object.keys(serverErrors).length > 0) {
            setErrors((prev) => ({ ...prev, ...serverErrors }));
            scrollToFirstError(serverErrors);
          }
          toast.error(
            response.message || "Failed to update personal information",
          );
        }
      } catch (error) {
        console.error("Error submitting personal info:", error);
        const serverErrors = mapBackendFieldErrors(error?.response?.data?.errors);
        if (Object.keys(serverErrors).length > 0) {
          setErrors((prev) => ({ ...prev, ...serverErrors }));
          scrollToFirstError(serverErrors);
        }
        const errorMessage =
          error?.response?.data?.message ||
          error?.message ||
          "An error occurred while updating personal information";
        toast.error(errorMessage);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // On a phone the failing field is often far off screen, so jump to it.
    scrollToFirstError(newErrors);
  };

  if (isProfileLoading || profileError) {
    return (
      <div className="min-h-screen bg-[#F6F8FC]">
        <Header />
        <div
          role={profileError ? "alert" : "status"}
          className="flex min-h-[50vh] items-center justify-center text-sm text-slate-600"
        >
          {profileError
            ? "Unable to load your profile. Please retry."
            : "Loading profile..."}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F8FC]">
      <Header />

      {/* Tighter top spacing on phones; original values from 768px up.
          min-w-0 stops long values forcing the page wider than the screen. */}
      <div className="mx-auto w-full min-w-0 max-w-[1160px] px-4 pt-6 pb-2 md:px-8 md:py-6 lg:px-[44px] lg:py-8">
        <Stepper currentStep={0} />

        <div className="mt-1 md:mt-3">
          <BasicDetails
            formData={formData}
            errors={errors}
            onChange={handleChange}
            onSameAsContactChange={handleSameAsContactChange}
            onChangeEmailClick={() => setIsEmailModalOpen(true)}
          />

          <CurrentAddress
            formData={formData}
            errors={errors}
            onChange={handleChange}
          />

          <PermanentAddress
            formData={formData}
            errors={errors}
            onChange={handleChange}
          />

          <SaveAndContinue onClick={handleSubmit} isLoading={isLoading} />
        </div>
      </div>

      <CandidateUpdateEmailModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        currentUserEmail={formData.email}
        onEmailUpdated={(normalizedEmail) => {
          setFormData((prev) => {
            const next = { ...prev, email: normalizedEmail };
            latestFormDataRef.current = next;
            return next;
          });
          setErrors((prev) => ({ ...prev, email: "" }));
        }}
      />
    </div>
  );
}

export default PersonalInfo;
