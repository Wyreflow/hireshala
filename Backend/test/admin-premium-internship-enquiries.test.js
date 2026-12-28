import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

import premiumManagementController from "../src/modules/admin/premium-management/controllers/premium-management.controller.js";
import premiumManagementService from "../src/modules/admin/premium-management/services/premium-management.service.js";
import premiumManagementRepository from "../src/modules/admin/premium-management/repositories/premium-management.repository.js";

const createMockRes = () => {
  const res = {
    statusCode: null,
    responseObj: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.responseObj = obj;
      return this;
    },
    setHeader(key, value) {
      this.headers[key] = value;
      return this;
    },
    send(data) {
      this.sentData = data;
      return this;
    },
  };
  return res;
};

/* -------------------------------------------------------------------------- */
/*                         CONTROLLER UNIT TESTS                              */
/* -------------------------------------------------------------------------- */

test("controller: getPremiumInternshipEnquiries parses query defaults and returns ApiResponse", async () => {
  const originalServiceMethod = premiumManagementService.getPremiumInternshipEnquiries;
  let serviceArgs = null;

  try {
    premiumManagementService.getPremiumInternshipEnquiries = async (page, limit, filters) => {
      serviceArgs = { page, limit, filters };
      return {
        enquiries: [],
        pagination: { page, limit, totalRecords: 0, totalPages: 0 },
      };
    };

    const req = { query: {} };
    const res = createMockRes();
    let nextCalled = false;

    await premiumManagementController.getPremiumInternshipEnquiries(req, res, (err) => {
      if (err) nextCalled = true;
    });

    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 200);
    assert.equal(res.responseObj.success, true);
    assert.equal(res.responseObj.message, "Premium internship enquiries fetched successfully");
    assert.deepEqual(serviceArgs, {
      page: 1,
      limit: 10,
      filters: {
        search: undefined,
        status: undefined,
        fromDate: undefined,
        toDate: undefined,
      },
    });
  } finally {
    premiumManagementService.getPremiumInternshipEnquiries = originalServiceMethod;
  }
});

