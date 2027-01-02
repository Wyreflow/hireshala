const formatInternshipEnrollmentId = (enrollment) => {
  const year = new Date(
    enrollment?.createdAt || Date.now()
  ).getUTCFullYear();
  const suffix = String(enrollment?._id || "")
    .slice(-6)
    .toUpperCase();

  return `INT-${year}-${suffix || "000000"}`;
};

export default formatInternshipEnrollmentId;
