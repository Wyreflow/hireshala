import logger from "../../../config/logger.config.js";
import { lookupGeoIp } from "./geoIp.service.js";
import { detectLocationAnomalies } from "./locationAnomaly.service.js";
import {
  detectDeviceAnomalies,
  extractDeviceContext,
} from "./deviceAnomaly.service.js";

/**
 * Coordinates GeoIP lookup, location anomaly checks, and privacy-safe device anomaly checks
 * after successful authentication. Completely passive and non-blocking.
 */
export const detectAuthContextAnomalies = async (
  { user, extraPortalMeta = {}, requestMeta = {} } = {},
  deps = {},
) => {
  try {
    if (!user?._id) {
      return { evaluated: false, reason: "NO_USER" };
    }

    const resolvedRequestMeta = { statusCode: 200, ...(requestMeta || {}) };
    const geoResult = await lookupGeoIp(resolvedRequestMeta?.ipAddress, deps.geoDeps);
    const deviceContext = extractDeviceContext(resolvedRequestMeta, deps.deviceSecretOptions);

    const locationResult = await detectLocationAnomalies(
      {
        user,
        extraPortalMeta,
        requestMeta: resolvedRequestMeta,
        geoResult,
      },
      deps.locationDeps,
    );

    const deviceResult = await detectDeviceAnomalies(
      {
        user,
        extraPortalMeta,
        requestMeta: resolvedRequestMeta,
        deviceContext,
        locationFindings: locationResult?.findings || [],
      },
      deps.deviceDeps,
    );

    return {
      evaluated: true,
      geo: geoResult,
      device: deviceContext,
      locationFindings: locationResult?.findings || [],
      deviceFindings: deviceResult?.findings || [],
    };
  } catch (error) {
    logger.warn("Auth Geo/Device context anomaly detection suppressed error", {
      message: error?.message,
    });
    return { evaluated: false, error: error?.message };
  }
};
