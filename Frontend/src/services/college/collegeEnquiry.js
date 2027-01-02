import API from "../../utils/api";
import PrivateApi from "../../utils/privateApi";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";


function toCount(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error("Student count must be a whole number of at least 1");
  }
  return n;
}

function buildPayload(data) {
  let courses = [];
  if(Array.isArray(data.coursesOffered)){
    courses = data.coursesOffered;
  }else if(Array.isArray(data.courses)){
    courses = data.courses;
  }
  const other = data.otherCourse?.trim();
  const coursesOffered = other
    ? [...courses.filter((c) => String(c).toLowerCase() !== "other"), other]
    : courses;

  const additional = data.additionalRequirements?.trim();

  return {
    collegeName: data.collegeName?.trim(),
    state: data.state?.trim(),
    city: data.city?.trim(),
    coursesOffered,
    collegeEmail: data.collegeEmail?.trim().toLowerCase(),
    collegeContactNumber: String(data.collegeContactNumber ?? data.collegeContact ?? "").trim(),
    tpoName: data.tpoName?.trim(),
    tpoEmail: data.tpoEmail?.trim().toLowerCase(),
    tpoContactNumber: String(data.tpoContactNumber ?? data.tpoContact ?? "").trim(),
    coordinatorName: data.coordinatorName?.trim(),
    coordinatorEmail: data.coordinatorEmail?.trim().toLowerCase(),
    coordinatorContactNumber: String(
      data.coordinatorContactNumber ?? data.coordinatorContact ?? ""
    ).trim(),
studentsReadyForPlacement: toCount(
  data.studentsReadyForPlacement ??
  data.studentsPlacementYear ??
  data.placementStrength ??
  0
),
studentsReadyForInternship: toCount(
  data.studentsReadyForInternship ??
  data.studentsInternship ??
  data.internshipStrength ??
  0
),
 requirements: Array.isArray(data.requirements) ? data.requirements : [],
    ...(additional && { additionalRequirements: additional }),
  };
}

/** Existing function: returns ApiResponseMessage (does not throw). */
export async function submitCollegeEnquiry(enquiryData) {
  try {
    const response = await API.post("/college-enquiries", buildPayload(enquiryData));
    return ApiResponseMessage.success(response.data);
  } catch (error) {
    return ApiResponseMessage.err(error);
  }
}

/** Used by the admin modal: throws on failure so its try/catch works. */
export const createCollegeEnquiry = async (form) => {
  const response = await API.post("/college-enquiries", buildPayload(form));
  return response.data;
};

/** Used by the admin list page. */
export const getAllCollegeEnquiries = async () => {
  try {
    const response = await PrivateApi.get("/college-enquiries");
    return response.data;
  } catch (error) {
    console.error("Error fetching college enquiries:", error);
    throw error;
  }
};

export const updateCollegeEnquiry = async (id, payload) => {
  try {
    const response = await PrivateApi.patch(`/college-enquiries/${id}`, payload);
    return response.data;
  } catch (error) {
    console.error("Error updating college enquiry:", error);
    throw error;
  }
};

export const deleteCollegeEnquiry = async (id) => {
  try {
    const response = await PrivateApi.delete(`/college-enquiries/${encodeURIComponent(id)}`);
    return response.data;
  } catch (error) {
    console.error("Error deleting college enquiry:", error);
    throw error;
  }
};

