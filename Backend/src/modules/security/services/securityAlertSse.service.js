import { getRedisClient } from "../../../config/redis.config.js";
import logger from "../../../config/logger.config.js";
import { isDetectionRedisReady } from "../utils/detectionRedis.util.js";
import { sanitizeSecurityAlertPayload } from "../utils/securityAlertSanitizer.util.js";
import {
  MAX_ALERT_MEMORY_ENTRIES,
  SECURITY_ALERT_PUBSUB_CHANNEL,
  SECURITY_ALERT_REDIS_KEYS,
  SECURITY_SSE_EVENT_NAMES,
  SECURITY_SSE_LIMITS,
  SSE_ALERT_COOLDOWN_SECONDS,
} from "../constants/securityAlerts.constants.js";

const clientsByUserId = new Map();
let totalConnectedClients = 0;
const recentAlertsMemory = [];
const sseCooldownMemory = new Map();
const locallyEmittedAlertIds = [];
const locallyEmittedAlertIdSet = new Set();

let redisSubscriberClient = null;
let subscriberInitPromise = null;
let subscriberSubscribed = false;

const pruneCooldownMap = (now) => {
  for (const [k, expiresAt] of sseCooldownMemory.entries()) {
    if (expiresAt <= now) sseCooldownMemory.delete(k);
  }
  while (sseCooldownMemory.size >= MAX_ALERT_MEMORY_ENTRIES) {
    const oldest = sseCooldownMemory.keys().next().value;
    if (oldest === undefined) break;
    sseCooldownMemory.delete(oldest);
  }
};

const rememberLocallyEmittedAlert = (alertId) => {
  if (!alertId || locallyEmittedAlertIdSet.has(alertId)) return false;
  locallyEmittedAlertIdSet.add(alertId);
  locallyEmittedAlertIds.push(alertId);
  if (locallyEmittedAlertIds.length > 200) {
    const evicted = locallyEmittedAlertIds.shift();
    if (evicted) locallyEmittedAlertIdSet.delete(evicted);
  }
  return true;
};

const recordRecentAlertInMemory = (sanitizedAlert) => {
  if (recentAlertsMemory.some((entry) => entry.alertId === sanitizedAlert.alertId)) {
    return;
  }
  recentAlertsMemory.unshift(sanitizedAlert);
  if (recentAlertsMemory.length > SECURITY_SSE_LIMITS.RECENT_BUFFER_MAX) {
    recentAlertsMemory.length = SECURITY_SSE_LIMITS.RECENT_BUFFER_MAX;
  }
};

const formatSseAlertFrame = (sanitizedAlert) =>
  `id: ${sanitizedAlert.alertId}\nevent: ${SECURITY_SSE_EVENT_NAMES.ALERT}\ndata: ${JSON.stringify(sanitizedAlert)}\n\n`;

const removeClientRecord = (record) => {
  if (!record || record.closed) return;
  record.closed = true;
  if (record.heartbeat) {
    clearInterval(record.heartbeat);
    record.heartbeat = null;
  }
  const set = clientsByUserId.get(record.userId);
  if (set) {
    set.delete(record);
    if (set.size === 0) {
      clientsByUserId.delete(record.userId);
    }
  }
  totalConnectedClients = Math.max(0, totalConnectedClients - 1);
};

/**
 * Emit a sanitized alert to every open SSE connection on this Node instance.
 */
export const emitLocalSseAlert = (rawAlert) => {
  const sanitized = sanitizeSecurityAlertPayload(rawAlert);
  if (!rememberLocallyEmittedAlert(sanitized.alertId)) {
    return { deliveredCount: 0, duplicateLocal: true };
  }

  recordRecentAlertInMemory(sanitized);

  const frame = formatSseAlertFrame(sanitized);
  let deliveredCount = 0;

  for (const userClients of Array.from(clientsByUserId.values())) {
    for (const client of Array.from(userClients)) {
      if (client.closed) continue;
      try {
        client.res.write(frame);
        deliveredCount += 1;
      } catch {
        removeClientRecord(client);
        try {
          client.res.end();
        } catch {
          // Ignore already closed stream
        }
      }
    }
  }

  return { deliveredCount, alertId: sanitized.alertId };
};

