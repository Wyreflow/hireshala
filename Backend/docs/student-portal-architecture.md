# HireShala Student Portal Architecture

This document maps the student portal from its navigation and page routes through the frontend API client, backend modules, persistence, and external services. The expandable sections below include the menu dropdowns and feature-level request paths.

## System overview

```mermaid
flowchart LR
    User[Student / candidate]
    subgraph FE[Frontend: React + Vite]
        App[App.jsx]
        StudentRoute[StudentPortalRoute.jsx]
        Guard[ProtectedRoute<br/>candidate / student role]
        Layout[CandidateLayout]
        Nav[Sidebar, profile menu,<br/>notification drawer, page filters]
        Pages[Dashboard · Profile · Jobs · Internships<br/>Applications · Career Support · Premium]
        Services[Feature service modules]
        Client[PrivateApi<br/>Axios · Bearer token · cookies<br/>silent access-token refresh]
        App --> StudentRoute --> Guard --> Layout
        Layout --> Nav --> Pages --> Services --> Client
    end

    subgraph BE[Backend: Express]
        Http[HTTP middleware<br/>CORS · Helmet · compression · parsers<br/>cookie protection · logging]
        Auth[Auth middleware<br/>JWT and role / permission checks]
        Routes[Versioned API routes<br/>/api/v1/*]
        Layers[Feature layers<br/>routes → controller → service → repository]
        Http --> Auth --> Routes --> Layers
    end

    Mongo[(MongoDB / Mongoose)]
    Redis[(Redis<br/>OTP and refresh-token support)]
    Cloud[Cloudinary<br/>resume and file uploads]
    Razorpay[Razorpay<br/>payment orders / verification]
    Mail[SMTP email]
    Notify[Notification records / workers]

    User --> App
    Client -->|HTTPS JSON + credentials| Http
    Layers <--> Mongo
    Auth <--> Redis
    Layers --> Cloud
    Layers --> Razorpay
    Layers --> Mail
    Layers --> Notify
    Notify --> Mongo
```

**Request path:** a student route renders inside the protected candidate layout. Feature services call `PrivateApi`, which attaches the access token and sends cookies. Express applies shared middleware, authenticates protected routes, and dispatches to the relevant module. Services and repositories read or update MongoDB and call external providers when the feature needs them.

## Expandable portal architecture

<details>
<summary><strong>1. Student sidebar, dropdowns, and header menus</strong></summary>

The menu is implemented in the frontend. The main sidebar items are links; **Premium Program** is the expandable sidebar dropdown. The header has a profile dropdown and separate notification and support drawers.

```text
Student sidebar
├── Dashboard                         /student/dashboard
├── Internships                       /student/opportunities/internships
├── Job Openings                      /student/opportunities/job-openings
├── Premium Opportunities             /student/premium-opportunities
├── Career Support                    /student/career-support
├── Applications                      /student/applications
├── Premium Program  [dropdown]
│   ├── Internship Program            /student/go-premium/internship-program
│   │   └── Enrolled view             /student/go-premium/internship-program/enrolled
│   └── Corporate Launchpad           /student/go-premium/corporate-launchpad
├── Settings                          /student/settings
└── Student ID                        local display / copy action

Header controls
├── Profile menu  [dropdown]
│   ├── Dashboard                      /student/dashboard
│   ├── Your Profile                   /student/profile
│   ├── Settings                       /candidate/settings (legacy route)
│   └── Contact Us                     opens support dialog
├── Search                            search query in URL parameters
├── Notifications                     opens notification drawer
└── Logout                            confirmation dialog, then sign-out
```

The router also supports canonical job and internship browse/apply routes and older URLs that redirect to the canonical routes. The sidebar items above reflect the current `PostLoginSidebar` navigation, not every route alias.

</details>

<details>
<summary><strong>2. Frontend entry, route protection, and page groups</strong></summary>

