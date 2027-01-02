import mongoose from "mongoose";
import env from "./env.config.js";
import logger from "./logger.config.js";
import { seedEmailSettingsFromEnv } from "../modules/admin/settings/services/smtpEmailConfig.service.js";
import { seedPricingModels } from "../modules/admin/content-management/helpers/seed-pricing.helper.js";
import { saveAdmin } from "../modules/admin/settings/helpers/seed-admin.helper.js";

mongoose.set("strictQuery", true);

const connectDB = async () => {
  try {
    const connection = await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 30000,
      maxPoolSize: 50,
      minPoolSize: 5,
      maxIdleTimeMS: 30000,
      socketTimeoutMS: 45000,
      connectTimeoutMS: 10000,
    });

    logger.info(`✅ MongoDB Connected: ${connection.connection.host}`);
    await seedEmailSettingsFromEnv(); // Seed email settings from environment variables  
    await seedPricingModels(); // Ensure all pricing keys (FREE_JOB_POST, PAID_JOB_POST, etc.) exist
    await saveAdmin(); // Seed initial admin only when explicit env credentials are configured
  } catch (error) {
     logger.error("❌ MongoDB Connection Error");
     logger.error(error.message);

    process.exit(1);
  }
};

export default connectDB;