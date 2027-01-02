import AuditLog from "../models/auditLog.model.js";
import { escapeSearchTerm } from "../../../../utils/regex.util.js";

export const createAuditLog = async (data) => {
  return await AuditLog.create(data);
};

export const findAuditLogs = async ({
  search,
  action,
  module,
  userId,
  startDate,
  endDate,
  page = 1,
  limit = 10,
}) => {
  const query = {};

  const escaped = escapeSearchTerm(search);
  if (escaped) {
    query.$or = [
      { action: { $regex: escaped, $options: "i" } },
      { description: { $regex: escaped, $options: "i" } },
      { userName: { $regex: escaped, $options: "i" } },
      { userEmail: { $regex: escaped, $options: "i" } },
    ];
  }

  if (action) {
    query.action = action;
  }

  if (module) {
    query.module = module;
  }

  if (userId) {
    query.userId = userId;
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      query.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [logs, totalRecords] = await Promise.all([
    AuditLog.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    AuditLog.countDocuments(query),
  ]);

  return {
    logs,
    totalRecords,
  };
};

export const findAuditLogById = async (id) => {
  return await AuditLog.findById(id).lean();
};

export const getAuditLogStats = async () => {
  const [totalLogs, todayLogs] = await Promise.all([
    AuditLog.countDocuments(),
    AuditLog.countDocuments({
      createdAt: {
        $gte: new Date(new Date().setHours(0, 0, 0, 0)),
      },
    }),
  ]);

  return {
    totalLogs,
    todayLogs,
  };
};
