/**
 * Company details are locked for a recruiter only after Admin approves
 * their recruiter account. Before approval, all company fields remain editable.
 */
export const isCompanyLockedForRecruiter = (company, recruiter = null) => {
  if (company?.isCompanyLocked === true) return true;
  if (company?.isCompanyLocked === false && !recruiter) return false;

  const status = String(recruiter?.accountStatus || "").toLowerCase();
  if (status === "approved" && !recruiter?.isManagedHiringHr && !recruiter?.isAdminManaged) {
    return true;
  }

  return false;
};

export const isCompanyFilled = isCompanyLockedForRecruiter;