/**
 * Lazily initialize a dedicated Redis Pub/Sub subscriber via `redis.duplicate()`
 * for multi-instance SSE fan-out. Safe when Redis is disabled or `duplicate` is unavailable.
 */
export const ensureSecurityAlertRedisSubscriber = async ({
  redisClientProvider = getRedisClient,
} = {}) => {
  if (subscriberSubscribed && redisSubscriberClient?.isOpen) {
    return { subscribed: true, mode: "redis" };
  }
  if (subscriberInitPromise) {
    return subscriberInitPromise;
  }

  subscriberInitPromise = (async () => {
    try {
      const baseRedis = redisClientProvider?.();
      if (!isDetectionRedisReady(baseRedis) || typeof baseRedis.duplicate !== "function") {
        return { subscribed: false, mode: "local" };
      }

      const sub = baseRedis.duplicate();
      sub.on?.("error", (error) => {
        logger.warn("Security alert Redis subscriber error", {
          message: error?.message,
        });
      });

      if (!sub.isOpen && typeof sub.connect === "function") {
        await sub.connect();
      }
      if (typeof sub.subscribe !== "function") {
        return { subscribed: false, mode: "local" };
      }

      await sub.subscribe(SECURITY_ALERT_PUBSUB_CHANNEL, (message) => {
        try {
          const parsed = JSON.parse(message);
          emitLocalSseAlert(parsed);
        } catch (error) {
          logger.warn("Failed to parse security alert Pub/Sub payload", {
            message: error?.message,
          });
        }
      });

      redisSubscriberClient = sub;
      subscriberSubscribed = true;
      return { subscribed: true, mode: "redis" };
    } catch (error) {
      logger.warn("Could not initialize security alert Redis Pub/Sub subscriber; using local SSE", {
        message: error?.message,
      });
      subscriberSubscribed = false;
      redisSubscriberClient = null;
      return { subscribed: false, mode: "local" };
    } finally {
      subscriberInitPromise = null;
    }
  })();

  return subscriberInitPromise;
};

const claimSseCooldown = async (
  cooldownKey,
  cooldownSeconds,
  { redisClientProvider = getRedisClient } = {},
) => {
  if (!cooldownKey || cooldownSeconds <= 0) return true;
  const now = Date.now();

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis) && typeof redis.set === "function") {
      const res = await redis.set(cooldownKey, "1", { EX: cooldownSeconds, NX: true });
      return res === "OK";
    }
  } catch (error) {
    logger.warn("Security SSE cooldown Redis error; falling back to local memory", {
      message: error?.message,
    });
  }

  pruneCooldownMap(now);
  const expiresAt = sseCooldownMemory.get(cooldownKey);
  if (expiresAt && expiresAt > now) {
    return false;
  }
  sseCooldownMemory.set(cooldownKey, now + cooldownSeconds * 1000);
  return true;
};

const pushAlertToRecentStore = async (
  sanitizedAlert,
  { redisClientProvider = getRedisClient } = {},
) => {
  recordRecentAlertInMemory(sanitizedAlert);

  try {
    const redis = redisClientProvider?.();
    if (
      isDetectionRedisReady(redis) &&
      typeof redis.lPush === "function" &&
      typeof redis.lTrim === "function"
    ) {
      await redis.lPush(SECURITY_ALERT_REDIS_KEYS.recentBuffer, JSON.stringify(sanitizedAlert));
      await redis.lTrim(
        SECURITY_ALERT_REDIS_KEYS.recentBuffer,
        0,
        SECURITY_SSE_LIMITS.RECENT_BUFFER_MAX - 1,
      );
      if (typeof redis.expire === "function") {
        await redis.expire(
          SECURITY_ALERT_REDIS_KEYS.recentBuffer,
          SECURITY_SSE_LIMITS.RECENT_BUFFER_TTL_SECONDS,
        );
      }
      return true;
    }
  } catch (error) {
    logger.warn("Could not persist recent security alert in Redis list", {
      message: error?.message,
    });
  }
  return false;
};

/**
 * Publish a real-time sanitized security alert across all backend instances (Redis Pub/Sub)
 * with safe local SSE fallback when Redis is disabled or unavailable.
 */