test("controller: getPremiumInternshipEnquiries parses valid page/limit and forwards query filters", async () => {
  const originalServiceMethod = premiumManagementService.getPremiumInternshipEnquiries;
  let serviceArgs = null;

  try {
    const mockResult = {
      enquiries: [{ _id: "enq-1", fullName: "John Doe" }],
      pagination: { page: 3, limit: 25, totalRecords: 50, totalPages: 2 },
    };

    premiumManagementService.getPremiumInternshipEnquiries = async (page, limit, filters) => {
      serviceArgs = { page, limit, filters };
      return mockResult;
    };

    const req = {
      query: {
        page: "3",
        limit: "25",
        search: "tech intern",
        status: "PENDING",
        fromDate: "2026-01-01",
        toDate: "2026-01-31",
      },
    };
    const res = createMockRes();

    await premiumManagementController.getPremiumInternshipEnquiries(req, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(res.responseObj.success, true);
    assert.deepEqual(res.responseObj.data, mockResult);
    assert.deepEqual(serviceArgs, {
      page: 3,
      limit: 25,
      filters: {
        search: "tech intern",
        status: "PENDING",
        fromDate: "2026-01-01",
        toDate: "2026-01-31",
      },
    });
  } finally {
    premiumManagementService.getPremiumInternshipEnquiries = originalServiceMethod;
  }
});

test("controller: getPremiumInternshipEnquiries clamps limit to max 100", async () => {
  const originalServiceMethod = premiumManagementService.getPremiumInternshipEnquiries;
  let serviceArgs = null;

  try {
    premiumManagementService.getPremiumInternshipEnquiries = async (page, limit, filters) => {
      serviceArgs = { page, limit, filters };
      return { enquiries: [], pagination: { page, limit, totalRecords: 0, totalPages: 0 } };
    };

    const req = { query: { page: "2", limit: "250" } };
    const res = createMockRes();

    await premiumManagementController.getPremiumInternshipEnquiries(req, res, () => {});

    assert.equal(res.statusCode, 200);
    assert.equal(serviceArgs.limit, 100);
    assert.equal(serviceArgs.page, 2);
  } finally {
    premiumManagementService.getPremiumInternshipEnquiries = originalServiceMethod;
  }
});

test("controller: getPremiumInternshipEnquiries clamps limit to min 1 on negative values and defaults on zero/invalid", async () => {
  const originalServiceMethod = premiumManagementService.getPremiumInternshipEnquiries;
  let serviceArgs = null;

  try {
    premiumManagementService.getPremiumInternshipEnquiries = async (page, limit, filters) => {
      serviceArgs = { page, limit, filters };
      return { enquiries: [], pagination: { page, limit, totalRecords: 0, totalPages: 0 } };
    };

    // Negative limit clamped to 1
    const req1 = { query: { limit: "-5" } };
    const res1 = createMockRes();
    await premiumManagementController.getPremiumInternshipEnquiries(req1, res1, () => {});
    assert.equal(serviceArgs.limit, 1);

    // Limit of "0" defaults to 10 via (0 || 10)
    const req2 = { query: { limit: "0" } };
    const res2 = createMockRes();
    await premiumManagementController.getPremiumInternshipEnquiries(req2, res2, () => {});
    assert.equal(serviceArgs.limit, 10);

    // Non-numeric limit defaults to 10
    const req3 = { query: { limit: "unparseable" } };
    const res3 = createMockRes();
    await premiumManagementController.getPremiumInternshipEnquiries(req3, res3, () => {});
    assert.equal(serviceArgs.limit, 10);
  } finally {
    premiumManagementService.getPremiumInternshipEnquiries = originalServiceMethod;
  }
});

test("controller: getPremiumInternshipEnquiries clamps page to min 1 on zero, negative, or invalid values", async () => {
  const originalServiceMethod = premiumManagementService.getPremiumInternshipEnquiries;
  let serviceArgs = null;

  try {
    premiumManagementService.getPremiumInternshipEnquiries = async (page, limit, filters) => {
      serviceArgs = { page, limit, filters };
      return { enquiries: [], pagination: { page, limit, totalRecords: 0, totalPages: 0 } };
    };

    // Page "0" falls back to 1 via (0 || 1)
    const req1 = { query: { page: "0" } };
    const res1 = createMockRes();
    await premiumManagementController.getPremiumInternshipEnquiries(req1, res1, () => {});
    assert.equal(serviceArgs.page, 1);

    // Negative page clamped to 1 via Math.max(-10, 1)
    const req2 = { query: { page: "-10" } };
    const res2 = createMockRes();
    await premiumManagementController.getPremiumInternshipEnquiries(req2, res2, () => {});
    assert.equal(serviceArgs.page, 1);

    // Non-numeric page falls back to 1 via (NaN || 1)
    const req3 = { query: { page: "abc" } };
    const res3 = createMockRes();
    await premiumManagementController.getPremiumInternshipEnquiries(req3, res3, () => {});
    assert.equal(serviceArgs.page, 1);
  } finally {
    premiumManagementService.getPremiumInternshipEnquiries = originalServiceMethod;
  }
});

test("controller: getPremiumInternshipEnquiries forwards service errors to next", async () => {
  const originalServiceMethod = premiumManagementService.getPremiumInternshipEnquiries;

  try {
    premiumManagementService.getPremiumInternshipEnquiries = async () => {
      throw new Error("Service execution failed");
    };

    const req = { query: {} };
    const res = createMockRes();
    let capturedErr = null;

    await premiumManagementController.getPremiumInternshipEnquiries(req, res, (err) => {
      capturedErr = err;
    });

    assert.ok(capturedErr);
    assert.equal(capturedErr.message, "Service execution failed");
  } finally {
    premiumManagementService.getPremiumInternshipEnquiries = originalServiceMethod;
  }
});

/* -------------------------------------------------------------------------- */
/*                           SERVICE UNIT TESTS                               */
/* -------------------------------------------------------------------------- */

test("service: getPremiumInternshipEnquiries applies default arguments and calls repository with PREMIUM_INTERNSHIP", async () => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  const originalFindStudentIdsByEmails = premiumManagementRepository.findStudentIdsByEmails;
  let repoArgs = null;

  try {
    premiumManagementRepository.findEnquiries = async (program, options) => {
      repoArgs = { program, options };
      return {
        enquiries: [{ enquiryId: "ENQ001", fullName: "Jane Smith" }],
        total: 1,
      };
    };
    premiumManagementRepository.findStudentIdsByEmails = async () => [];

    const result = await premiumManagementService.getPremiumInternshipEnquiries();

    assert.equal(repoArgs.program, "PREMIUM_INTERNSHIP");
    assert.deepEqual(repoArgs.options, { page: 1, limit: 10 });
    assert.deepEqual(result, {
      enquiries: [
        {
          enquiryId: "ENQ001",
          fullName: "Jane Smith",
          studentId: "",
          resolvedAt: null,
          pendingDays: 0,
        },
      ],
      pagination: {
        page: 1,
        limit: 10,
        totalRecords: 1,
        totalPages: 1,
      },
    });
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
    premiumManagementRepository.findStudentIdsByEmails = originalFindStudentIdsByEmails;
  }
});

