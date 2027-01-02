# Recruiter Module — Backend Reference

This document describes the recruiter backend module: its HTTP surface, request validation, business rules, persistence, and the other modules it depends on. It reflects the code in `Backend/src/modules/recruiter` and the routes mounted in `Backend/src/app.js`.

## 1. Overview

The recruiter module owns the recruiter lifecycle: registration, profile, company association, monthly posting quota, paid-posting payments via Razorpay, dashboard statistics, shortlist/selected candidate lists, and support tickets. Job and internship creation itself lives in the `job` and `internship` modules; this module supplies the identity, eligibility, quota, and Managed Hiring rules those flows call into.

```mermaid
flowchart LR
    Client["Recruiter portal"]
    App["Express app<br/>/api/v1/recruiter"]
    MW["Middleware<br/>authMiddleware → requireRecruiter → validate(zod)"]
    Ctrl["Controllers"]
    Svc["Services<br/>signup · profile · payment · ticket · dashboard · managed hiring"]
    Repo["Repositories"]
    DB[("MongoDB<br/>Recruiter · Ticket")]
    Ext["Auth User · Company · Pricing · Job · Internship · Application · Payment · Redis OTP · Razorpay · notifications"]

    Client --> App --> MW --> Ctrl --> Svc --> Repo --> DB
    Svc --> Ext
```

**Mount point:** `app.use("/api/v1/recruiter", recruiterRouter)` in `src/app.js`.

**Layer path:** `routes → controllers → services → repositories → Mongoose models`. Controllers only unwrap `req`, call one service, and wrap the result in `ApiResponse`. A few endpoints (plans, quota) read models directly inside the controller.

**Response envelope:** every endpoint returns `{ success: true, statusCode, message, data }` from `src/utils/apiResponse.util.js`. Errors are thrown as `ApiError` and handled by `asyncHandler`.

## 2. Module layout

```text
src/modules/recruiter/
├── index.js                       # module entry point (exports the router)
├── routes/recruiter.routes.js     # all /api/v1/recruiter endpoints + Swagger annotations
├── controllers/
│   ├── recruiter.controller.js    # signup, profile, dashboard, plans, quota, tickets
│   └── recruiterPayment.controller.js
├── services/
│   ├── signup.service.js          # OTP check, user + profile creation, company seeding
│   ├── profile.service.js         # profile read/update, company association
│   ├── recruiterPayment.service.js# quotes, Razorpay order, verification, upgrade
│   ├── ticket.service.js          # support ticket orchestration
│   ├── dashboard.service.js       # dashboard aggregates
│   ├── managedHiringLimits.service.js  # managed-account detection and posting limits
│   ├── managedSync.service.js     # seeding/sync of managed HR accounts and opportunities
│   ├── deletedOpportunities.service.js # deleted-post counters used by dashboard and quota
│   └── recruiter.service.js       # empty placeholder
├── repositories/
│   ├── recruiter.repository.js    # recruiter profile CRUD
│   ├── dashboard.repository.js    # dashboard counts
│   └── ticket.repository.js       # ticket create/list/find/stats
├── models/
│   ├── recruiter.model.js
│   └── ticket.model.js
├── validations/
│   ├── signup.valdiation.js       # filename typo is intentional/current
│   ├── profile.validation.js
│   └── ticket.validation.js
├── helper/profileCompletion.helper.js  # single source of truth for posting eligibility
├── permissions/recruiter.permissions.js # requireRecruiter
└── events/recruiter.events.js     # empty placeholder
```

## 3. Authentication and authorization

| Layer | Behavior |
| --- | --- |
| `authMiddleware` | Verifies the bearer token and populates `req.user` (`id`, `email`, `role`). |
| `requireRecruiter` | Allows only `ROLES.RECRUITER`; otherwise `403 "Only recruiters can access this resource."` |
| `validate(schema)` | Zod validation of body; failures are normalized by `src/middlewares/validate.middleware.js`. |

Only `POST /signup` is public. Every other route uses both `authMiddleware` and `requireRecruiter`. Ownership checks beyond the role check are done inside services (payment compares the opportunity's `recruiterId`, tickets are scoped by the caller's recruiter profile).

## 4. Endpoint reference

