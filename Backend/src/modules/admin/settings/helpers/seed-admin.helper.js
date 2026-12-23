import logger from "../../../../config/logger.config.js";
import ROLES from "../../../../constants/roles.constant.js";
import User from "../../../auth/models/user.model.js";
import AdminProfile from "../models/adminProfile.model.js";

/**
 * Idempotently seeds the singleton Admin account (User + AdminProfile)
 * if no AdminProfile exists in the database yet.
 */
export const saveAdmin = async (overrides = {}) => {
  try {
    const email = String(
      overrides.email ??
        process.env.SEED_ADMIN_EMAIL ??
        process.env.ADMIN_EMAIL ??
        ""
    )
      .toLowerCase()
      .trim();

    const existingAdminUserCount = await User.countDocuments({ role: ROLES.ADMIN });
    if (existingAdminUserCount > 0 && !overrides.email) {
      logger.info(`saveAdmin skipped: ${existingAdminUserCount} admin user(s) already exist`);
      return { created: false, reason: "Admin user already exists" };
    }

    const rawPassword =
      overrides.password ??
      process.env.SEED_ADMIN_PASSWORD ??
      process.env.ADMIN_PASSWORD;
    const password = rawPassword === undefined || rawPassword === null ? "" : String(rawPassword);

    if (!email || !password.trim()) {
      logger.warn(
        "saveAdmin skipped: SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (or ADMIN_EMAIL / ADMIN_PASSWORD) must be explicitly configured."
      );
      return { created: false, reason: "Admin seed credentials not configured" };
    }

    if (password.trim().length < 8) {
      logger.warn("saveAdmin skipped: Admin seed password must be at least 8 characters.");
      return { created: false, reason: "Admin seed password must be at least 8 characters" };
    }
    const name = (overrides.name || process.env.ADMIN_NAME || "Admin User").trim();
    const phone = (overrides.phone || process.env.ADMIN_PHONE || "+919999999999").trim();
    const designation = (process.env.ADMIN_DESIGNATION || "Super Admin").trim();
    const organizationName = (process.env.ADMIN_ORG_NAME || "HireShala").trim();
    const officialBusinessEmail = (process.env.ADMIN_BUSINESS_EMAIL || email)
      .toLowerCase()
      .trim();
    const companyWebsite = (process.env.ADMIN_WEBSITE || "https://hireshala.com").trim();
    const country = (process.env.ADMIN_COUNTRY || "India").trim();
    const stateProvince = (process.env.ADMIN_STATE || "Delhi").trim();

    let user = await User.findOne({ email });
    if (user) {
      if (user.role !== ROLES.ADMIN) {
        logger.warn(`saveAdmin skipped: user ${email} exists with role '${user.role}'.`);
        return { created: false, reason: "Email belongs to non-admin user" };
      }
    } else {
      user = await User.create({
        email,
        password,
        role: ROLES.ADMIN,
        isEmailVerified: true,
        isActive: true,
      });
    }

    const existingProfile = await AdminProfile.findOne({ userId: user._id });
    if (!existingProfile) {
      await AdminProfile.create({
        userId: user._id,
        name,
        phone,
        designation,
        organizationName,
        email,
        officialBusinessEmail,
        companyWebsite,
        country,
        stateProvince,
      });
    }

    logger.info(`Admin account seeded successfully for ${email}`);
    return { created: true, email };
  } catch (err) {
    logger.warn(`saveAdmin skipped: ${err.message}`);
    return { created: false, reason: err.message };
  }
};