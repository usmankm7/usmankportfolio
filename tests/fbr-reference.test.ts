import assert from "node:assert/strict";
import { test } from "node:test";

import {
  clearReferenceCache,
  formatSroReferenceDate,
  lookupRegistrationType,
  validateInvoiceReferences,
} from "../src/lib/fbr/reference";
import { createSampleInvoice } from "../src/lib/fbr/sandbox";
import type { ReferenceValidationResult } from "../src/lib/fbr/types";
import {
  installFetchMock,
  referenceFixture,
  type ReferenceOverrides,
} from "./helpers";

function setupReferenceMock(overrides: ReferenceOverrides = {}) {
  return installFetchMock((url, init) => {
    const result = referenceFixture(url, overrides, init);
    if (result) return result;
    return { status: 404, body: { error: `Unexpected fetch ${url}` } };
  });
}

function findError(
  result: ReferenceValidationResult,
  field: string,
  code?: string
) {
  return result.errors.find(
    (issue) =>
      issue.field === field && (code === undefined || issue.code === code)
  );
}

test("valid sandbox sample passes reference validation", async () => {
  clearReferenceCache();
  const mock = setupReferenceMock();
  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.deepEqual(result.suggestions, {});

    for (const check of [
      "documentType",
      "provinces",
      "buyerRegistrationType",
      "items.hsCode",
      "items.uoM",
      "items.saleType",
      "items.rate",
    ]) {
      assert.ok(result.checked.includes(check), `missing check ${check}`);
    }

    const hsCall = mock.requests.find((request) =>
      request.url.includes("/pdi/v2/HS_UOM")
    );
    assert.ok(hsCall);
    const hsUrl = new URL(hsCall.url);
    assert.equal(hsUrl.searchParams.get("hs_code"), "0101.2100");
    assert.equal(hsUrl.searchParams.get("annexure_id"), "3");

    const rateCall = mock.requests.find((request) =>
      request.url.includes("/pdi/v2/SaleTypeToRate")
    );
    assert.ok(rateCall);
    const rateUrl = new URL(rateCall.url);
    assert.equal(rateUrl.searchParams.get("transTypeId"), "75");
    assert.equal(rateUrl.searchParams.get("date"), "16-Dec-2026");

    const registrationCall = mock.requests.find((request) =>
      request.url.includes("/dist/v1/Get_Reg_Type")
    );
    assert.ok(registrationCall);
    assert.equal(registrationCall.init?.method, "POST");
    assert.equal(
      registrationCall.init?.body,
      JSON.stringify({ Registration_No: "7654321" })
    );
  } finally {
    mock.restore();
  }
});

test("mismatched province, HS code, UoM, sale type, rate, buyer registration and scenario are reported", async () => {
  clearReferenceCache();
  const mock = setupReferenceMock({
    hsUom: (url) => {
      const hsCode = url.searchParams.get("hs_code");
      return {
        body:
          hsCode === "0000.0000"
            ? []
            : [{ uoM_ID: 13, description: "KG" }],
      };
    },
    registration: {
      body: {
        statuscode: "01",
        REGISTRATION_NO: "7654321",
        REGISTRATION_TYPE: "Unregistered",
      },
    },
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    invoice.sellerProvince = "Atlantis";
    invoice.buyerRegistrationType = "Registered";
    invoice.scenarioId = "SN001";
    const baseItem = invoice.items[0];
    invoice.items = [
      { ...baseItem, hsCode: "0000.0000" },
      { ...baseItem },
      { ...baseItem, saleType: "Imaginary Sale Type" },
      { ...baseItem, rate: "99%" },
    ];

    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.equal(result.ok, false);
    assert.ok(findError(result, "sellerProvince"));
    assert.ok(findError(result, "items[0].hsCode", "0052"));
    assert.ok(findError(result, "items[1].uoM", "0099"));
    assert.match(
      findError(result, "items[1].uoM", "0099")?.message ?? "",
      /Allowed UoM: KG/
    );
    assert.ok(findError(result, "items[2].saleType", "0013"));
    assert.ok(findError(result, "items[3].rate", "0046"));
    assert.match(
      findError(result, "items[3].rate", "0046")?.message ?? "",
      /Allowed rates: 18%/
    );
    assert.ok(findError(result, "buyerRegistrationType", "0053"));
    assert.match(
      findError(result, "buyerRegistrationType", "0053")?.message ?? "",
      /Get_Reg_Type reports buyer 7654321 as "Unregistered"/
    );
    const scenarioError = findError(result, "scenarioId");
    assert.ok(scenarioError);
    assert.match(scenarioError.message, /SN001 requires a registered buyer/);
    assert.match(scenarioError.message, /Use SN002 instead/);
    assert.equal(result.suggestions.buyerRegistrationType, "Unregistered");
    assert.equal(result.suggestions.scenarioId, "SN002");
  } finally {
    mock.restore();
  }
});

test("reference API outages become warnings instead of blocking errors", async () => {
  clearReferenceCache();
  const mock = installFetchMock(() => {
    throw new Error("reference outage");
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.ok(result.warnings.length >= 5);
    assert.ok(
      result.warnings.some((warning) =>
        warning.message.includes("reference outage")
      )
    );
  } finally {
    mock.restore();
  }
});

test("SRO schedule and item checks use the correct reference parameters", async () => {
  clearReferenceCache();
  assert.equal(formatSroReferenceDate("2026-12-16"), "16-Dec-2026");
  assert.equal(formatSroReferenceDate("24-Feb-2024"), "24-Feb-2024");
  assert.equal(formatSroReferenceDate("not-a-date"), "not-a-date");

  const mock = setupReferenceMock();
  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    invoice.items[0].sroScheduleNo = "EIGHTH SCHEDULE Table 1";
    invoice.items[0].sroItemSerialNo = "56";

    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.warnings, []);
    assert.ok(result.checked.includes("items.sroSchedule"));
    assert.ok(result.checked.includes("items.sroItemSerialNo"));

    const sroCall = mock.requests.find((request) =>
      request.url.includes("/pdi/v1/SroSchedule")
    );
    assert.ok(sroCall);
    const sroUrl = new URL(sroCall.url);
    assert.equal(sroUrl.searchParams.get("rate_id"), "728");
    assert.equal(sroUrl.searchParams.get("date"), "16-Dec-2026");
    assert.equal(sroUrl.searchParams.get("origination_supplier_csv"), "1");

    const sroItemCall = mock.requests.find((request) =>
      request.url.includes("/pdi/v2/SROItem")
    );
    assert.ok(sroItemCall);
    const sroItemUrl = new URL(sroItemCall.url);
    assert.equal(sroItemUrl.searchParams.get("date"), "2026-12-16");
    assert.equal(sroItemUrl.searchParams.get("sro_id"), "444");
  } finally {
    mock.restore();
  }
});