All paths below are relative to `/api/v1/recruiter`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/signup` | public | Create or resume an unverified recruiter signup and send a registration OTP |
| GET | `/profile` | recruiter | Get profile with completion, eligibility, and managed flags |
| PATCH | `/profile` | recruiter | Update profile fields and company association |
| GET | `/dashboard/stats` | recruiter | Listing, application, and deleted-post counters |
| GET | `/plans` | recruiter | Available plans (managed or Free/Starter) |
| GET | `/quota` | recruiter | Monthly free-post quota and usage |
| GET | `/payment/quote` | recruiter | Price quote for a pending opportunity |
| POST | `/payment/order` | recruiter | Create a Razorpay order for a pending opportunity |
| POST | `/payment/verify` | recruiter | Verify payment and publish/submit the opportunity |
| GET | `/company-info` | recruiter | Get the recruiter's company document |
| POST | `/company-info` | recruiter | Create a company document |
| PATCH | `/company-info` | recruiter | Update the recruiter's company document |
| GET | `/shortlisted` | recruiter | Shortlisted applications (status `SHORTLISTED`) |
| GET | `/selected` | recruiter | Selected applications (status `ACCEPTED`) |
| POST | `/tickets` | recruiter | Raise a support ticket |
| GET | `/tickets` | recruiter | List tickets (search, status, pagination) |
| GET | `/tickets/stats` | recruiter | Ticket counts by status |
| GET | `/tickets/:ticketNumber` | recruiter | Get one ticket by its public ticket number |

Inline OpenAPI/Swagger annotations for the main routes and schemas live in `routes/recruiter.routes.js`.

## 5. Registration

### `POST /signup`

Request (`recruiterSignupSchema`, Zod):

| Field | Rules |
| --- | --- |
| `firstName`, `lastName` | 2–50 chars, trimmed |
| `companyName` | 2–100 chars, trimmed, required |
| `companyId` | optional; empty string → `undefined`; must be a valid ObjectId |
| `email` | valid email, lowercased; must be a corporate/work address |
| `password` | min 8 chars |
| `confirmPassword` | must equal `password` |

Personal-domain providers blocked by the schema: `@yahoo.com`, `@hotmail.com`, `@outlook.com`, `@live.com`, `@aol.com`, `@icloud.com`, `@mail.com`, `@protonmail.com`, `@zoho.com`. Gmail is currently allowed for testing (see "Known caveats").

Flow in `signup.service.js`:

1. Normalize the email. Reject verified accounts and existing non-recruiter accounts with `409`; an unverified recruiter can retry signup and request another OTP.
2. If `companyId` is provided, validate the ObjectId and require a company with `verificationStatus === VERIFIED`; pending, rejected, and other statuses are rejected with `400`, missing company with `404`.
3. Create a `User` with `role: "recruiter"` and `isEmailVerified: false`, then create its `Recruiter` profile. `companyName` comes from the selected verified company when `companyId` is used.
4. When no company was selected but a `companyName` was supplied, auto-create (best effort) a `Company` with `verificationStatus: PENDING`, `showOnWebsite: false`, and `createdByModel: "Recruiter"`, matching an existing company by normalized name first. The recruiter is then linked to it.
5. Send a `REGISTER` OTP. The recruiter-specific email template at `src/templates/emails/recruiter-registration-otp.template.js` includes the recruiter's first name, company name, and generated OTP; resends through `/auth/send-otp` use the same recruiter profile data. The OTP is valid for 10 minutes.
6. Create a welcome notification (`source: "recruiter-signup"`).
7. Return `{ user: { id, email, role, isEmailVerified, isActive }, recruiter }` with HTTP `201`. Email verification is completed separately through the OTP verification endpoint.

## 6. Profile and company

### `GET /profile`

`profile.service.js` loads the recruiter by `req.user.id`, loads the linked company, and computes posting eligibility via `helper/profileCompletion.helper.js`. The response adds:

- `profileCompletion` — `{ completed, percentage, incomplete[] }` over 8 fields: first name, last name, company name, personal email, contact number, WhatsApp number, designation, work location.
- `companyCompletion` — same shape over 7 fields: organization name, official email, contact number, industry, company size, headquarters location, full company address.
- `canPostOpportunities` — `true` only when both profiles are complete.

The controller additionally sets, for Managed Hiring accounts: `isManagedHiring`, `isManagedHiringHr`, `isAdminManaged`, and `portalMode: "managed_hiring"`.

### `PATCH /profile`

`updateRecruiterProfileSchema` accepts optional trimmed `firstName`, `lastName`, `companyName`, `companyId`, `companyEmail`, `personalEmail`, `contactNumber`/`contactNo`, `whatsappNumber`/`whatsappNo`, `linkedinUrl`/`linkedInUrl`, `designation`, `employeeId`, `workLocation`, `governmentIdType`/`idProofType`, `idNumber`, `joiningDate` (coerced to `Date`). Empty strings are treated as absent.

Service behavior:

- Accepts legacy aliases and normalizes them to the canonical field names.
- Sets `profileCompleted: true` initially, then recomputes it from the merged profile using `calculateRecruiterCompletion`.
- `companyId`: valid ObjectId required, company must exist and be `VERIFIED`; on success also copies `organizationName` into `companyName`. `companyId: null` clears the link.
- When `companyId` is absent but `companyName` is present, it finds or auto-creates a `PENDING` company and links it (same best-effort behavior as signup).
- Missing recruiter profile → `404`.

### `GET|POST|PATCH /company-info`

These routes delegate to the `company` module (`getMyCompanyController`, `createCompanyController`, `updateMyCompanyController`), with `validateCreateCompany` / `validateUpdateCompany` from `company/validations/company.validation.js`. The recruiter is identified from the authenticated user; company verification state is admin-controlled.

## 7. Posting eligibility, plans, and quota

### Posting eligibility

`helper/profileCompletion.helper.js` is the single source of truth used by posting flows. `getPostingEligibility(recruiter, company)` returns `canPost`, both completion objects, and `reasons[]` of type `RECRUITER_PROFILE_INCOMPLETE` or `COMPANY_PROFILE_INCOMPLETE`. `assertCanPostOpportunity` throws `400` with the combined messages when either profile is incomplete.

### Managed Hiring rules

`services/managedHiringLimits.service.js`:

- `isManagedHiringRecruiter(recruiter, email)` returns true when `isManagedHiringHr`, `isAdminManaged`, or a non-empty `managedHiringHrId` is set, or when the email matches a legacy allow-list (`recruiter@hireshala.com`, `rishab@hireshala.com`, `offers-demo-recruiter@hireshala.com`). New accounts must use the DB flags.
- `enforceManagedHiringHrAccess(recruiter, email)` is called by job/internship creation. It rejects `accountStatus === "rejected"` with `403`, rejects an expired `portalExpiry` with `403`, and rejects a new post when published jobs + internships reach `jobPostingLimit` (default 25) with `400`.

### `GET /plans`

- Managed Hiring recruiters receive one `managed` plan: price 0, `billingPeriod: "unlimited"`, unlimited posts/visibility/applications.
- Everyone else receives `free` and `starter` plans built from the admin-managed pricing documents `FREE_JOB_POST` and `PAID_JOB_POST`. Defaults when pricing is absent: 5 posts/month, 30-day visibility, 50 applications/post, starter price ₹2,999 per post.

### `GET /quota`

- Resolves the recruiter, then counts jobs and internships created in the current calendar month where `plan !== PREMIUM`, `isPaid !== true`, and `status` is not `PENDING_PAYMENT` or `DRAFT`.
- Adds deletions recorded this month from `recruiter.deletedOpportunities` (`services/deletedOpportunities.service.js`).
- Managed Hiring response: `{ isAdminManaged: true, unlimited: true, total: null, used, remaining: null, appsPerPost: "unlimited", month, year }`.
- Standard response: `{ total, used: min(total, usedCount), remaining: max(0, total - usedCount), appsPerPost, paidPrice, premiumPrice, month, year }`. `month` is zero-based; prices are formatted as `₹<en-IN number>`.
- Defaults when pricing is missing: total 5, appsPerPost 50, paid/premium price ₹2,999.

`deletedOpportunities` entries are appended by `recordDeletedOpportunity` when a recruiter deletes a job or internship; the same list feeds `GET /dashboard/stats`.

## 8. Paid posting (Razorpay)

All three endpoints require the caller to own the opportunity. `resolveOpportunity` loads the recruiter by `req.user.id`, loads a `Job` or `Internship` based on `opportunityType` (contains `"job"` → job, otherwise internship), returns `404` if either is missing, and `403` if `opportunity.recruiterId` differs from the recruiter profile id.

### `GET /payment/quote`

Query: `opportunityId` (required), `opportunityType` (optional, defaults to job).

Response data: `{ opportunityId, opportunityType: "JOB"|"INTERNSHIP", title, amount, currency, alreadyPaid, status }`. The amount comes from admin pricing, never a hardcoded client value.

### `POST /payment/order`

Body: `opportunityId` (required), `opportunityType`. Rejects already-paid opportunities with `400`. Calls `paymentService.createPaymentOrder` with `moduleType: PAYMENT_MODULES.RECRUITER_POSTING` and `referenceId: opportunityId`.

Response data: `{ id, amount, amountInRupees, currency, keyId, opportunityId, opportunityType }`.

### `POST /payment/verify`

Body: `opportunityId`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` (all required), `opportunityType`. Missing fields → `400 "Missing required payment verification details."`

