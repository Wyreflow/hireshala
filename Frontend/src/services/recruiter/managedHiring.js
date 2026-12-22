
import API from "../../utils/api";
import ApiResponseMessage from "../../utils/helper/apiResponseMessage";
import { HIRING_MODEL_VALUE_BY_LABEL } from "../../constants/managedHiring";

const mapValues = (value, mapping) => {
  const values = Array.isArray(value)
    ? value
    : String(value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

  return values.map((item) => mapping[item] || item);
};

const normalizeJobLocation = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  }
  const trimmed = String(value ?? "").trim();
  return trimmed ? [trimmed] : [];
};

export async function submitManagedHiring(payload) {
  try {
    const hiringTypeMap = {
      "Full-time": "FULL_TIME",
      Internship: "INTERNSHIP",
      Contract: "CONTRACT",
      "Part-time": "PART_TIME",
    };

    const candidateTypeMap = {
      Fresher: "FRESHER",
      Experienced: "EXPERIENCED",
      Both: "BOTH",
    };

    const timelineMap = {
      "Immediate (Within 7 Days)": "WITHIN_7_DAYS",
      "Within 15 Days": "WITHIN_15_DAYS",
      "Within 30 Days": "WITHIN_30_DAYS",
      "More than 30 Days": "MORE_THAN_30_DAYS",
    };

    const website = (payload.companyWebsite || "").trim();
    const normalizedWebsite = /^https?:\/\//i.test(website)
      ? website
      : `https://${website}`;

    const formattedPayload = {
      ...payload,
      companyWebsite: normalizedWebsite,
      hiringType: mapValues(payload.hiringType, hiringTypeMap),
      hiringModel:
        HIRING_MODEL_VALUE_BY_LABEL[payload.hiringModel] ||
        payload.hiringModel ||
        "",
      candidateType: mapValues(payload.candidateType, candidateTypeMap),
      jobLocation: normalizeJobLocation(payload.jobLocation),
      experienceRequired: String(payload.experienceRequired ?? "").trim(),
      expectedHiringTimeline:
        timelineMap[payload.expectedHiringTimeline] ||
        payload.expectedHiringTimeline,
    };

    const response = await API.post(
      "/managed-hiring",
      formattedPayload
    );

    return ApiResponseMessage.success(response.data);
  } catch (error) {
    console.error(
      "Error sending managed hiring request:",
      error.response?.data || error
    );

    return ApiResponseMessage.err(error);
  }
}