test("unknown SRO schedule and serial numbers are reported", async () => {
  clearReferenceCache();
  const mock = setupReferenceMock();
  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    invoice.items[0].sroScheduleNo = "SRO999";

    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.equal(result.ok, false);
    const scheduleError = findError(result, "items[0].sroScheduleNo", "0077");
    assert.ok(scheduleError);
    assert.match(scheduleError.message, /EIGHTH SCHEDULE Table 1/);
  } finally {
    mock.restore();
  }

  clearReferenceCache();
  const mockItem = setupReferenceMock({
    sroItems: { body: [{ srO_ITEM_ID: 1, srO_ITEM_DESC: "1" }] },
  });
  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    invoice.items[0].sroScheduleNo = "EIGHTH SCHEDULE Table 1";
    invoice.items[0].sroItemSerialNo = "56";

    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.equal(result.ok, false);
    assert.ok(findError(result, "items[0].sroItemSerialNo", "0078"));
  } finally {
    mockItem.restore();
  }
});

test("lookupRegistrationType normalizes types and accepts JSON with HTTP 500", async () => {
  clearReferenceCache();
  const mock = installFetchMock((url) => {
    if (url.includes("/dist/v1/Get_Reg_Type")) {
      return {
        status: 500,
        body: {
          statuscode: "01",
          REGISTRATION_NO: "7262904",
          REGISTRATION_TYPE: "unregistered",
        },
      };
    }
    return { status: 404, body: {} };
  });

  try {
    const lookup = await lookupRegistrationType("7262904", "test-token");
    assert.equal(lookup.registrationNo, "7262904");
    assert.equal(lookup.registrationType, "Unregistered");
    assert.equal(lookup.rawType, "unregistered");
  } finally {
    mock.restore();
  }

  clearReferenceCache();
  const mockRegistered = installFetchMock(() => ({
    body: {
      statuscode: "00",
      REGISTRATION_NO: "1234567",
      REGISTRATION_TYPE: "Registered",
    },
  }));
  try {
    const lookup = await lookupRegistrationType("1234567", "test-token");
    assert.equal(lookup.registrationType, "Registered");
  } finally {
    mockRegistered.restore();
  }

  clearReferenceCache();
  const mockUnknown = installFetchMock(() => ({
    body: {
      statuscode: "99",
      REGISTRATION_NO: "1234567",
      REGISTRATION_TYPE: "Something else",
    },
  }));
  try {
    await assert.rejects(
      () => lookupRegistrationType("1234567", "test-token"),
      /unknown registration type/i
    );
  } finally {
    mockUnknown.restore();
  }
});

test("service HS codes missing from HS_UOM warn instead of failing", async () => {
  clearReferenceCache();
  const mock = setupReferenceMock({
    hsUom: { body: [] },
    transactionTypes: {
      body: [
        { transactioN_TYPE_ID: 22, transactioN_DESC: "Services (FED in ST Mode)" },
      ],
    },
    rates: { body: [{ ratE_ID: 41, ratE_DESC: "8%", ratE_VALUE: 8 }] },
  });
  try {
    const invoice = createSampleInvoice({
      date: "2026-12-16",
      scenarioId: "SN018",
    });
    delete invoice.scenarioId;
    const result = await validateInvoiceReferences(invoice, {
      token: "test-token",
    });

    assert.deepEqual(result.errors, []);
    assert.equal(result.warnings[0]?.field, "items[0].hsCode");
    assert.equal(result.suggestions.scenarioId, "SN018");
  } finally {
    mock.restore();
  }
});
