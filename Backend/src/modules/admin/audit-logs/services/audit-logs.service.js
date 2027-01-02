import {
  createAuditLog,
  findAuditLogs,
  findAuditLogById,
  getAuditLogStats,
} from "../repositories/audit-logs.repository.js";
import ApiError from "../../../../utils/apiError.util.js";
import { pickAllowedFields } from "../../../../utils/validation.util.js";

const ALLOWED_AUDIT_LOG_FIELDS = [
  "userId",
  "userName",
  "userRole",
  "userEmail",
  "action",
  "module",
  "description",
  "targetId",
  "targetType",
  "changes",
  "ipAddress",
  "userAgent",
  "status",
];

export const getAuditLogsService = async (params) => {
  const { page = 1, limit = 10 } = params;
  const { logs, totalRecords } = await findAuditLogs(params);
  const totalPages = Math.ceil(totalRecords / Number(limit)) || 1;

  return {
    logs,
    pagination: {
      currentPage: Number(page),
      limit: Number(limit),
      totalRecords,
      totalPages,
    },
  };
};

export const getAuditLogByIdService = async (id) => {
  const log = await findAuditLogById(id);
  if (!log) {
    throw new ApiError(404, "Audit log record not found.");
  }
  return log;
};

export const createAuditLogService = async (data) => {
  const sanitized = pickAllowedFields(data, ALLOWED_AUDIT_LOG_FIELDS);
  return await createAuditLog(sanitized);
};

export const getAuditLogStatsService = async () => {
  return await getAuditLogStats();
};