`paymentService.verifyPayment` validates the signature. On success the opportunity is updated:

- `plan = "PREMIUM"`, `postingPlan = "PREMIUM"`, `isPaid = true`, `paymentId = <payment record id>`, `isActive = true`.
- Managed Hiring accounts: `status = PUBLISHED`, `publishedAt = now`.
- Other accounts: `status = UNDER_REVIEW`, `publishedAt = null`.

Response data: `{ success: true, message, opportunityId, status, plan, isPaid }`.

**Pricing lookup (`getStarterFee`):** reads active `PAID_JOB_POST` or `JOB_POSTING` pricing, falls back to the same keys regardless of `isActive`, and throws `503` with code `PRICING_UNAVAILABLE` or `PRICING_NOT_CONFIGURED` when no positive numeric price exists.

## 9. Dashboard and candidate lists

### `GET /dashboard/stats`

Returns:

| Key | Definition |
| --- | --- |
| `totalListings` | count of jobs + internships owned by the recruiter |
| `activeJobs` | jobs with status `PUBLISHED` |
| `activeInternships` | internships with `PUBLISHED` and `isActive: true` |
| `activeOpportunities` | `activeJobs + activeInternships` |
| `totalApplications` | applications referencing any of the recruiter's job/internship ids |
| `shortlisted` | applications with status `SHORTLISTED` |
| `selected` | applications with status `SELECTED`, `ACCEPTED`, `JOINING_PENDING`, `OFFER_ACCEPTED`, or `JOINED` |
| `underReview` | applications with status `UNDER_REVIEW` |
| `deletedOpportunities` | length of `recruiter.deletedOpportunities` |

