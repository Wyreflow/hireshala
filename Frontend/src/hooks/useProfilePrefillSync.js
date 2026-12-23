import { useState } from "react";

/**
 * Synchronizes candidate profile name and email into a modal form during render
 * when the modal opens or profile loading completes, without triggering an effect.
 */
export function useProfilePrefillSync({
  isOpen,
  isProfileLoading,
  profile,
  emailField = "email",
  setForm,
  setErrors,
}) {
  const prefillName = `${profile?.firstName || ""} ${profile?.lastName || ""}`.trim();
  const prefillEmail = profile?.email || "";
  const prefillKey = `${isOpen}|${isProfileLoading}|${prefillName}|${prefillEmail}`;
  const [prevPrefillKey, setPrevPrefillKey] = useState("");

  if (prefillKey !== prevPrefillKey) {
    setPrevPrefillKey(prefillKey);
    if (isOpen && !isProfileLoading) {
      setForm((prev) => ({
        ...prev,
        fullName: prev.fullName || prefillName,
        [emailField]: prev[emailField] || prefillEmail,
      }));
      if (setErrors) {
        setErrors({});
      }
    }
  }
}
