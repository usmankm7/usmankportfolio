import assert from "node:assert/strict";
import { test } from "node:test";

import {
  computeLine,
  computeTotals,
  createDraft,
  createExampleDraft,
  createLine,
  getRateKind,
  interpretSend,
  normalizeRegistrationNumber,
  parseAmount,
  toFbrInvoice,
  validateDraft,
  type InvoiceDraft,
} from "../src/lib/fbr/invoice-draft";
import { evaluateFbrResponse } from "../src/lib/fbr/response";
import {
  isLikelyScheduleEntry,
  SERVICE_CODES,
} from "../src/lib/fbr/service-codes";
import type { FbrProxyResponse } from "../src/lib/fbr/types";
import { itemInvalidResponse, validSubmitResponse, validValidateResponse } from "./helpers";

const RATES = {
  fifteen: { rateId: 614, description: "15%", value: 15 },
  sixteen: { rateId: 22, description: "16%", value: 16 },
  exempt: { rateId: 28, description: "Exempt", value: 0 },
  sqy: { rateId: 281, description: "50/SqY", value: 50 },
  bill: { rateId: 717, description: "Rs.1000", value: 1000 },
};
const SELLER = {
  sellerNTNCNIC: "1234567",
  sellerBusinessName: "Second Company",
  sellerProvince: "Punjab",
  sellerAddress: "Test Address",
};
const context = {
  today: "2026-12-30",
  sellerNumber: SELLER.sellerNTNCNIC,
  rateNeedsSchedule: (rateId: number) => rateId === RATES.fifteen.rateId,
};

const example = () =>
  createExampleDraft("2026-12-30", "Services", [RATES.fifteen, RATES.sixteen]);

function withLine(change: Partial<InvoiceDraft["lines"][number]>) {
  const draft = example();
  return { ...draft, lines: [{ ...draft.lines[0], ...change }] };
}

test("the example is complete, a new draft is not", () => {
  assert.deepEqual(validateDraft(example(), context), {});
  const errors = validateDraft(createDraft("2026-12-30", "Services"), context);
  for (const field of ["customer.name", "customer.registration", "lines.1.serviceCode", "lines.1.unitPrice", "lines.1.rate"]) {
    assert.ok(errors[field], field);
  }
});

test("numbers are read the way people type them", () => {
  assert.equal(parseAmount("1,25,000.50"), 125000.5);
  for (const bad of ["", "abc", "1.2.3", "-5", "1e3"]) assert.equal(parseAmount(bad), null, bad);
  assert.equal(normalizeRegistrationNumber("1234567-8"), "1234567");
  assert.equal(normalizeRegistrationNumber("35202-1234567-1"), "3520212345671");
});

test("tax follows FBR's percentage, exempt and fixed rates", () => {
  const line = { ...createLine("1"), quantity: "2", unitPrice: "1000", discount: "500" };
  assert.deepEqual(computeLine({ ...line, rate: RATES.fifteen }), {
    value: 1500, salesTax: 225, otherTaxes: 0, total: 1725,
  });
  assert.equal(computeLine({ ...line, rate: RATES.exempt }).salesTax, 0);
  assert.equal(computeLine({ ...line, rate: RATES.bill }).salesTax, 2000);
  assert.equal(computeLine({ ...line, rate: RATES.sqy }).salesTax, 100);
  assert.deepEqual(getRateKind(RATES.bill), { kind: "fixed", amount: 1000, unit: "Bill of lading" });
  assert.equal(
    computeLine({ ...line, quantity: "1", unitPrice: "1.005", discount: "", rate: RATES.exempt }).value,
    1.01
  );
});

test("totals add up line by line and only registered customers withhold", () => {
  const draft = example();
  draft.lines.push({ ...createLine("2", draft.lines[0]), description: "Site visit", unitPrice: "0.05", furtherTax: "10" });
  draft.withheld = true;
  let totals = computeTotals(draft);
  assert.equal(totals.total, 116010.06);
  assert.equal(totals.withheld, 0);
  assert.equal(toFbrInvoice(draft, SELLER).items[0].salesTaxWithheldAtSource, 0);

  draft.customer.registration = "Registered";
  totals = computeTotals(draft);
  assert.equal(totals.withheld, 16000.01);
  assert.equal(totals.payable, 100010.05);
  assert.equal(toFbrInvoice(draft, SELLER).items[0].salesTaxWithheldAtSource, 16000);
});