export const publishSecurityAlertSse = async (
  rawAlert,
  {
    redisClientProvider = getRedisClient,
    cooldownSeconds = SSE_ALERT_COOLDOWN_SECONDS,
    cooldownAction = "EVENT",
    force = false,
  } = {},
) => {
  const sanitized = sanitizeSecurityAlertPayload(rawAlert);
  const dedupPrefix = sanitized.dedupKeyPrefix || sanitized.incidentId || sanitized.alertId;
  const cdKey = SECURITY_ALERT_REDIS_KEYS.sseCooldown(
    dedupPrefix,
    sanitized.severity,
    cooldownAction,
  );

  if (!force) {
    const allowed = await claimSseCooldown(cdKey, cooldownSeconds, { redisClientProvider });
    if (!allowed) {
      return {
        published: false,
        suppressed: true,
        reason: "SSE_COOLDOWN_ACTIVE",
        alertId: sanitized.alertId,
      };
    }
  }

  await pushAlertToRecentStore(sanitized, { redisClientProvider });

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis) && typeof redis.publish === "function") {
      await redis.publish(SECURITY_ALERT_PUBSUB_CHANNEL, JSON.stringify(sanitized));
      // If this process has an active subscriber, Pub/Sub delivers it back to emitLocalSseAlert.
      // Emit locally too in case no local SSE subscriber is currently attached (deduped by alertId).
      const localRes = emitLocalSseAlert(sanitized);
      return {
        published: true,
        mode: "redis_pubsub",
        alertId: sanitized.alertId,
        localDelivered: localRes.deliveredCount || 0,
      };
    }
  } catch (error) {
    logger.warn("Redis Pub/Sub publish failed; delivering SSE locally", {
      message: error?.message,
    });
  }

  const localRes = emitLocalSseAlert(sanitized);
  return {
    published: true,
    mode: "local_only",
    alertId: sanitized.alertId,
    localDelivered: localRes.deliveredCount || 0,
  };
};

/**
 * Retrieve recent sanitized alerts for initial load or reconnect catch-up.
 */
export const getRecentSecurityAlerts = async ({
  limit = 25,
  sinceAlertId = null,
  redisClientProvider = getRedisClient,
} = {}) => {
  const boundedLimit = Math.max(
    1,
    Math.min(SECURITY_SSE_LIMITS.RECENT_BUFFER_MAX, Number(limit) || 25),
  );
  let alerts = null;

  try {
    const redis = redisClientProvider?.();
    if (isDetectionRedisReady(redis) && typeof redis.lRange === "function") {
      const rawItems = await redis.lRange(SECURITY_ALERT_REDIS_KEYS.recentBuffer, 0, boundedLimit - 1);
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        alerts = rawItems
          .map((item) => {
            try {
              return sanitizeSecurityAlertPayload(JSON.parse(item));
            } catch {
              return null;
            }
          })
          .filter(Boolean);
      }
    }
  } catch (error) {
    logger.warn("Failed reading recent security alerts from Redis; using local memory", {
      message: error?.message,
    });
  }

  if (!alerts) {
    alerts = recentAlertsMemory.slice(0, boundedLimit);
  }

  if (!sinceAlertId) {
    return alerts;
  }

  const idx = alerts.findIndex((item) => item.alertId === sinceAlertId);
  if (idx === -1) return [];
  // Recent list is newest-first; replay missed alerts in chronological order.
  return alerts.slice(0, idx).reverse();
};

/**
 * Register a validated admin/sub-admin SSE response stream with strict per-user
 * and instance-wide connection limits, keepalive heartbeats, and close cleanup.
 */