```mermaid
flowchart TD
    Main[main.jsx<br/>React root · BrowserRouter · Google OAuth provider]
    Main --> App[App.jsx<br/>lazy-loaded portal route modules]
    App --> Student[/student/* route/]
    Student --> AuthGuard{Token valid and role is<br/>candidate or student?}
    AuthGuard -->|No| Login[Candidate login redirect]
    AuthGuard -->|Yes| CandidateLayout[CandidateLayout<br/>header + sidebar + Outlet]
    CandidateLayout --> Dash[Dashboard]
    CandidateLayout --> Explore[Job and internship browse/detail/apply]
    CandidateLayout --> Apps[Applications list and detail]
    CandidateLayout --> Profile[Profile and settings]
    CandidateLayout --> Support[Career Support and dashboard]
    CandidateLayout --> Premium[Premium opportunities / programs]
    CandidateLayout --> Notify[Notifications]
```

`App.jsx` lazy-loads the student portal router. `StudentPortalRoute.jsx` places student routes under `ProtectedRoute` with the `candidate` and `student` role allowlist, then renders child pages through `CandidateLayout`.

### Frontend browser routes

These are React Router URLs handled by `StudentPortalRoute.jsx`, not HTTP API routes. The table lists the canonical page routes and groups compatibility redirects separately.

| Student page | Frontend URL pattern(s) |
| --- | --- |
| Portal landing and dashboard | `/student` → redirects to `/student/dashboard`; `/student/dashboard` |
| Job browse, detail, apply | `/student/opportunities/job`; `/student/opportunities/job/:id`; `/student/opportunities/job/:id/apply`; `/student/opportunities/job/apply`; `/student/opportunities/job/apply/:id` |
| Internship browse, detail, apply | `/student/opportunities/internship`; `/student/opportunities/internship/:id`; `/student/opportunities/internship/:id/apply`; `/student/opportunities/internship/apply`; `/student/opportunities/internship/apply/:id` |
| Managed premium opportunity browse and apply | `/student/premium-opportunities`; `/student/premium-opportunities/:id`; `/student/premium-opportunities/:type/:id`; job/internship `/apply` routes under `/student/premium-opportunities/` |
| Applications | `/student/applications`; `/student/applications/:id` |
| Profile, notifications, settings | `/student/profile`; `/student/notifications`; `/student/settings` |
| Career Support | `/student/career-support`; `/student/career-support/dashboard`; `/student/career-support/enrolled` and `/booking` redirect to the dashboard |
| Premium Internship Program | `/student/internship-program`; `/student/internship-program/enrolled`; `/student/premium/internship-program/apply` |
| Corporate Launchpad | `/student/corporate-launchpad` |
| Compatibility URLs | Older `/student/opportunities/internships/*`, `/student/opportunities/job-openings/*`, `/student/opportunities/explore-opprtunity/*`, and `/student/opportunities/explore-job/*` URLs redirect to canonical browse/apply routes. `/student/go-premium/*` aliases redirect to the program routes. |
| Fallback | Unknown `/student/*` paths redirect to `/student/dashboard`. |

All these pages are nested under `ProtectedRoute` with allowed roles `candidate` and `student`, then rendered inside `CandidateLayout`. The profile menu's `/candidate/settings` entry is a legacy URL handled outside the canonical `/student/settings` route.

### Frontend page-to-API map

The frontend API client base is `VITE_BASE_URL` (default `http://localhost:5000/api/v1`). The paths below are appended to that base; `PrivateApi` is used for protected actions and the public `API` client is used for public browse/signup calls. Both clients share the configured base URL.