test("rules FBR enforces are caught before sending", () => {
  const errorsFor = (draft: InvoiceDraft) => validateDraft(draft, context);
  assert.ok(errorsFor(withLine({ rate: RATES.fifteen }))["lines.1.schedule"]);
  assert.ok(errorsFor(withLine({ rate: RATES.fifteen, schedule: "ICTO TABLE I" }))["lines.1.scheduleEntry"]);
  assert.ok(errorsFor(withLine({ rate: RATES.sqy }))["lines.1.unit"]);
  assert.equal(errorsFor(withLine({ rate: RATES.sqy, unit: "SqY" }))["lines.1.unit"], undefined);
  assert.ok(errorsFor(withLine({ discount: "100000" }))["lines.1.discount"]);
  assert.ok(errorsFor({ ...example(), date: "2026-12-31" }).date);
  assert.ok(
    validateDraft(example(), { ...context, rateNeedsSchedule: () => undefined })["lines.1.schedule"]
  );

  const own = example();
  own.customer.number = "1234567-8";
  assert.match(errorsFor(own)["customer.number"], /your own/);

  const twice = example();
  twice.lines.push({ ...twice.lines[0], id: "2", unitPrice: "5" });
  assert.match(errorsFor(twice)["lines.2.description"], /same service/);
});

test("the payload carries FBR's exact rate text and the seller", () => {
  const invoice = toFbrInvoice(withLine({ rate: RATES.fifteen, schedule: "ICTO TABLE I", scheduleEntry: "12" }), SELLER);
  assert.equal(invoice.sellerNTNCNIC, "1234567");
  assert.equal(invoice.scenarioId, undefined);
  const [item] = invoice.items;
  assert.equal(item.rate, "15%");
  assert.equal(item.sroItemSerialNo, "12");
  assert.equal(item.totalValues, 115000);
});

function reply(response: unknown, extra: object = {}): FbrProxyResponse {
  return {
    ok: true, requestId: "r", mode: "submit", environment: "sandbox", endpoint: "",
    upstreamStatus: 200, durationMs: 1, response, evaluation: evaluateFbrResponse(response), notes: [],
    ...extra,
  } as FbrProxyResponse;
}

test("answers become a clear next step", () => {
  const draft = example();
  assert.equal(interpretSend("validate", reply(validValidateResponse), draft).kind, "passed");

  const accepted = interpretSend("submit", reply(validSubmitResponse), draft);
  assert.ok(accepted.kind === "accepted");
  assert.equal(accepted.invoiceNumber, "7262904DIQ0WRXV256378");

  const rejected = interpretSend("submit", reply(itemInvalidResponse), draft);
  assert.ok(rejected.kind === "rejected");
  assert.equal(rejected.problems[0].field, "lines.1.rate");
});

test("a submission without a clear answer is never treated as safe to resend", () => {
  const draft = example();
  const proxyError = (extra: object) =>
    ({ ok: false, requestId: "r", upstreamStatus: null, durationMs: 1, response: null, error: "x", ...extra }) as FbrProxyResponse;

  assert.equal(interpretSend("submit", null, draft).kind, "unknown");
  assert.equal(interpretSend("validate", null, draft).kind, "failed");
  assert.equal(interpretSend("submit", proxyError({ code: "FBR_TIMEOUT", possiblySent: true }), draft).kind, "unknown");
  assert.equal(interpretSend("submit", proxyError({ code: "FBR_RELAY_ERROR", possiblySent: false }), draft).kind, "failed");
  assert.equal(interpretSend("submit", proxyError({ code: "RATE_LIMITED" }), draft).kind, "failed");
  assert.equal(interpretSend("submit", proxyError({ code: "ACCESS_KEY_REQUIRED" }), draft).kind, "locked");
  assert.equal(interpretSend("submit", reply(null, { upstreamStatus: 500 }), draft).kind, "unknown");
  assert.equal(interpretSend("submit", reply(null, { upstreamStatus: 401 }), draft).kind, "failed");
  assert.equal(interpretSend("submit", reply(validValidateResponse), draft).kind, "unknown");
  assert.equal(
    interpretSend("submit", reply({ ...itemInvalidResponse, invoiceNumber: "X1" }), draft).kind,
    "unknown"
  );
});

test("service codes are unique and matched to Ordinance entries", () => {
  assert.equal(new Set(SERVICE_CODES.map(({ code }) => code)).size, SERVICE_CODES.length);
  assert.ok(SERVICE_CODES.every(({ code }) => /^98\d\d\.\d{4}$/.test(code)));
  assert.ok(isLikelyScheduleEntry("ICTO TABLE I", "12", "9815.5000"));
  assert.ok(isLikelyScheduleEntry("ICTO TABLE I", "23", "9820.1000"));
  assert.ok(!isLikelyScheduleEntry("ICTO TABLE I", "12", "9814.2000"));
  assert.ok(!isLikelyScheduleEntry("ICTO TABLE I", "12", ""));
});