export const registerSecuritySseClient = async ({
  userId,
  role,
  res,
  req,
  lastEventId = null,
  redisClientProvider = getRedisClient,
  heartbeatMs = SECURITY_SSE_LIMITS.HEARTBEAT_INTERVAL_MS,
  maxPerUser = SECURITY_SSE_LIMITS.MAX_CLIENTS_PER_USER,
  maxTotal = SECURITY_SSE_LIMITS.MAX_TOTAL_CLIENTS,
} = {}) => {
  const key = String(userId || "");
  if (!key) {
    return { accepted: false, statusCode: 401, code: "UNAUTHORIZED", message: "Unauthorized" };
  }

  const userClients = clientsByUserId.get(key);
  if (userClients && userClients.size >= maxPerUser) {
    return {
      accepted: false,
      statusCode: 429,
      code: "TOO_MANY_USER_SSE_CONNECTIONS",
      message: "Too many open security alert streams for this account.",
    };
  }

  if (totalConnectedClients >= maxTotal) {
    return {
      accepted: false,
      statusCode: 429,
      code: "TOO_MANY_SSE_CONNECTIONS",
      message: "Security alert stream capacity reached.",
    };
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const record = {
    userId: key,
    role: String(role || ""),
    res,
    heartbeat: null,
    closed: false,
  };

  if (!clientsByUserId.has(key)) {
    clientsByUserId.set(key, new Set());
  }
  clientsByUserId.get(key).add(record);
  totalConnectedClients += 1;

  res.write(`retry: ${SECURITY_SSE_LIMITS.RETRY_MS}\n\n`);
  res.write(
    `event: ${SECURITY_SSE_EVENT_NAMES.CONNECTED}\ndata: ${JSON.stringify({
      status: "connected",
      timestamp: new Date().toISOString(),
    })}\n\n`,
  );

  // Best-effort catch-up replay if client reconnected with Last-Event-ID
  if (lastEventId) {
    const missed = await getRecentSecurityAlerts({
      limit: SECURITY_SSE_LIMITS.RECENT_BUFFER_MAX,
      sinceAlertId: String(lastEventId),
      redisClientProvider,
    }).catch(() => []);
    for (const missedAlert of missed) {
      if (record.closed) break;
      try {
        res.write(formatSseAlertFrame(missedAlert));
      } catch {
        removeClientRecord(record);
        return { accepted: false, statusCode: 499, code: "STREAM_CLOSED" };
      }
    }
  }

  const interval = setInterval(() => {
    if (record.closed) {
      clearInterval(interval);
      return;
    }
    try {
      res.write(": heartbeat\n\n");
    } catch {
      removeClientRecord(record);
      try {
        res.end();
      } catch {
        // Ignore already closed socket
      }
    }
  }, heartbeatMs);
  interval.unref?.();
  record.heartbeat = interval;

  const onClose = () => {
    removeClientRecord(record);
  };
  req?.on?.("close", onClose);
  res.on?.("close", onClose);

  // Non-blocking subscription setup for multi-instance Redis Pub/Sub
  void ensureSecurityAlertRedisSubscriber({ redisClientProvider });

  return {
    accepted: true,
    cleanup: () => removeClientRecord(record),
  };
};

export const getSecurityAlertSseStats = () => ({
  totalClients: totalConnectedClients,
  distinctUsers: clientsByUserId.size,
  recentBufferCount: recentAlertsMemory.length,
  redisSubscriberActive: Boolean(subscriberSubscribed && redisSubscriberClient?.isOpen),
});

export const shutdownSecurityAlertSse = async () => {
  for (const userClients of Array.from(clientsByUserId.values())) {
    for (const client of Array.from(userClients)) {
      removeClientRecord(client);
      try {
        client.res.end();
      } catch {
        // Ignore closed stream
      }
    }
  }
  clientsByUserId.clear();
  totalConnectedClients = 0;

  if (redisSubscriberClient) {
    try {
      if (subscriberSubscribed && typeof redisSubscriberClient.unsubscribe === "function") {
        await redisSubscriberClient.unsubscribe(SECURITY_ALERT_PUBSUB_CHANNEL);
      }
      if (redisSubscriberClient.isOpen && typeof redisSubscriberClient.quit === "function") {
        await redisSubscriberClient.quit();
      }
    } catch {
      // Ignore shutdown cleanup failures
    }
  }
  redisSubscriberClient = null;
  subscriberSubscribed = false;
  subscriberInitPromise = null;
};

export const resetSecurityAlertSseForTest = async () => {
  await shutdownSecurityAlertSse();
  recentAlertsMemory.length = 0;
  sseCooldownMemory.clear();
  locallyEmittedAlertIds.length = 0;
  locallyEmittedAlertIdSet.clear();
};