test("service: getPremiumInternshipEnquiries forwards custom pagination and filters to repository", async () => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  const originalFindStudentIdsByEmails = premiumManagementRepository.findStudentIdsByEmails;
  let repoArgs = null;

  try {
    premiumManagementRepository.findEnquiries = async (program, options) => {
      repoArgs = { program, options };
      return {
        enquiries: [
          { enquiryId: "ENQ001", fullName: "Jane Smith" },
          { enquiryId: "ENQ002", fullName: "Bob Wilson" },
        ],
        total: 25,
      };
    };
    premiumManagementRepository.findStudentIdsByEmails = async () => [];

    const filters = {
      search: "engineering",
      status: "RESOLVED",
      fromDate: "2026-02-01",
      toDate: "2026-02-28",
    };

    const result = await premiumManagementService.getPremiumInternshipEnquiries(2, 10, filters);

    assert.equal(repoArgs.program, "PREMIUM_INTERNSHIP");
    assert.deepEqual(repoArgs.options, {
      page: 2,
      limit: 10,
      search: "engineering",
      status: "RESOLVED",
      fromDate: "2026-02-01",
      toDate: "2026-02-28",
    });

    assert.deepEqual(result.pagination, {
      page: 2,
      limit: 10,
      totalRecords: 25,
      totalPages: 3,
    });
    assert.equal(result.enquiries.length, 2);
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
    premiumManagementRepository.findStudentIdsByEmails = originalFindStudentIdsByEmails;
  }
});

test("service: getPremiumInternshipEnquiries handles total 0 pagination calculation", async () => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  const originalFindStudentIdsByEmails = premiumManagementRepository.findStudentIdsByEmails;

  try {
    premiumManagementRepository.findEnquiries = async () => ({
      enquiries: [],
      total: 0,
    });
    premiumManagementRepository.findStudentIdsByEmails = async () => [];

    const result = await premiumManagementService.getPremiumInternshipEnquiries(1, 10, {});

    assert.deepEqual(result.pagination, {
      page: 1,
      limit: 10,
      totalRecords: 0,
      totalPages: 0,
    });
    assert.deepEqual(result.enquiries, []);
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
    premiumManagementRepository.findStudentIdsByEmails = originalFindStudentIdsByEmails;
  }
});

test("service: getPremiumInternshipEnquiries propagates repository errors", async () => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  const originalFindStudentIdsByEmails = premiumManagementRepository.findStudentIdsByEmails;

  try {
    premiumManagementRepository.findEnquiries = async () => {
      throw new Error("Repository query failed");
    };

    await assert.rejects(
      () => premiumManagementService.getPremiumInternshipEnquiries(1, 10, {}),
      /Repository query failed/
    );
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
    premiumManagementRepository.findStudentIdsByEmails = originalFindStudentIdsByEmails;
  }
});

test("service: premium internship enquiry list attaches student IDs by matching email", async (t) => {
  const originalFindEnquiries = premiumManagementRepository.findEnquiries;
  const originalFindStudentIdsByEmails = premiumManagementRepository.findStudentIdsByEmails;

  try {
    premiumManagementRepository.findEnquiries = async () => ({
      enquiries: [{ email: "jane@example.com", fullName: "Jane" }, { email: "unknown@example.com" }],
      total: 2,
    });

    await t.test("service: premium internship detail and status operations resolve by ticket ID", async () => {
      const originalFindEnquiryByTicketId = premiumManagementRepository.findEnquiryByTicketId;
      const originalUpdateEnquiryStatus = premiumManagementRepository.updateEnquiryStatus;
      const calls = [];

      try {
        premiumManagementRepository.findEnquiryByTicketId = async (program, ticketId) => {
          calls.push(["find", program, ticketId]);
          return { ticketId, program, status: "PENDING" };
        };
        premiumManagementRepository.updateEnquiryStatus = async (program, ticketId, status) => {
          calls.push(["update", program, ticketId, status]);
          return { ticketId, program, status };
        };

        await premiumManagementService.getPremiumInternshipEnquiryById("#TK-12345");
        await premiumManagementService.updatePremiumInternshipEnquiryStatus("#TK-12345", "RESOLVED");

        assert.deepEqual(calls, [
          ["find", "PREMIUM_INTERNSHIP", "#TK-12345"],
          ["update", "PREMIUM_INTERNSHIP", "#TK-12345", "RESOLVED"],
        ]);
      } finally {
        premiumManagementRepository.findEnquiryByTicketId = originalFindEnquiryByTicketId;
        premiumManagementRepository.updateEnquiryStatus = originalUpdateEnquiryStatus;
      }
    });
    premiumManagementRepository.findStudentIdsByEmails = async (emails) => {
      assert.deepEqual(emails, ["jane@example.com", "unknown@example.com"]);
      return [{ email: "jane@example.com", studentId: "STU-1001" }];
    };

    const result = await premiumManagementService.getPremiumInternshipEnquiries();
    assert.deepEqual(result.enquiries.map(({ studentId }) => studentId), ["STU-1001", ""]);
  } finally {
    premiumManagementRepository.findEnquiries = originalFindEnquiries;
    premiumManagementRepository.findStudentIdsByEmails = originalFindStudentIdsByEmails;
  }
});
