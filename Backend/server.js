import dns from "node:dns";

import app from "./src/app.js";
import connectDB from "./src/config/db.config.js";
import env from "./src/config/env.config.js";
import logger from "./src/config/logger.config.js";
import { connectRedis, disconnectRedis } from "./src/config/redis.config.js";
import { syncManagedOpportunities } from "./src/modules/recruiter/services/managedSync.service.js";
import { backfillLegacyJobIds } from "./src/modules/job/utils/jobId.util.js";
import { backfillLegacyInternshipIds } from "./src/modules/internship/utils/internshipId.util.js";
import { backfillLegacyApplicationCodes } from "./src/modules/application/utils/applicationCode.util.js";
import {
  startListingExpiryCron,
  stopListingExpiryCron,
} from "./src/cron/listingExpiry.cron.js";
import {
  startRecruiterEmailsCron,
  stopRecruiterEmailsCron,
} from "./src/cron/recruiterEmails.cron.js";


const dnsServers = (process.env.DNS_SERVERS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
if (dnsServers.length > 0) {
  dns.setServers(dnsServers);
}
dns.setDefaultResultOrder("ipv4first");

const startServer = async () => {
  try {
    if (env.SKIP_DB_CONNECTION) {
      logger.warn("Skipping MongoDB connection because SKIP_DB_CONNECTION=true");
    } else {
      await connectDB();
      await syncManagedOpportunities();
      await backfillLegacyJobIds();
      await backfillLegacyInternshipIds();
      await backfillLegacyApplicationCodes();
    }

    await connectRedis();
    startListingExpiryCron();
    startRecruiterEmailsCron();

    const server = app.listen(env.PORT, () => {
      logger.info(`Server is running on http://localhost:${env.PORT}`);
    });

    const shutdown = async () => {
      stopListingExpiryCron();
      stopRecruiterEmailsCron();
      server.close(async () => {
        await disconnectRedis();
        process.exit(0);
      });
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    logger.error(error);
    process.exit(1);
  }
};

await startServer();