A recruiter with no profile document gets an all-zero object instead of a `404`.

### `GET /shortlisted` and `/selected`

Both delegate to `applicationService.getRecruiterJobApplications`, which resolves the recruiter document from the user id, collects owned job and internship ids, and applies the filters. Query parameters: `applicationType` (or `type`), `page` (default 1), `limit` (default 100), `search`, `jobId` (or `job`, with `"All"` ignored). `shortlisted` forces status `SHORTLISTED`; `selected` forces status `ACCEPTED`.

## 10. Support tickets

### `POST /tickets`

`createTicketSchema` requires `category`, `subject` (3–150 chars), and either `description` or `message` (5–2000 chars). Categories are normalized to upper snake case and must be one of:

`JOB_POSTING`, `CANDIDATE_APPLICATIONS`, `CANDIDATE_SCREENING`, `PROFILE_VERIFICATION`, `ACCOUNT_LOGIN`, `PAYMENT_BILLING`, `OTHER`.

The schema copies the chosen description/message into both fields. `ticket.service.js` resolves the recruiter (`404` when absent), then `ticket.repository.js` generates a public number `TKT-<last 6 digits of epoch ms>-<3 random digits>`, retries up to 3 times on duplicate-key errors, and writes an initial `activityLogs` entry `{ action: "TICKET_CREATED", performedBy, performedByRole: "RECRUITER" }`.

### `GET /tickets`

Query: `search`, `status`, `page` (default 1), `limit` (default 10, clamped to 1–100). Search is a case-insensitive regex over `ticketNumber`, `subject`, and `category` with regex metacharacters escaped. Only `OPEN`, `PENDING`, `RESOLVED`, `CLOSED` are honored as status filters; other values are ignored. Results are sorted by `createdAt` descending. Response data: `{ tickets, pagination: { total, page, limit, totalPages } }`.