| Frontend page or action | Backend API endpoint(s) called |
| --- | --- |
| Candidate sign-up / sign-in (outside protected `/student/*`) | `POST /candidate/signup`; `POST /auth/login` or `/auth/google`; OTP flows use `POST /auth/send-otp` and `/auth/verify-otp`. Registration OTP emails use `src/templates/emails/student-registration-otp.template.js` with the candidate profile name and shared registration email layout. |
| Dashboard | `GET /candidate/dashboard`; profile-backed student identity uses `GET /candidate/profile`; application widgets use `GET /applications/summary` |
| Job browse/detail | `GET /jobs` with query filters; `GET /jobs/:id`; optional discovery endpoints include `GET /jobs/filters`, `/jobs/suggestions`, and `/jobs/:id/similar` when the relevant page/service requests them |
| Internship browse/detail | `GET /internship` with query filters; `GET /internship/:id`; optional discovery endpoints include `/internship/filters`, `/internship/suggestions`, `/internship/trending`, `/internship/closing-soon`, and `/internship/:id/similar` |
| Save/recommended internship actions | `GET /internship/saved`, `/internship/recommended`; `POST` or `DELETE /internship/:id/save`; `GET /internship/:id/application-status`; `POST /internship/:id/report` |
| Submit job/internship application | `POST /applications`; applications page uses `GET /applications/candidate`, `/applications/summary`, and `/applications/:id` |
| Managed premium opportunity checkout | `GET /managed-opportunities/payment/quote`; `POST /managed-opportunities/payment/order`; `POST /managed-opportunities/payment/verify`; the application is submitted through `POST /applications` |
| Profile and resume | `GET /candidate/profile`; `PATCH /candidate/profile/personal`, `/academics`, `/experience`, `/preferences`; resume `GET`, `POST`, and `DELETE /candidate/profile/resume` |
| Notifications | `GET /notifications`, `/notifications/unread-count`; `PATCH /notifications/read-all` and `/notifications/:id/read` |
| Career Support | `GET /career-guidance/plans`, `/my-booking`, `/dashboard-data`, `/booking-timeline/:consultationId`; `POST /career-guidance/consultation-details`, `/payment/order`, `/payment/verify`, `/tickets`; `PATCH /career-guidance/tickets/:ticketId/complete` |
| Premium Internship Program | `GET /premium/application`; `POST` or `PATCH /premium/application`; `GET /premium/internship-program/payment/quote`; `POST /premium/internship-program/payment/order` and `/verify` |
| Corporate Launchpad | `/premium/corporate-launchpad/application` read/update routes; payment quote/order/verify under `/premium/corporate-launchpad/payment/*` |
| Settings | `GET` and `PATCH /email-preferences`; email/account details use `GET /auth/me` and `PATCH /auth/change-email` |
| Logout | `POST /auth/logout` (and client-side token cleanup) |

This crosswalk is a feature-level map. A page may call only a subset depending on its state, and query parameters/body fields are omitted here; the backend route catalog in section 4 describes the server-side routes and access rules.

</details>

<details>
<summary><strong>3. Frontend API client and authentication lifecycle</strong></summary>

```mermaid
sequenceDiagram
    participant Page as Student page / hook
    participant Service as Feature service
    participant Client as PrivateApi (Axios)
    participant API as Express API
    participant Auth as Auth middleware / token service
    participant Store as MongoDB / Redis

    Page->>Service: Request feature data or submit action
    Service->>Client: GET / POST / PATCH / DELETE
    Client->>Client: Resolve access token; attach Authorization header
    Client->>API: Send request with credentials/cookies
    API->>Auth: Validate access token and role
    Auth->>Store: Read user and refresh state as needed
    API-->>Client: JSON response
    Client-->>Service: Response or normalized API error
    Service-->>Page: Result used to render/update UI
```

- Public candidate sign-up uses `/api/v1/candidate/signup`; sign-in and Google sign-in use `/api/v1/auth/login` and `/api/v1/auth/google`.
- Authenticated calls use the shared `PrivateApi` client at `VITE_BASE_URL` (default `http://localhost:5000/api/v1`) with `withCredentials: true`.
- Its request interceptor resolves the current access token and attaches `Authorization: Bearer ...`. On an auth failure, the response interceptor attempts a single refresh and retries the original request; failed refresh clears auth state and redirects to candidate login.
- Client-side `ProtectedRoute` improves navigation behavior. Backend auth and permission middleware remain the access control for API data and actions.

</details>

<details>
<summary><strong>4. Backend request pipeline and student-facing API groups</strong></summary>

