# HireShala Backend Performance Testing (`k6`)

Isolated Grafana `k6` load-testing suite for establishing a 50-VU local baseline without modifying production configuration, business logic, or security middleware.

## Files

- `config.js` — Base URL, VU ramp stages, thresholds, and optional test account env vars.
- `load-test-50.js` — 50-VU ramp-up / 2-minute steady-state / ramp-down read-only workload.

## Stages (`load-test-50.js`)

| Stage | Duration | Target VUs |
|---|---|---|
| Warm-up | `15s` | `10` |
| Ramp 1 | `15s` | `25` |
| Ramp 2 | `30s` | `50` |
| Steady state | `2m` | `50` |
| Ramp-down | `15s` | `0` |

Total test duration: `3m 15s`.

## Endpoints Covered (Safe Read-Only)

- `GET /` (health check)
- `GET /api/v1/jobs?page=1&limit=10`
- `GET /api/v1/jobs/filters`
- `GET /api/v1/jobs/:id` (discovered dynamically in `setup()`)
- `GET /api/v1/internship?page=1&limit=10`
- `GET /api/v1/companies/website-logos`
- `GET /api/v1/auth/me` (when `K6_TEST_EMAIL` and `K6_TEST_PASSWORD` are supplied; `setup()` logs in once and reuses the token)

## Rate-Limit Note

The backend enforces `globalApiRateLimiter` (`600` requests / `15m` per IP on `/api/*` in `src/middlewares/rateLimiter.middleware.js`) and `publicReadRateLimiter` (`120` requests / `60s` per IP + `baseUrl`). Running 50 VUs from a single local IP will legitimately trigger HTTP `429` responses on `/api/*` routes once those per-IP quotas are reached.

## Running Locally (PowerShell)

1. Start the local backend (`npm start` on `http://127.0.0.1:5000`).
2. Run k6 (public read-only endpoints):

```powershell
cd "d:\WyreFlow Technologies\HireShala-Backend\Backend"
& "C:\Program Files\k6\k6.exe" run --summary-export tests/performance/summary-50.json tests/performance/load-test-50.js
```

3. Optional — include authenticated `GET /api/v1/auth/me` using a dedicated local test account:

```powershell
$env:K6_TEST_EMAIL = "<local-test-email>"
$env:K6_TEST_PASSWORD = "<local-test-password>"
& "C:\Program Files\k6\k6.exe" run --summary-export tests/performance/summary-50.json tests/performance/load-test-50.js
```
