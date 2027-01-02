import { useEffect, useState } from "react";
import { getCandidateProfile } from "../services/candidate/candidateServices";

const EMPTY_PROFILE = {
  firstName: "",
  lastName: "",
  email: "",
  studentId: "",
  completionPercentage: null,
  isComplete: false,
};

export function normalizeProfile(response) {
  const rawProfile =
    response?.data?.data?.data ||
    response?.data?.data ||
    response?.data ||
    {};
  const linkedUser =
    rawProfile.userId && typeof rawProfile.userId === "object"
      ? rawProfile.userId
      : {};
  const candidate = { ...linkedUser, ...rawProfile };
  const nameParts = String(candidate.name || "").trim().split(/\s+/);
  const firstName =
    candidate.firstName || candidate.first || nameParts[0] || "";
  const lastName =
    candidate.lastName ||
    candidate.last ||
    nameParts.slice(1).join(" ") ||
    "";
  const rawPercentage =
    candidate.profileCompletionPercentage ??
    candidate.completionPercentage ??
    candidate.percentage;
  const parsedPercentage =
    rawPercentage === undefined || rawPercentage === null || rawPercentage === ""
      ? null
      : Number(rawPercentage);
  const completionPercentage = Number.isFinite(parsedPercentage)
    ? parsedPercentage
    : null;
  const hasCompletionStatus =
    candidate.profileCompleted !== undefined || completionPercentage !== null;

  return {
    ...candidate,
    firstName,
    lastName,
    email: candidate.email || linkedUser.email || "",
        studentId: candidate.studentId || "",
    completionPercentage,
    hasCompletionStatus,
    isComplete:
      candidate.profileCompleted !== undefined
        ? Boolean(candidate.profileCompleted)
        : completionPercentage !== null && completionPercentage >= 100,
  };
}

export function useCandidateProfile({
  enabled = true,
  fetchProfile = getCandidateProfile,
} = {}) {
  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    Promise.resolve()
      .then(() => {
        if (!isMounted) return null;
        if (!enabled) {
          setProfile(EMPTY_PROFILE);
          setIsLoading(false);
          setError(null);
          return null;
        }
        setProfile(EMPTY_PROFILE);
        setIsLoading(true);
        setError(null);
        return fetchProfile();
      })
      .then((response) => {
        if (!isMounted || !enabled || !response) return;
        if (!response?.success) {
          const profileError =
            response?.message || new Error("Candidate profile request failed");
          setError(profileError);
          console.error("Failed to fetch candidate profile:", profileError);
          return;
        }
        setProfile(normalizeProfile(response));
      })
      .catch((profileError) => {
        if (!isMounted) return;
        setError(profileError);
        console.error("Failed to fetch candidate profile:", profileError);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [enabled, fetchProfile]);

  return { profile, isLoading, error };
}

export default useCandidateProfile;