```mermaid
flowchart TD
    Request[Browser or service request] --> Shared[Express shared middleware<br/>CORS · Helmet · compression · JSON/form parsers<br/>cookies · cookie-request protection · Morgan]
    Shared --> Mount[API mount in src/app.js<br/>/api/v1/{feature}]
    Mount --> Router[Feature router<br/>matches method + path]
    Router --> Rate{Rate limit or<br/>input validation?}
    Rate -->|where configured| Validate[Validate params, query, body, files]
    Rate -->|not configured| Access
    Validate --> Access{Access required?}
    Access -->|public read / signup| Controller
    Access -->|protected| Auth[JWT authentication]
    Auth --> Role[Candidate role / ownership / permission check]
    Role --> Controller[Controller: HTTP input/output]
    Controller --> Service[Service: feature rules and orchestration]
    Service --> Repository[Repository / Mongoose model]
    Repository --> Mongo[(MongoDB)]
    Service --> Provider[Optional provider / queue call]
    Controller --> Success[JSON success response]
    Router -->|unmatched route| NotFound[notFound middleware]
    Validate -->|invalid input| Error[Global error handler]
    Auth -->|unauthorized / forbidden| Error
    Controller -->|service or provider error| Error
    Success --> Browser[Frontend service handles response]
```

`src/app.js` runs shared middleware before mounting routers. Within a feature router, the order of middleware matters: a public listing can validate a query without requiring a student login, while a write or personal-data route authenticates the caller and then checks the candidate role and record ownership. The router passes validated request data to a controller; business rules and multi-step work belong in the service layer, while database access is handled through repositories/models. Errors flow to the shared error handler, and unmatched paths go to `notFound`.

### Student-facing route catalog

All paths below are relative to `http://<backend-origin>/api/v1`. “Candidate auth” means the route requires a signed-in candidate; public routes can be used before sign-in. Validation, ownership checks, and rate limits are applied per route where configured.

| API group | Representative student routes | Access and responsibility |
| --- | --- | --- |
| `/auth` | `POST /login`, `/google`, `/send-otp`, `/verify-otp`, `/refresh-token`, `/logout`; `GET /me`; password reset/change routes | Login/OTP/reset endpoints validate submitted data; `/me`, logout and account changes require authentication. Issues or refreshes the session/token. |
| `/candidate` | `POST /signup`; `GET /profile`, `/dashboard`, `/profile/resume`; `PATCH /profile/personal`, `/academics`, `/experience`, `/preferences`; `POST` or `DELETE /profile/resume` | Signup is public and validated. Profile/dashboard and resume operations require auth; profile writes also validate their section payload. Resume upload accepts the configured multipart/file or URL flow. |
| `/jobs` | `GET /`, `/filters`, `/suggestions`, `/:id`, `/:id/similar` | Published job discovery and detail reads are public; list/query and ID validation are applied where configured. Recruiter write/manage routes are separate and excluded from the student flow. |
| `/internship` | `GET /`, `/filters`, `/suggestions`, `/trending`, `/closing-soon`, `/company/:companyId`, `/:id`, `/:id/similar`; candidate `GET /saved`, `/recommended`, `/:id/application-status`; `POST`/`DELETE /:id/save`; `POST /:id/report` | Browse/detail/filter reads are public and rate-limited. Saved/recommended/status/report routes require candidate auth; parameters and request bodies are validated. |
| `/applications` | `POST /`; `GET /candidate`, `/summary`, `/candidate/:applicationId` | Create/list/summary/candidate-detail routes require auth and `requireCandidate`; create/list requests validate their payload or query. Application service checks opportunity and eligibility rules before persistence. |
| `/notifications` | `GET /`, `/unread-count`; `PATCH /read-all`, `/:id/read` | The router requires authentication. List and read actions are scoped to the signed-in user's notifications, with query/ID validation where configured. |
| `/career-guidance` | `GET /plans`, `/my-booking`, `/dashboard-data`, `/booking-status/:consultationId`, `/booking-timeline/:consultationId`; `POST /consultation-details`, `/payment/order`, `/payment/verify`, `/tickets`; `PATCH /tickets/:ticketId/complete` | Plans are public. Booking, payment, dashboard, and ticket actions require authentication and the student/candidate eligibility check; payloads and IDs are validated per route. |
| `/premium` | `GET /program-pricing`, `/corporate-launchpad/application`; `POST`/`PATCH /application`; program and launchpad `payment/quote`, `payment/order`, `payment/verify`; help-enquiry routes | Premium application and payment routes require auth; route validation applies to the submitted data. Public pricing/help routes depend on their route-level policy. |
| `/managed-opportunities/payment` | `GET /quote`; `POST /order`, `/verify` | Router-wide auth and candidate-role middleware. Quote checks whether payment is required/already paid; order creates the provider order; verify validates the payment proof and updates backend payment state. |
| `/uploads` | Authenticated upload routes used by file-upload features | Auth is enforced by the upload router; multipart parsing and file constraints apply to uploads. The candidate resume route is also exposed under `/candidate/profile/resume`. |
| `/email-preferences` | `GET /`; `PATCH /` (legacy-compatible preference path also exists) | Returns or updates the signed-in candidate's settings, with body validation on updates. |
| `/job-events` | `POST` event tracking routes for job impression, click, and application-start events | Analytics ingestion routes; event-specific validation and limits apply. They record interaction signals rather than creating the application itself. |

