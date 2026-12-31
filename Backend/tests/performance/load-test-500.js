import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";
import { AUTH_EMAIL, AUTH_PASSWORD, BASE_URL, SUMMARY_TREND_STATS, THRESHOLDS_50_VU } from "./config.js";

const SIMULATE_DISTINCT_IPS = __ENV.K6_SIMULATE_IPS === "true";

export const options = {
  stages: [
    { duration: "20s", target: 100 },
    { duration: "20s", target: 250 },
    { duration: "30s", target: 500 },
    { duration: "2m", target: 500 },
    { duration: "20s", target: 0 },
  ],
  thresholds: THRESHOLDS_50_VU,
  summaryTrendStats: SUMMARY_TREND_STATS,
  noConnectionReuse: false,
  userAgent: "HireShala-k6-LoadTest-500/1.0",
};

const status2xx = new Counter("http_status_2xx");
const status429 = new Counter("http_status_429");
const status4xxOther = new Counter("http_status_4xx_other");
const status5xx = new Counter("http_status_5xx");
const timeoutCount = new Counter("http_timeouts");

function recordStatus(res) {
  if (!res || res.status === 0) {
    timeoutCount.add(1);
    return;
  }
  if (res.status >= 200 && res.status < 300) {
    status2xx.add(1);
  } else if (res.status === 429) {
    status429.add(1);
  } else if (res.status >= 400 && res.status < 500) {
    status4xxOther.add(1);
  } else if (res.status >= 500) {
    status5xx.add(1);
  }
}

function vuHeaders(extra = {}) {
  if (!SIMULATE_DISTINCT_IPS) return extra;
  const thirdOctet = Math.floor((__VU - 1) / 250) + 1;
  const fourthOctet = ((__VU - 1) % 250) + 2;
  return {
    ...extra,
    "X-Forwarded-For": `10.99.${thirdOctet}.${fourthOctet}`,
  };
}

export function setup() {
  const healthRes = http.get(`${BASE_URL}/`, {
    tags: { endpoint: "setup_health" },
    timeout: "10s",
  });
  if (healthRes.status !== 200) {
    throw new Error(`Backend health check failed at ${BASE_URL}/ (status ${healthRes.status})`);
  }

  let sampleJobId = "";
  const jobsRes = http.get(`${BASE_URL}/api/v1/jobs?page=1&limit=3`, {
    tags: { endpoint: "setup_jobs" },
    timeout: "10s",
  });
  if (jobsRes.status === 200) {
    try {
      const parsed = jobsRes.json();
      const firstJob = parsed?.data?.jobs?.[0] || parsed?.jobs?.[0];
      if (firstJob?._id) {
        sampleJobId = String(firstJob._id);
      }
    } catch {
      // Ignore parse errors; detail check will be skipped.
    }
  }

  let accessToken = "";
  if (AUTH_EMAIL && AUTH_PASSWORD) {
    const loginRes = http.post(
      `${BASE_URL}/api/v1/auth/login`,
      JSON.stringify({ email: AUTH_EMAIL, password: AUTH_PASSWORD }),
      {
        headers: { "Content-Type": "application/json" },
        tags: { endpoint: "setup_login" },
        timeout: "10s",
      }
    );
    if (loginRes.status === 200) {
      try {
        const body = loginRes.json();
        accessToken = body?.data?.accessToken || body?.accessToken || "";
      } catch {
        accessToken = "";
      }
      if (!accessToken && loginRes.cookies?.accessToken?.[0]?.value) {
        accessToken = loginRes.cookies.accessToken[0].value;
      }
    }
  }

  return { sampleJobId, accessToken };
}

export default function (data) {
  const requests = [
    { name: "health", url: `${BASE_URL}/` },
    { name: "jobs_list", url: `${BASE_URL}/api/v1/jobs?page=1&limit=10` },
    { name: "jobs_filters", url: `${BASE_URL}/api/v1/jobs/filters` },
    { name: "internships_list", url: `${BASE_URL}/api/v1/internship?page=1&limit=10` },
    { name: "company_logos", url: `${BASE_URL}/api/v1/companies/website-logos` },
  ];

  if (data?.sampleJobId) {
    requests.push({ name: "job_detail", url: `${BASE_URL}/api/v1/jobs/${data.sampleJobId}` });
  }

  const target = requests[(__ITER + __VU) % requests.length];
  const res = http.get(target.url, {
    headers: vuHeaders(),
    tags: { endpoint: target.name },
    timeout: "10s",
  });
  recordStatus(res);
  check(res, {
    [`${target.name} status is 200`]: (r) => r.status === 200,
  });

  if (data?.accessToken && (__ITER + __VU) % 3 === 0) {
    const meRes = http.get(`${BASE_URL}/api/v1/auth/me`, {
      headers: vuHeaders({ Authorization: `Bearer ${data.accessToken}` }),
      tags: { endpoint: "auth_me" },
      timeout: "10s",
    });
    recordStatus(meRes);
    check(meRes, {
      "auth_me status is 200": (r) => r.status === 200,
    });
  }

  sleep(1 + Math.random() * 2);
}
