export const BASE_URL = (__ENV.K6_BASE_URL || "http://127.0.0.1:5000").replace(/\/+$/, "");

export const AUTH_EMAIL = __ENV.K6_TEST_EMAIL || "";
export const AUTH_PASSWORD = __ENV.K6_TEST_PASSWORD || "";

export const STAGES_50_VU = [
  { duration: "15s", target: 10 },
  { duration: "15s", target: 25 },
  { duration: "30s", target: 50 },
  { duration: "2m", target: 50 },
  { duration: "15s", target: 0 },
];

export const THRESHOLDS_50_VU = {
  http_req_failed: ["rate<0.01"],
  "http_req_duration{endpoint:health}": ["p(95)<500"],
  "http_req_duration{endpoint:jobs_list}": ["p(95)<500"],
  "http_req_duration{endpoint:jobs_filters}": ["p(95)<500"],
  "http_req_duration{endpoint:internships_list}": ["p(95)<500"],
  "http_req_duration{endpoint:company_logos}": ["p(95)<500"],
  "http_req_duration{endpoint:job_detail}": ["p(95)<500"],
  "http_req_duration{endpoint:auth_me}": ["p(95)<500"],
};

export const SUMMARY_TREND_STATS = ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"];
