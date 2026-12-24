import assert from "node:assert/strict";
import { test } from "node:test";

import { FBR_ENDPOINTS } from "../src/lib/fbr/endpoints";
import {
  createSampleInvoice,
  formatKarachiDate,
  getServiceScenarioId,
} from "../src/lib/fbr/sandbox";

test("formatKarachiDate uses Asia/Karachi rather than UTC", () => {
  assert.equal(
    formatKarachiDate(new Date("2026-12-16T18:59:59.000Z")),
    "2026-12-16"
  );
  assert.equal(
    formatKarachiDate(new Date("2026-12-16T20:00:00.000Z")),
    "2026-12-17"
  );
});

test("sandbox sample invoice keeps seller details and scenario SN002", () => {
  const invoice = createSampleInvoice({
    date: new Date("2026-12-16T20:00:00.000Z"),
  });

  assert.equal(invoice.invoiceDate, "2026-12-17");
  assert.equal(invoice.sellerNTNCNIC, "7262904");
  assert.equal(invoice.sellerBusinessName, "M/S Muhammad Ayub Khan");
  assert.equal(invoice.buyerRegistrationType, "Unregistered");
  assert.equal(invoice.scenarioId, "SN002");
  assert.equal(invoice.items.length, 1);
  assert.equal(invoice.items[0].hsCode, "0101.2100");
  assert.equal(invoice.items[0].uoM, "Numbers, pieces, units");
  assert.equal(
    invoice.items[0].saleType,
    "Goods at standard rate (default)"
  );
  assert.equal(typeof invoice.items[0].rate, "string");
});

test("production sample invoice omits scenarioId", () => {
  const invoice = createSampleInvoice({
    environment: "production",
    date: "2026-12-16",
  });

  assert.equal("scenarioId" in invoice, false);
  assert.equal(invoice.invoiceDate, "2026-12-16");
  assert.equal(invoice.sellerNTNCNIC, "7262904");
  assert.equal(
    invoice.sellerBusinessName,
    "M/S Muhammad Ayub Khan"
  );
});

test("sandbox and production endpoints match the PRAL specification", () => {
  assert.equal(
    FBR_ENDPOINTS.sandbox.submit,
    "https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb"
  );
  assert.equal(
    FBR_ENDPOINTS.sandbox.validate,
    "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata_sb"
  );
  assert.equal(
    FBR_ENDPOINTS.production.submit,
    "https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata"
  );
  assert.equal(
    FBR_ENDPOINTS.production.validate,
    "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata"
  );
});

test("service samples carry matching scenario, sale type and totals", () => {
  for (const [scenarioId, saleType] of [
    ["SN018", "Services (FED in ST Mode)"],
    ["SN019", "Services"],
  ] as const) {
    const invoice = createSampleInvoice({ scenarioId });
    const [item] = invoice.items;

    assert.equal(invoice.scenarioId, scenarioId);
    assert.equal(item.saleType, saleType);
    assert.match(item.hsCode, /^98/);
    assert.equal(
      item.salesTaxApplicable,
      (item.valueSalesExcludingST * Number.parseFloat(item.rate)) / 100
    );
    assert.equal(
      item.totalValues,
      item.valueSalesExcludingST + item.salesTaxApplicable
    );
    assert.equal(getServiceScenarioId(invoice.items), scenarioId);
  }
});

test("getServiceScenarioId ignores goods, mixed and missing items", () => {
  const goods = createSampleInvoice().items;
  const services = createSampleInvoice({ scenarioId: "SN019" }).items;

  assert.equal(getServiceScenarioId(goods), null);
  assert.equal(getServiceScenarioId([...goods, ...services]), null);
  assert.equal(getServiceScenarioId([]), null);
  assert.equal(getServiceScenarioId(undefined), null);
});
