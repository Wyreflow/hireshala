import { useMemo } from "react";

/**
 * Utility to dynamically extract unique, non-empty, sorted options for any key
 * from an array of data records.
 *
 * @param {Array} data - Array of table/record objects
 * @param {string} key - Object key to extract unique values for
 * @returns {Array<string>} - Sorted array of unique values
 */
export const extractDynamicOptions = (data = [], key) => {
  if (!Array.isArray(data) || data.length === 0 || !key) return [];

  const uniqueSet = new Set();

  data.forEach((item) => {
    if (!item) return;
    const value = item[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== "" &&
      String(value).trim() !== "—" &&
      String(value).trim() !== "-"
    ) {
      uniqueSet.add(String(value).trim());
    }
  });

  return Array.from(uniqueSet).sort((a, b) => a.localeCompare(b));
};

/**
 * Utility to extract dynamic options along with their record counts
 * e.g., [{ value: "MNC", count: 4 }, { value: "Startup", count: 3 }]
 */
export const extractDynamicOptionsWithCounts = (data = [], key) => {
  if (!Array.isArray(data) || data.length === 0 || !key) return [];

  const countMap = new Map();

  data.forEach((item) => {
    if (!item) return;
    const value = item[key];

    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== "" &&
      String(value).trim() !== "—"
    ) {
      const trimmed = String(value).trim();
      countMap.set(trimmed, (countMap.get(trimmed) || 0) + 1);
    }
  });

  return Array.from(countMap.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => a.value.localeCompare(b.value));
};

/**
 * Generic Dynamic Filter Options Hook
 * Automatically extracts unique filter options for any list of keys from any dataset.
 *
 * @example
 * const filterOptions = useDynamicFilterOptions(records, {
 *   profiles: "profile",
 *   companies: "companyName",
 *   locations: "location"
 * });
 */
export const useDynamicFilterOptions = (data = [], keyConfig = {}) => {
  const serializedKeyConfig = JSON.stringify(keyConfig);
  return useMemo(() => {
    const parsedKeyConfig = JSON.parse(serializedKeyConfig);
    const result = {};

    Object.entries(parsedKeyConfig).forEach(([optionName, dataKey]) => {
      result[optionName] = extractDynamicOptions(data, dataKey);
    });

    return result;
  }, [data, serializedKeyConfig]);
};

/**
 * Vacancy-Specific Dynamic Filter Hook
 * Dynamically computes all filter options directly from the live vacancies array.
 * When data is loaded or updated, all dropdowns immediately update with only
 * the values present in the current table data.
 */
export const useVacancyFilterOptions = (vacancies = []) => {
  return useMemo(() => {
    const list = Array.isArray(vacancies) ? vacancies : [];

    return {
      profiles: extractDynamicOptions(list, "profile"),
      companyTypes: extractDynamicOptions(list, "companyType"),
      companies: extractDynamicOptions(list, "companyName"),
      recruiters: extractDynamicOptions(list, "recruiterName"),
      categories: extractDynamicOptions(list, "category"),
      eligibilities: extractDynamicOptions(list, "freshersOrExperienced"),
      locations: extractDynamicOptions(list, "location"),
      workModes: Array.from(
        new Set(
          extractDynamicOptions(list, "workMode")
            .flatMap((val) => String(val).split(","))
            .map((part) => part.trim())
            .filter(Boolean),
        ),
      ).sort((a, b) => a.localeCompare(b)),
    };
  }, [vacancies]);
};

/**
 * Fallback static options (used if data is initially loading or empty)
 */
export const VACANCY_PROFILE_OPTIONS = [
  "Backend Developer",
  "Business Development Executive",
  "Content Strategist",
  "Data Analyst",
  "DevOps Engineer",
  "Frontend Developer",
  "HR Executive",
  "Project Manager",
  "UI/UX Designer",
];

export const COMPANY_TYPE_OPTIONS = [
  "MNC",
  "Mid-size Company",
  "Small Business",
  "Startup",
];

export const COMPANY_OPTIONS = [
  "Apex Fintech",
  "Aster Digital",
  "BrightPixel Labs",
  "CloudNova Systems",
  "EduSphere",
  "GreenLoop Mobility",
  "HDFC Bank",
  "Infosys",
  "Northstar Learning",
  "OmniCloud Tech",
  "PixelCraft Studio",
  "Tech Mahindra",
  "Zensar Technologies",
];

export const RECRUITER_OPTIONS = [
  "Aman Verma",
  "Ananya Das",
  "Arjun Reddy",
  "Dev Malhotra",
  "Karan Mehta",
  "Kavita Sen",
  "Meera Joshi",
  "Neha Kapoor",
  "Pooja Nair",
  "Rahul Iyer",
  "Riya Sharma",
  "Rohan Gupta",
  "Siddharth Rao",
];

export const VACANCY_CATEGORY_OPTIONS = [
  "Job",
  "Internship",
  "Premium Opportunity",
];

export const EXPERIENCE_ELIGIBILITY_OPTIONS = [
  "Freshers can apply",
  "Only experienced",
];

export const LOCATION_OPTIONS = [
  "Bengaluru",
  "Bhopal",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Jaipur",
  "Mumbai",
  "Noida",
  "Pune",
  "Remote",
];

export const WORK_MODE_OPTIONS = [
  "Hybrid",
  "On-site",
  "Remote",
];

export default useVacancyFilterOptions;
