/**
 * Strict password validator shared by UpdatePassword and ForgotPassword flows.
 * Preserves exact empty/length checks, rule order, and error strings.
 */
export const validateStrictPassword = (password) => {
  if (!password || password.length < 8) {
    return "Password must be at least 8 characters";
  }

  if (!/[A-Z]/.test(password)) {
    return "Password must include at least one uppercase letter";
  }

  if (!/[a-z]/.test(password)) {
    return "Password must include at least one lowercase letter";
  }

  if (!/[0-9]/.test(password)) {
    return "Password must include at least one number";
  }

  if (!/[!@#$%^&*(),.?":{}|<>_\-+=~`[\]\\/;']/.test(password)) {
    return "Password must include at least one special character";
  }

  return "";
};
