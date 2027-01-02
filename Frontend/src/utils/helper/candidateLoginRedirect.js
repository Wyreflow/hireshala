import { getCandidateProfile } from "../../services/candidate/candidateServices";

/**
 * Constants for Candidate Navigation Rules
 */
export const PROFILE_COMPLETION_THRESHOLD = 60;
export const ROUTE_STUDENT_DASHBOARD = "/student/dashboard";
export const ROUTE_PERSONAL_INFO = "/personal-info";

/**
 * Production Helper: Safely extracts profile completion percentage from diverse API response formats.
 *
 * @param {Object} payload - Login API response or Profile API response
 * @returns {number | null} - Completion percentage, or null if not found
 */
export function extractProfilePercentage(payload) {
  if (!payload) {
    try {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const u = JSON.parse(storedUser);
        const val = u?.profileCompletionPercentage ?? u?.completionPercentage;
        if (val !== undefined && val !== null && !Number.isNaN(Number(val))) {
          return Number(val);
        }
      }
    } catch {
      // Ignore storage read errors
    }
    return null;
  }

  // Exhaustive search through all possible nested structures
  const user = payload.data?.data?.user || payload.data?.user || payload.user;
  const candidateData = payload.data?.data || payload.data || payload;

  const percentageCandidates = [
    payload?.profileCompletionPercentage,
    payload?.completionPercentage,
    payload?.percentage,
    payload?.data?.profileCompletionPercentage,
    payload?.data?.completionPercentage,
    payload?.data?.percentage,
    payload?.data?.data?.profileCompletionPercentage,
    payload?.data?.data?.completionPercentage,
    payload?.data?.data?.percentage,
    user?.profileCompletionPercentage,
    user?.completionPercentage,
    candidateData?.profileCompletionPercentage,
    candidateData?.completionPercentage,
    candidateData?.percentage,
  ];

  for (const val of percentageCandidates) {
    if (val !== undefined && val !== null && val !== "" && !Number.isNaN(Number(val))) {
      return Number(val);
    }
  }

  // Fallback to stored user object if payload didn't contain it directly
  try {
    const storedUser = localStorage.getItem("user");
    if (storedUser) {
      const u = JSON.parse(storedUser);
      const val = u?.profileCompletionPercentage ?? u?.completionPercentage;
      if (val !== undefined && val !== null && !Number.isNaN(Number(val))) {
        return Number(val);
      }
    }
  } catch {
    // Ignore storage read errors
  }

  return null;
}

/**
 * Production Helper: Returns target route path according to completion threshold.
 *
 * @param {number} percentage - Candidate profile completion percentage
 * @returns {string} - Target route URL
 */
export function getCandidateRedirectPath(percentage) {
  const numericPct = Number(percentage) || 0;
  return numericPct >= PROFILE_COMPLETION_THRESHOLD
    ? ROUTE_STUDENT_DASHBOARD
    : ROUTE_PERSONAL_INFO;
}

/**
 * Production-ready handler for Candidate login redirection.
 *
 * 1. Checks if profile completion percentage is provided in the login payload or local user object.
 * 2. Fallbacks to fetching `/candidate/profile` if percentage is missing.
 * 3. Navigates to `/student/dashboard` if percentage >= 60%, otherwise `/personal-info`.
 * 4. Gracefully handles errors with a fail-safe fallback to `/personal-info`.
 *
 * @param {Function} navigate - react-router useNavigate instance
 * @param {Object} [loginResponse] - Response object returned from candidateLogin or googleLoginHandler
 */
export async function handleCandidateLoginRedirect(navigate, loginResponse) {
  try {
    let percentage = extractProfilePercentage(loginResponse);

    // If profile percentage is missing from login payload, query candidate profile API
    if (percentage === null) {
      const profileResult = await getCandidateProfile();
      if (profileResult?.success) {
        percentage = extractProfilePercentage(profileResult.data);
      }
    }

    const targetRoute = getCandidateRedirectPath(percentage ?? 0);
    navigate(targetRoute);
  } catch (error) {
    console.error("Error determining candidate login redirect path:", error);
    // Safe production fallback: navigate to personal info
    navigate(ROUTE_PERSONAL_INFO);
  }
}
