import express from "express"
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import env from "./config/env.config.js";
import { authMiddleware } from "./middlewares/auth.middleware.js";
import errorHandler from "./middlewares/errorHandler.middleware.js";
import notFound from "./middlewares/notFound.middleware.js";
import {
  corsSecurityOptions,
  protectCookieAuthenticatedRequests,
} from "./middlewares/cors-security.middleware.js";
import { requestContextMiddleware } from "./modules/security/utils/requestContext.util.js";
import { rejectNoSqlOperators } from "./middlewares/noSqlInjection.middleware.js";
import { passiveApplicationAttackInspectionMiddleware } from "./modules/security/services/applicationAttackDetection.service.js";
import { globalApiRateLimiter } from "./middlewares/rateLimiter.middleware.js";

import authRouter from "./modules/auth/index.js";
import jobRouter from "./modules/job/index.js";
import notificationRouter from "./modules/notification/index.js";
import offerRouter from "./modules/offer/index.js";
import emailPreferenceRouter from "./modules/email-preferences/index.js";

import candidateRouter from "./modules/candidate/routes/candidate.routes.js";
import recruiterRouter from "./modules/recruiter/routes/recruiter.routes.js";
import recruiterEnquiryRoutes from "./modules/recruiterEnquiry/index.js";
import collegeEnquiryRoutes from "./modules/college-enquiry/index.js";
import applicationRouter from "./modules/application/routes/application.routes.js";
import interviewRouter from "./modules/interview/routes/interview.routes.js";
import companyRouter from "./modules/company/index.js";
import companyInfoRouter from "./modules/company/routes/company-info.routes.js";
import premiumRoutes from "./modules/premium/index.js";
import adminRouter from "./modules/admin/admin.routes.js";
import managerRoutes, { allowAdminOrManager } from "./modules/admin/hrmanager-management/routes/manager.routes.js";

import uploadRouter from "./modules/upload/routes/upload.routes.js";
import internshipRoutes from "./modules/internship/index.js";
import careerGuidanceRoutes from "./modules/career-guidance/index.js";
import paymentRoutes from "./modules/payment/index.js";
import managedPaymentRoutes from "./modules/managed-payment/index.js";
import jobEventRouter from "./modules/analytics/routes/jobEvents.routes.js";
import analyticsRouter from "./modules/analytics/routes/analytics.routes.js";
import managedHiringRoutes from "./modules/managedHiring/index.js";


import { setupSwagger } from "./config/swagger.config.js";

const app = express();

/* ===========================
   Middlewares
=========================== */

// Trust first reverse-proxy hop (e.g. Render) so req.ip reflects the client IP for rate limiting.
app.set("trust proxy", 1);

app.use(cors(corsSecurityOptions));

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  compression({
    filter: (req, res) => {
      if (
        req.path.endsWith("/events/stream") ||
        res.getHeader("Content-Type") === "text/event-stream"
      ) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);

const companyLogoJsonParser = express.json({ limit: "4mb" });
app.use("/api/v1/companies", companyLogoJsonParser);
app.use("/api/v1/company-info", companyLogoJsonParser);
app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: true,
  })
);

app.use(cookieParser());
app.use(requestContextMiddleware);
app.use(rejectNoSqlOperators);
app.use(protectCookieAuthenticatedRequests);
app.use(passiveApplicationAttackInspectionMiddleware);
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

/* ===========================

   Health Check
=========================== */

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is healthy",
    timestamp: new Date(),
  });
});

/* ===========================
   API Routes
=========================== */

app.use("/api", globalApiRateLimiter);

// Authentication
app.use("/api/v1/auth", authRouter);

// Candidate
app.use("/api/v1/candidate", candidateRouter);

// Recruiter
app.use("/api/v1/recruiter", recruiterRouter);

// Recruiter Enquiry
app.use("/api/v1/recruiter-enquiry", recruiterEnquiryRoutes);

// Managed Hiring
app.use("/api/v1/managed-hiring", managedHiringRoutes);

// College Enquiry
app.use("/api/v1/college-enquiries", collegeEnquiryRoutes);

// Company
app.use("/api/v1/company-info", companyInfoRouter);
app.use("/api/v1/companies", companyRouter);

// Jobs
app.use("/api/v1/jobs", jobRouter);

// Notifications
app.use("/api/v1/notifications", notificationRouter);

// Email Preferences
//app.use("/api/v1", emailPreferenceRouter);
app.use("/api/v1/email-preferences", emailPreferenceRouter);

// Offers
app.use("/api/v1/offers", offerRouter);

// Upload
app.use("/api/v1/uploads", uploadRouter);

// Internship
app.use("/api/v1/internship", internshipRoutes);

// Career Guidance
app.use("/api/v1/career-guidance", careerGuidanceRoutes);

// Centralized Payments
app.use("/api/v1/payments", paymentRoutes);

// Application fee payment for Managed (Premium) opportunities
app.use("/api/v1/managed-opportunities/payment", managedPaymentRoutes);

// Need-Help API
app.use("/api/v1/premium", premiumRoutes);

// Application APIs
app.use("/api/v1/applications", applicationRouter);

// Interview APIs
app.use("/api/v1/interviews", interviewRouter);

// Job Events (impressions, clicks, apply started, performance stats)
app.use("/api/v1/job-events", jobEventRouter);

// Analytics (pre-login public website visits)
app.use("/api/v1/analytics", analyticsRouter);

// Admin APIs
app.use("/api/admin/managers", authMiddleware, allowAdminOrManager, managerRoutes);
app.use("/api/v1/admin", adminRouter);

/* ===========================
   Swagger
=========================== */

setupSwagger(app);


//app.use("/api/v1/companies", companyRouter);



/* ===========================
   404 Handler
=========================== */

app.use(notFound);

/* ===========================
   Global Error Handler
=========================== */

app.use(errorHandler);

export default app;
