import dotenv from "dotenv";
import logger from "./logger.config.js";

dotenv.config({ quiet: true });
 
const toArray = (value, fallback = []) => {
  if (!value) return fallback;

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const nodeEnv = process.env.NODE_ENV || "production";
const isProduction = nodeEnv === "production";

const env = {
  NODE_ENV: nodeEnv,
  APP_NAME: process.env.APP_NAME || "HireShala API",
  PORT: process.env.PORT || 5000,
  API_BASE_URL: process.env.API_BASE_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 5000}`,
  FRONTEND_URL: process.env.FRONTEND_URL || "http://localhost:5173",

  MONGODB_URI: process.env.MONGODB_URI,
  SKIP_DB_CONNECTION: process.env.SKIP_DB_CONNECTION === "true",

  JWT_SECRET: process.env.JWT_SECRET,
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
  JWT_ACCESS_EXPIRY: process.env.JWT_ACCESS_EXPIRY || "15m",
  JWT_REFRESH_EXPIRY: process.env.JWT_REFRESH_EXPIRY || "7d",
  AUDIT_CHECKPOINT_HMAC_SECRET: process.env.AUDIT_CHECKPOINT_HMAC_SECRET,
  SECURITY_CHECKPOINT_SINK_URL: process.env.SECURITY_CHECKPOINT_SINK_URL,
  SECURITY_DEVICE_FINGERPRINT_SECRET: process.env.SECURITY_DEVICE_FINGERPRINT_SECRET,
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,

  REDIS_ENABLED: process.env.REDIS_ENABLED === "true",
  REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",

  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  CLOUDINARY_FOLDER: process.env.CLOUDINARY_FOLDER || "hireshala",
  CLOUDINARY_ALLOWED_FORMATS: toArray(
    process.env.CLOUDINARY_ALLOWED_FORMATS,
    ["jpg", "jpeg", "png", "webp", "pdf"]
  ),
  CLOUDINARY_MAX_FILE_SIZE: Number(process.env.CLOUDINARY_MAX_FILE_SIZE) || 5 * 1024 * 1024,

  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_SECURE: process.env.SMTP_SECURE === "true",
  SMTP_USER: process.env.SMTP_USER,
  SMTP_PASS: process.env.SMTP_PASS,
  MAIL_FROM_NAME: process.env.MAIL_FROM_NAME || "HireShala",
  MAIL_FROM_ADDRESS: process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER,
  HTML_EMAIL_TEMPLATES_ENABLED: process.env.HTML_EMAIL_TEMPLATES_ENABLED !== "false",
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  RECRUITER_CRON_EMAILS_ENABLED: process.env.RECRUITER_CRON_EMAILS_ENABLED === "true",

  SWAGGER_ENABLED: isProduction
    ? process.env.SWAGGER_ENABLED === "true"
    : process.env.SWAGGER_ENABLED !== "false",
  SWAGGER_PATH: process.env.SWAGGER_PATH || "/api-docs",

  WHATSAPP_ENABLED: process.env.WHATSAPP_ENABLED === "true",
  WHATSAPP_API_VERSION: process.env.WHATSAPP_API_VERSION || "v22.0",
  WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID,
  WHATSAPP_ACCESS_TOKEN: process.env.WHATSAPP_ACCESS_TOKEN,
  WHATSAPP_OFFER_REMINDER_TEMPLATE: process.env.WHATSAPP_OFFER_REMINDER_TEMPLATE || "offer_letter_reminder",
};

env.IS_CLOUDINARY_CONFIGURED = Boolean(
  env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET
);

env.IS_MAILER_CONFIGURED = Boolean(
  env.SMTP_HOST &&
    env.SMTP_USER &&
    env.SMTP_PASS &&
    env.MAIL_FROM_ADDRESS
);

env.IS_WHATSAPP_CONFIGURED = Boolean(
  env.WHATSAPP_ENABLED &&
    env.WHATSAPP_PHONE_NUMBER_ID &&
    env.WHATSAPP_ACCESS_TOKEN
);

if (!env.MONGODB_URI && !env.SKIP_DB_CONNECTION) {
  logger.warn("MONGODB_URI is not defined. Set SKIP_DB_CONNECTION=true only for integration-only local work.");
}

const trimmedJwtSecret = typeof env.JWT_SECRET === "string" ? env.JWT_SECRET.trim() : "";
const isStrictProdStartup =
  env.NODE_ENV === "production" &&
  !env.SKIP_DB_CONNECTION &&
  process.env.NODE_ENV !== "test";

if (!trimmedJwtSecret) {
  if (isStrictProdStartup) {
    logger.error("Fatal: JWT_SECRET is required in production.");
    throw new Error("JWT_SECRET must be defined and non-empty in production.");
  }
  logger.warn("JWT_SECRET is not defined. Auth-protected flows will not work until it is set.");
}

const trimmedGoogleClientId =
  typeof env.GOOGLE_CLIENT_ID === "string" ? env.GOOGLE_CLIENT_ID.trim() : "";
if (!trimmedGoogleClientId) {
  if (isStrictProdStartup) {
    logger.error("Fatal: GOOGLE_CLIENT_ID is required in production.");
    throw new Error("GOOGLE_CLIENT_ID must be defined and non-empty in production.");
  }
  if (!env.SKIP_DB_CONNECTION) {
    logger.warn("GOOGLE_CLIENT_ID is not defined. Google OAuth will reject login requests until it is set.");
  }
}

const trimmedDeviceSecret =
  typeof env.SECURITY_DEVICE_FINGERPRINT_SECRET === "string"
    ? env.SECURITY_DEVICE_FINGERPRINT_SECRET.trim()
    : "";
const trimmedCheckpointSecret =
  typeof env.AUDIT_CHECKPOINT_HMAC_SECRET === "string"
    ? env.AUDIT_CHECKPOINT_HMAC_SECRET.trim()
    : "";

if (trimmedDeviceSecret && trimmedJwtSecret && trimmedDeviceSecret === trimmedJwtSecret) {
  logger.warn("SECURITY_DEVICE_FINGERPRINT_SECRET must be distinct from JWT_SECRET; ignoring reused secret.");
} else if (isStrictProdStartup && !trimmedDeviceSecret && !trimmedCheckpointSecret) {
  logger.warn(
    "SECURITY_DEVICE_FINGERPRINT_SECRET is not configured in production; device profile fingerprinting will stay disabled rather than using an ephemeral key.",
  );
}

export default env;