These are representative student-facing endpoints, not a complete OpenAPI listing. In particular, job and internship routers also contain recruiter operations, and the premium router contains several program-specific routes. Route source files are listed in the next table for exact middleware order and current behavior.

### Application and managed-payment request path

```mermaid
sequenceDiagram
    participant UI as Student apply page
    participant AppRoute as POST /applications
    participant AppSvc as Application service
    participant PayRoute as Managed payment quote/order/verify
    participant PaySvc as Managed payment service
    participant Provider as Razorpay
    participant DB as Payment + application repositories

    UI->>AppRoute: Submit application payload
    AppRoute->>AppRoute: Authenticate + candidate role + validate
    AppRoute->>AppSvc: Check opportunity, eligibility, duplicate/application rules
    AppSvc->>DB: Check required payment state for managed opportunity
    alt Payment is required and not verified
        AppSvc-->>UI: Return payment-required response; application remains incomplete
        UI->>PayRoute: GET quote, then POST order
        PayRoute->>PaySvc: Confirm candidate and opportunity; create order
        PaySvc->>Provider: Create Razorpay order
        Provider-->>UI: Order details for checkout
        UI->>PayRoute: POST verification result
        PayRoute->>PaySvc: Verify payment proof/signature
        PaySvc->>Provider: Verify provider data as configured
        PaySvc->>DB: Persist verified payment state
        UI->>AppRoute: Retry application submission
        AppRoute->>DB: Re-check verified payment
    else No payment required or payment already verified
        AppSvc->>DB: Persist application
    end
    DB-->>UI: Application/payment result
```

Payment is a separate feature boundary from application creation: the payment router creates/verifies the payment record, and the application service checks that record before accepting a paid managed-opportunity application. A rejected or closed checkout does not itself count as a verified payment; the frontend may request a new order on a later attempt. The final eligibility and payment checks still run on the backend.

### Module ownership and code entry points

| Layer | What it owns | Example locations |
| --- | --- | --- |
| App composition | Shared middleware, API version mounts, not-found and error handlers | `Backend/src/app.js` |
| Feature router | HTTP method/path mapping and middleware order | `Backend/src/modules/<feature>/routes/` |
| Controller | Parse request context and form the HTTP response | `Backend/src/modules/<feature>/controllers/` |
| Service | Eligibility, payment, profile, notification, and workflow rules | `Backend/src/modules/<feature>/services/` |
| Repository/model | MongoDB reads/writes and persistence shapes | `Backend/src/modules/<feature>/repositories/`, `models/` |
| Shared middleware | Authentication, role/permission checks, validation, upload, error handling | `Backend/src/middlewares/` and module permission files |