If the caller has no recruiter profile, the service returns an empty list with zeroed pagination rather than an error.

### `GET /tickets/stats`

Returns `{ total, open, resolved, pending }`. No recruiter profile → all zeros.

### `GET /tickets/:ticketNumber`

Validates the number against `/^TKT-\d{6}-\d{3}$/`, validates the recruiter id as an ObjectId, and queries by `(ticketNumber, recruiterId)` so one recruiter cannot read another's ticket. Missing ticket → `404 "Ticket not found"`.

### Ticket model

`Ticket` fields: `recruiterId`, unique `ticketNumber`, `category`, `subject`, `description`, `message`, `status` (`OPEN`/`PENDING`/`RESOLVED`/`CLOSED`, default `OPEN`), `activityLogs[]` (action, performer, performer role), `replies[]` (sender, sender role, message, createdAt), and `lastUpdatedBy`. Admin-side replies and status changes are handled outside this module.

## 11. Persistence and cross-module dependencies

| Concern | Owner |
| --- | --- |
| Recruiter identity and profile | `recruiter/models/recruiter.model.js`, `repositories/recruiter.repository.js` |
| Support ticket persistence | `recruiter/models/ticket.model.js`, `repositories/ticket.repository.js` |
| Auth user, role, verified OTP | `auth/models/user.model.js`, Redis OTP utilities (`otp.constant.js`, `otpRedis.util.js`) |
| Company verification | `company` module (model, service `normalizeCompanyName`, controllers) |
| Plan/quota/payment pricing | `admin/content-management/models/pricing-model.model.js` |
| Jobs, internships, application counts | `job`, `internship`, `application` modules |
| Razorpay orders and verification | `payment` module (`paymentService`, `paymentRepository`, payment model enums) |
| Welcome notification | `notification` module |
| Managed HR seeding and sync | `recruiter/services/managedSync.service.js` (`seedManagedHrAccounts`, `syncManagedOpportunities`) |

Notable `Recruiter` fields: `userId` (unique, indexed), names, `companyId`, `companyName`, legacy aliases (`contactNo`, `whatsappNo`, `linkedInUrl`, `idProofType`), Managed Hiring flags (`isAdminManaged`, `isManagedHiringHr`, `managedHiringHrId`, `jobPostingLimit`, `portalExpiry`, `manager`), `accountStatus` (`under_review`/`approved`/`rejected`/`on_hold`), `isCompanyVerified`, `profileCompleted`, and `deletedOpportunities[]`.

## 12. Error reference

| Status | Typical causes |
| --- | --- |
| 400 | Zod validation failure, unverified OTP (`EMAIL_NOT_VERIFIED`), unverified/pending company, invalid ObjectId, mismatched passwords, already-paid opportunity, profile incomplete, posting limit reached, invalid ticket number |
| 403 | Non-recruiter role, opportunity owned by another recruiter, disabled/expired Managed Hiring access |
| 404 | Recruiter profile not found, company not found, job/internship not found, ticket not found |
| 409 | Email already registered, duplicate ticket number (retried internally) |
| 500 | Unexpected repository/model errors; ticket-number validation currently throws a plain `Error` and surfaces as a generic server error |
| 503 | `PRICING_UNAVAILABLE` / `PRICING_NOT_CONFIGURED` in the payment quote/order flow |

## 13. Known caveats and maintenance notes

- `controllers/recruiter.controller.js` logs the full request body, including the password, in `signupRecruiter` before calling the service. Remove that log before production use.
- `validations/signup.valdiation.js` is misspelled in its filename; imports must match it exactly.
- Gmail is intentionally allowed in signup validation with a `TODO` to remove it before production.
- Profile update accepts legacy field aliases (`contactNo`, `whatsappNo`, `linkedInUrl`, `idProofType`) for older records; keep them when changing completion rules.
- `services/recruiter.service.js` and `events/recruiter.events.js` are empty placeholders.
- Company auto-creation on signup and profile update is wrapped in `try/catch` and logs failures; the recruiter is still created even if that step fails.
- `month` in `/quota` is zero-based (JavaScript `Date#getMonth()`), so January is `0`.
- Candidate-list controllers pass `req.user.id` as `recruiterId`; the application service resolves the recruiter document from either a user id or profile id before querying.
