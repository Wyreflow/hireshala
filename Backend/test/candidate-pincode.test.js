import test from "node:test";
import assert from "node:assert/strict";

process.env.SKIP_DB_CONNECTION = "true";
process.env.JWT_SECRET = "test-secret";

const { default: candidateService } = await import(
  "../src/modules/candidate/services/candidate.service.js"
);
const { default: candidateController } = await import(
  "../src/modules/candidate/controllers/candidate.controller.js"
);
const { default: candidateRouter } = await import(
  "../src/modules/candidate/routes/candidate.routes.js"
);

test("lookupPincode rejects invalid PIN format without calling external API", async () => {
  let called = false;
  const result = await candidateService.lookupPincode("123", async () => {
    called = true;
    return { ok: true, json: async () => [] };
  });

  assert.equal(called, false);
  assert.deepEqual(result, { valid: false, state: null, districts: [], cities: [] });
});

test("lookupPincode resolves valid PIN code and caches subsequent calls", async () => {
  let fetchCalls = 0;
  const mockFetch = async () => {
    fetchCalls += 1;
    return {
      ok: true,
      json: async () => [
        {
          Status: "Success",
          PostOffice: [
            { State: "Uttar Pradesh", District: "Gautam Buddha Nagar", Block: "Bisrakh", Name: "Noida Sector 62", Division: "Ghaziabad" },
            { State: "Uttar Pradesh", District: "Gautam Buddha Nagar", Block: "NA", Name: "Noida", Division: "Ghaziabad" },
          ],
        },
      ],
    };
  };

  const first = await candidateService.lookupPincode("201306", mockFetch);
  const second = await candidateService.lookupPincode("201306", mockFetch);

  assert.equal(fetchCalls, 1);
  assert.equal(first.valid, true);
  assert.equal(first.state, "Uttar Pradesh");
  assert.deepEqual(first.districts, ["Gautam Buddha Nagar"]);
  assert.ok(first.cities.includes("Noida"));
  assert.deepEqual(second, first);
});

test("lookupPincode treats valid 6-digit PINs missing from India Post API (e.g. 462021) as unverified and handles network failure gracefully", async () => {
  const notFound462021 = await candidateService.lookupPincode("462021", async () => ({
    ok: true,
    json: async () => [{ Message: "No records found", Status: "Error", PostOffice: null }],
  }));
  assert.deepEqual(notFound462021, { valid: null, state: null, districts: [], cities: [] });

  const notFound404 = await candidateService.lookupPincode("462021", async () => ({
    ok: true,
    json: async () => [{ Status: "404" }],
  }));
  assert.equal(notFound404.valid, null);

  const invalidLeadingZero = await candidateService.lookupPincode("062021", async () => {
    throw new Error("Should not call external API for invalid format");
  });
  assert.equal(invalidLeadingZero.valid, false);

  const unavailable = await candidateService.lookupPincode("201301", async () => {
    throw new Error("Network down");
  });
  assert.equal(unavailable.valid, null);
});

test("candidateController.lookupPincode returns 200 and route is registered", async () => {
  const originalLookup = candidateService.lookupPincode;
  candidateService.lookupPincode = async () => ({
    valid: true,
    state: "Uttar Pradesh",
    districts: ["Gautam Buddha Nagar"],
    cities: ["Noida"],
  });

  try {
    let statusCode;
    let payload;
    await candidateController.lookupPincode(
      { params: { pincode: "201306" } },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(body) {
          payload = body;
          return this;
        },
      },
      () => {},
    );

    assert.equal(statusCode, 200);
    assert.equal(payload.data.valid, true);
    assert.equal(payload.data.state, "Uttar Pradesh");
  } finally {
    candidateService.lookupPincode = originalLookup;
  }

  const hasRoute = candidateRouter.stack.some(
    (layer) => layer.route?.path === "/pincode/:pincode" && layer.route?.methods?.get,
  );
  assert.equal(hasRoute, true);
});