Use each route file as the source of truth for exact endpoint and middleware behavior; this catalog groups the routes by the student-facing feature flow.

</details>

<details>
<summary><strong>5. Core student workflows</strong></summary>

### Browse and apply to a job or internship

```mermaid
sequenceDiagram
    participant Student
    participant UI as Browse / detail / apply pages
    participant API as jobs or internship API
    participant DB as Job / internship data
    participant AppAPI as applications API
    participant AppDB as Application data

    Student->>UI: Open browse page, adjust filters/search
    UI->>API: Fetch list, filter options, or detail
    API->>DB: Query published opportunities
    DB-->>UI: Results / detail data
    Student->>UI: Submit application
    UI->>AppAPI: POST /api/v1/applications
    AppAPI->>AppAPI: Authenticate, authorize candidate, validate payload
    AppAPI->>DB: Confirm opportunity and eligibility
    AppAPI->>AppDB: Create application record
    AppDB-->>UI: Application result
```

For managed premium opportunities, the payment quote/order/verification flow is handled by `/managed-opportunities/payment`; application eligibility checks the payment state before the application is accepted.

### Profile and resume

```text
My Profile page
  → GET /candidate/profile and /candidate/dashboard
  → PATCH /candidate/profile/personal
  → PATCH /candidate/profile/academics
  → PATCH /candidate/profile/experience
  → PATCH /candidate/profile/preferences
  → GET /candidate/profile/resume
  → POST /candidate/profile/resume (file or resume URL)
  → DELETE /candidate/profile/resume
```

### Applications and notifications

```text
Applications page → GET /applications/candidate (+ /applications/summary)
Application detail → GET /applications/:applicationId
Notification drawer → GET /notifications (+ /notifications/unread-count)
Mark read → PATCH /notifications/:id/read or /notifications/read-all
```

</details>

<details>
<summary><strong>6. Data, storage, and external services</strong></summary>

| Component | Role in the portal |
| --- | --- |
| MongoDB / Mongoose | User and candidate profile, jobs, internships, applications, notifications, saved internship state, career-guidance enrollment, payment records and related feature data |
| Redis (configuration-dependent) | OTP and refresh-token support; service behavior depends on Redis being enabled and configured |
| Cloudinary (configuration-dependent) | Cloud file/image storage; candidate resume upload routes support multipart uploads |
| Razorpay | Server-created order and payment verification for managed opportunities and paid programs |
| SMTP / Nodemailer | OTP and transactional email delivery; an unconfigured environment uses JSON transport for local output |
| Email/notification queues and workers | Background delivery components present in the backend; usage depends on the corresponding feature and runtime configuration |

The backend starts Express from `server.js`, connects MongoDB unless configured to skip it, connects Redis when enabled, and releases Redis on shutdown. Do not interpret optional integrations as always active in every environment.

</details>

## Main code locations

| Concern | Location |
| --- | --- |
| Frontend root and student routes | `Frontend/src/main.jsx`, `Frontend/src/App.jsx`, `Frontend/src/routes/StudentPortalRoute.jsx` |
| Student layout and menus | `Frontend/src/layouts/CandidateLayout.jsx`, `Frontend/src/pages/Candidate/Dashboard/component/PostLoginSidebar.jsx`, `PostLoginHeader.jsx` |
| Authenticated API client | `Frontend/src/utils/privateApi.js` |
| Frontend feature services | `Frontend/src/services/candidate/`, `Frontend/src/services/jobs/`, `Frontend/src/services/internship/`, `Frontend/src/services/student/` |
| Backend application and startup | `Backend/server.js`, `Backend/src/app.js` |
| Backend feature modules | `Backend/src/modules/{auth,candidate,job,internship,application,notification,career-guidance,premium,managed-payment}` |
| DB, Redis, and external provider config | `Backend/src/config/` |

## Notes

- This is a code-derived architecture draft, not a deployment diagram. Hosting, production networking, and environment-specific provider settings are not inferred.
- “Dropdowns” are expandable sections in this Markdown document; the student sidebar and header dropdowns are also listed explicitly above.
