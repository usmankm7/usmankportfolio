import assert from "node:assert/strict";
import { test } from "node:test";

import {
  evaluateFbrResponse,
  getFbrErrorDescription,
} from "../src/lib/fbr/response";

test("valid submit response with all items valid evaluates as valid", () => {
  const evaluation = evaluateFbrResponse({
    invoiceNumber: "7262904DIQ0WRXV256378",
    dated: "2026-12-16 16:04:30",
    validationResponse: {
      statusCode: "00",
      status: "Valid",
      error: "",
      invoiceStatuses: [
        {
          itemSNo: "1",
          statusCode: "00",
          status: "Valid",
          invoiceNo: "7262904DIQ0WRXV256378-1",
          errorCode: "",
          error: "",
        },
      ],
    },
  });

  assert.equal(evaluation.valid, true);
  assert.equal(evaluation.kind, "valid");
  assert.equal(evaluation.summary, "Valid");
  assert.equal(evaluation.invoiceNumber, "7262904DIQ0WRXV256378");
  assert.deepEqual(evaluation.issues, []);
});

test("statusCode 00 with status Invalid and item errors is not valid", () => {
  const evaluation = evaluateFbrResponse({
    dated: "2025-05-13 13:13:54",
    validationResponse: {
      statusCode: "00",
      status: "Invalid",
      errorCode: null,
      error: "",
      invoiceStatuses: [
        {
          itemSNo: "1",
          statusCode: "01",
          status: "Invalid",
          errorCode: "0046",
          error: "Provide rate.",
        },
      ],
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.kind, "invalid");
  assert.equal(evaluation.issues.length, 1);
  const issue = evaluation.issues[0];
  assert.equal(issue.scope, "item");
  assert.equal(issue.itemSNo, "1");
  assert.equal(issue.code, "0046");
  assert.equal(issue.message, "Provide rate.");
  assert.match(issue.friendly ?? "", /Rate is invalid/i);
});

test("top-level statusCode 00 and status valid with an invalid item is invalid", () => {
  const evaluation = evaluateFbrResponse({
    validationResponse: {
      statusCode: "00",
      status: "valid",
      error: "",
      invoiceStatuses: [
        {
          itemSNo: "1",
          statusCode: "00",
          status: "Valid",
          errorCode: "",
          error: "",
        },
        {
          itemSNo: "2",
          statusCode: "01",
          status: "Invalid",
          errorCode: "0099",
          error: "Provide uom.",
        },
      ],
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.kind, "invalid");
  assert.equal(evaluation.issues.length, 1);
  assert.equal(evaluation.issues[0].itemSNo, "2");
  assert.equal(evaluation.issues[0].code, "0099");
  assert.match(evaluation.issues[0].friendly ?? "", /UOM/i);
});

test("top-level invalid response with null invoiceStatuses reports the invoice error", () => {
  const evaluation = evaluateFbrResponse({
    dated: "2025-05-13 13:09:05",
    validationResponse: {
      statusCode: "01",
      status: "Invalid",
      errorCode: "0052",
      error: "Provide proper HS Code with invoice no. null",
      invoiceStatuses: null,
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.kind, "invalid");
  assert.equal(evaluation.issues.length, 1);
  assert.equal(evaluation.issues[0].scope, "invoice");
  assert.equal(evaluation.issues[0].code, "0052");
  assert.match(evaluation.issues[0].friendly ?? "", /HS code/i);
});

test("0401 seller authorization error is mapped to a friendly message", () => {
  const evaluation = evaluateFbrResponse({
    dated: "2026-12-16 16:03:34",
    sourceInvoiceNo: "",
    validationResponse: {
      statusCode: "01",
      status: "Invalid",
      errorCode: "0401",
      error:
        "Unauthorized access: Provided seller registration number is not 13 digits (CNIC) or 7 digits (NTN) or the authorized token does not exist against seller registration number",
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.kind, "invalid");
  assert.equal(evaluation.issues.length, 1);
  assert.equal(evaluation.issues[0].code, "0401");
  assert.match(
    evaluation.issues[0].friendly ?? "",
    /Seller NTN\/CNIC is not authorized/i
  );
  assert.match(evaluation.issues[0].message, /Unauthorized access/);
});

test("0402 buyer authorization error is mapped to a friendly message", () => {
  const evaluation = evaluateFbrResponse({
    validationResponse: {
      statusCode: "01",
      status: "Invalid",
      errorCode: "0402",
      error: "Unauthorized access for buyer",
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.issues[0].code, "0402");
  assert.match(
    evaluation.issues[0].friendly ?? "",
    /Buyer NTN\/CNIC is not authorized/i
  );
});

test("item with valid status fields but an error code/message is invalid", () => {
  const evaluation = evaluateFbrResponse({
    validationResponse: {
      statusCode: "00",
      status: "Valid",
      error: "",
      invoiceStatuses: [
        {
          itemSNo: "1",
          statusCode: "00",
          status: "Valid",
          errorCode: "0046",
          error: "Rate mismatch",
        },
      ],
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.kind, "invalid");
  assert.equal(evaluation.issues[0].code, "0046");
});

test("valid top-level status without invoiceStatuses is not treated as valid", () => {
  for (const invoiceStatuses of [undefined, null, []]) {
    const evaluation = evaluateFbrResponse({
      validationResponse: {
        statusCode: "00",
        status: "Valid",
        error: "",
        ...(invoiceStatuses === undefined ? {} : { invoiceStatuses }),
      },
    });

    assert.equal(evaluation.valid, false);
    assert.equal(evaluation.kind, "invalid");
    assert.ok(
      evaluation.issues.some((issue) => /invoiceStatuses/.test(issue.message))
    );
  }
});

test("contradictory top-level status fields evaluate as invalid", () => {
  const evaluation = evaluateFbrResponse({
    validationResponse: {
      statusCode: "01",
      status: "Valid",
      error: "",
      invoiceStatuses: [
        {
          itemSNo: "1",
          statusCode: "00",
          status: "Valid",
          errorCode: "",
          error: "",
        },
      ],
    },
  });

  assert.equal(evaluation.valid, false);
  assert.equal(evaluation.kind, "invalid");
  assert.ok(evaluation.issues.length > 0);
});

test("malformed and unexpected responses are rejected", () => {
  const malformed = evaluateFbrResponse(null);
  assert.equal(malformed.valid, false);
  assert.equal(malformed.kind, "malformed");
  assert.equal(malformed.issues[0].scope, "response");

  const arrayResponse = evaluateFbrResponse([]);
  assert.equal(arrayResponse.valid, false);
  assert.equal(arrayResponse.kind, "malformed");

  const noValidationResponse = evaluateFbrResponse({ dated: "today" });
  assert.equal(noValidationResponse.valid, false);
  assert.equal(noValidationResponse.kind, "unexpected");
  assert.match(noValidationResponse.issues[0].message, /validationResponse/);

  const emptyValidation = evaluateFbrResponse({ validationResponse: {} });
  assert.equal(emptyValidation.valid, false);
  assert.equal(emptyValidation.kind, "unexpected");
});

test("error code lookup normalizes short numeric codes and ignores unknown codes", () => {
  assert.match(getFbrErrorDescription("401") ?? "", /Seller NTN\/CNIC/);
  assert.match(getFbrErrorDescription("0402") ?? "", /Buyer NTN\/CNIC/);
  assert.match(getFbrErrorDescription("46") ?? "", /Rate is invalid/);
  assert.match(getFbrErrorDescription("0300") ?? "", /decimal item value/i);
  assert.equal(getFbrErrorDescription("9999"), null);
  assert.equal(getFbrErrorDescription(""), null);
});
