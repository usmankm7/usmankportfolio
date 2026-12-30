import type {
  FbrEvaluation,
  FbrIssue,
  FbrIssueScope,
} from "./types";

/**
 * Sales error codes from PRAL "Technical Specification for DI API" v1.12,
 * section 7 (Sales Error Codes). Keep the descriptions short and actionable.
 */
export const FBR_SALES_ERROR_CODES: Record<string, string> = {
  "0001":
    "Seller is not registered for sales tax; provide a valid seller registration/NTN.",
  "0002":
    "Buyer registration no. or NTN format is invalid (use a 13-digit CNIC or 7/9-digit NTN).",
  "0003": "Invoice type is invalid or empty.",
  "0005": "Invoice date must be in YYYY-MM-DD format.",
  "0006": "Sale invoice does not exist against STWH.",
  "0007":
    "Sale type is not associated with the selected invoice type or registration.",
  "0008":
    "Sales tax withheld must be zero or equal to the sales tax/FED in ST mode.",
  "0009": "Buyer registration number is required.",
  "0010": "Buyer name is required.",
  "0011": "Invoice type is required.",
  "0012": "Buyer registration type is required.",
  "0013": "Sale type is required.",
  "0018": "Sales tax/FED in ST mode is required.",
  "0019": "HS code is required.",
  "0020": "Rate is required.",
  "0021": "Value of sales excluding ST / quantity is required.",
  "0022": "Sales tax withheld at source is required.",
  "0023": "Sales tax is required.",
  "0024": "Sales tax withheld is required.",
  "0026": "Invoice reference no. is required for debit/credit notes.",
  "0027": "Reason is required for debit/credit notes.",
  "0028": "Remarks are required when the reason is 'Others'.",
  "0029":
    "Debit/credit note date must be on or after the original invoice date.",
  "0030":
    "Unregistered distributor type is not allowed before the system cut-off date.",
  "0031": "Sales tax is required.",
  "0032":
    "STWH can only be created for GOV/FTN holders without a sale invoice.",
  "0034":
    "Debit/credit note must be created within 180 days of the original invoice.",
  "0035": "Note date must be on or after the original invoice date.",
  "0036": "Credit note value must not exceed the original invoice value.",
  "0037":
    "Credit note sales tax withheld must not exceed the original invoice value.",
  "0039":
    "Sale invoice does not exist; STWH invoice fields must match the sale invoice.",
  "0041": "Invoice number is required.",
  "0042": "Invoice date is required.",
  "0043": "Invoice date is invalid; use YYYY-MM-DD.",
  "0044": "HS code is required.",
  "0046": "Rate is invalid for the selected sale type.",
  "0050":
    "For Cotton Ginners, sales tax withheld must equal sales tax or be zero.",
  "0052": "HS code is not valid for the selected sale type.",
  "0053": "Buyer registration type is invalid.",
  "0055": "Sales tax withheld as WH agent is invalid.",
  "0056": "Buyer does not exist in the steel sector.",
  "0057": "Reference invoice does not exist.",
  "0058":
    "Self-invoicing is not allowed (buyer and seller registration numbers are the same).",
  // 0060 and 0061 are missing from the document; FBR's sandbox returns them.
  "0060": "Unit of measure does not match the selected services rate.",
  "0061": "Unit of measure does not match the selected services rate.",
  "0064": "Reference invoice already exists.",
  "0067":
    "Debit note sales tax cannot exceed the original invoice's sales tax.",
  "0068":
    "Credit note sales tax is less than the original invoice's sales tax.",
  "0070": "STWH is only allowed for registered buyers.",
  "0071": "Credit note is not allowed for this declaration.",
  "0073": "Sale origination province of supplier is required.",
  "0074": "Destination of supply is required.",
  "0077": "SRO/schedule number is required.",
  "0078": "Item serial number is required.",
  "0079": "Rate is not allowed for sales value above 20,000.",
  "0080": "Further tax is required.",
  "0081": "Input credit not allowed is required.",
  "0082": "Seller is not registered for sales tax.",
  "0083": "Seller registration number does not match.",
  "0085": "Total value of sales is required (for PFAD only).",
  "0086":
    "Seller is not an EFS license holder that imported compressor scrap in the last 12 months.",
  "0087": "Petroleum levy rates are not configured properly.",
  "0088":
    "Invoice number must be alphanumeric; hyphens are allowed only in the middle.",
  "0089": "FED charged is required.",
  "0090": "Fixed/notified value or retail price is required.",
  "0091": "Extra tax must be empty.",
  "0092": "Purchase type is required.",
  "0093": "Selected sale type is not allowed for a manufacturer.",
  "0095": "Extra tax is required.",
  "0096": "For the selected HS code, only KWH UOM is allowed.",
  "0097": "UOM must be KG.",
  "0098": "Quantity/electricity units is required.",
  "0099": "UOM is invalid for the selected HS code.",
  "0100": "Cotton Ginners is allowed only against registered buyers.",
  "0101": "Use Toll Manufacturing sale type for the steel sector.",
  "0102": "Calculated tax does not match the 3rd schedule formula.",
  "0103": "Calculated tax for Potassium Chlorate does not match.",
  "0104": "Calculated percentage sales tax does not match the rate.",
  "0105": "Calculated sales tax for the quantity is incorrect.",
  "0106": "Buyer is not registered for sales tax.",
  "0107": "Buyer registration number does not match.",
  "0108": "Seller registration no./NTN is invalid.",
  "0109": "Wrong invoice type selected.",
  "0111": "Wrong purchase type selected.",
  "0113": "Date is not in YYYY-MM-DD format.",
  "0300":
    "A decimal item value is invalid (discount, total value, FED, extra/further tax, withheld tax or quantity).",
  "0401":
    "Seller NTN/CNIC is not authorized for this token (must be 7 or 13 digits and registered with FBR).",
  "0402":
    "Buyer NTN/CNIC is not authorized for this token (must be 7 or 13 digits and registered with FBR).",
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function toStringValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

export function normalizeFbrErrorCode(code: unknown): string | null {
  const value = toStringValue(code);
  if (!value) return null;

  if (/^\d{1,4}$/.test(value)) {
    return value.padStart(4, "0");
  }

  return value;
}

export function getFbrErrorDescription(code: unknown): string | null {
  const normalized = normalizeFbrErrorCode(code);
  if (!normalized) return null;
  return FBR_SALES_ERROR_CODES[normalized] ?? null;
}

function makeIssue(params: {
  scope: FbrIssueScope;
  itemSNo?: string;
  code?: unknown;
  error?: unknown;
  fallback?: string;
}): FbrIssue | null {
  const code = normalizeFbrErrorCode(params.code);
  const rawMessage = toStringValue(params.error);
  const friendly = getFbrErrorDescription(code);
  const fallback = params.fallback?.trim() || "";

  if (!code && !rawMessage && !fallback) {
    return null;
  }

  return {
    scope: params.scope,
    ...(params.itemSNo ? { itemSNo: params.itemSNo } : {}),
    code,
    message: rawMessage || friendly || fallback,
    friendly: friendly && friendly !== rawMessage ? friendly : null,
  };
}

function isStatusCodeValid(value: string): boolean {
  return value === "00";
}

function isStatusValid(value: string): boolean {
  return value.toLowerCase() === "valid";
}

/**
 * Evaluate an FBR postinvoicedata/validateinvoicedata response.
 *
 * A response is valid only when:
 * - validationResponse.statusCode is "00",
 * - validationResponse.status is "Valid" (case-insensitive),
 * - there is no top-level error code/message,
 * - invoiceStatuses is a non-empty array and every item is valid with no error.
 *
 * FBR can return statusCode "00" with status "Invalid" and item-level errors,
 * so statusCode alone is never enough.
 */
export function evaluateFbrResponse(response: unknown): FbrEvaluation {
  const record = asRecord(response);

  if (!record) {
    return {
      valid: false,
      kind: "malformed",
      status: null,
      statusCode: null,
      invoiceNumber: null,
      issues: [
        {
          scope: "response",
          code: null,
          message:
            "FBR returned an empty or non-JSON response instead of a validationResponse.",
          friendly: null,
        },
      ],
      summary: "Non-JSON or empty FBR response",
    };
  }

  const validationResponse = asRecord(record.validationResponse);

  if (!validationResponse) {
    return {
      valid: false,
      kind: "unexpected",
      status: null,
      statusCode: null,
      invoiceNumber: null,
      issues: [
        {
          scope: "response",
          code: null,
          message: "FBR response did not include a validationResponse object.",
          friendly: null,
        },
      ],
      summary: "Unexpected FBR response",
    };
  }

  const statusCode = toStringValue(validationResponse.statusCode) || null;
  const status = toStringValue(validationResponse.status) || null;
  const statusNormalized = status?.toLowerCase() ?? "";
  const invoiceNumber = toStringValue(record.invoiceNumber) || null;
  const issues: FbrIssue[] = [];

  const topLevelIssue = makeIssue({
    scope: "invoice",
    code: validationResponse.errorCode,
    error: validationResponse.error,
  });
  if (topLevelIssue) {
    issues.push(topLevelIssue);
  }

  const statusesValue = validationResponse.invoiceStatuses;
  const hasStatusesArray = Array.isArray(statusesValue);
  const statuses = hasStatusesArray
    ? statusesValue
        .map((entry) => asRecord(entry))
        .filter((entry): entry is Record<string, unknown> => entry !== null)
    : [];

  let allItemsValid = hasStatusesArray && statuses.length > 0;

  for (let index = 0; index < statuses.length; index += 1) {
    const item = statuses[index];
    const itemSNo = toStringValue(item.itemSNo) || String(index + 1);
    const itemStatusCode = toStringValue(item.statusCode);
    const itemStatus = toStringValue(item.status);
    const itemCode = normalizeFbrErrorCode(item.errorCode);
    const itemError = toStringValue(item.error);

    const itemValid =
      isStatusCodeValid(itemStatusCode) &&
      isStatusValid(itemStatus) &&
      !itemCode &&
      !itemError;

    if (!itemValid) {
      allItemsValid = false;
      const itemIssue = makeIssue({
        scope: "item",
        itemSNo,
        code: item.errorCode,
        error: item.error,
        fallback:
          itemStatus && !isStatusValid(itemStatus)
            ? `Item ${itemSNo} was marked ${itemStatus || "invalid"} by FBR.`
            : `Item ${itemSNo} did not pass FBR validation.`,
      });
      if (itemIssue) {
        issues.push(itemIssue);
      }
    }
  }

  if (!hasStatusesArray || statuses.length === 0) {
    allItemsValid = false;
    if (statusNormalized === "valid" || statusCode === "00") {
      issues.push({
        scope: "response",
        code: null,
        message:
          "FBR response did not include item-level invoiceStatuses, so the invoice cannot be treated as valid.",
        friendly: null,
      });
    }
  }

  const topLevelValid =
    isStatusCodeValid(statusCode ?? "") &&
    isStatusValid(statusNormalized) &&
    !topLevelIssue;

  const valid = topLevelValid && allItemsValid;

  if (!valid && issues.length === 0) {
    const hasStatusCode = statusCode !== null && statusCode.length > 0;
    const hasStatus = statusNormalized.length > 0;

    if (!hasStatusCode || !hasStatus) {
      issues.push({
        scope: "response",
        code: null,
        message:
          "FBR response is missing validationResponse.statusCode or validationResponse.status.",
        friendly: null,
      });
    } else if (isStatusCodeValid(statusCode ?? "") !== isStatusValid(statusNormalized)) {
      issues.push({
        scope: "response",
        code: null,
        message: `FBR returned contradictory status fields (statusCode: ${statusCode}, status: ${status}).`,
        friendly: null,
      });
    } else {
      issues.push({
        scope: "response",
        code: null,
        message: `FBR returned an invalid response (statusCode: ${
          statusCode ?? "missing"
        }, status: ${status ?? "missing"}).`,
        friendly: null,
      });
    }
  }

  let kind: FbrEvaluation["kind"];
  if (valid) {
    kind = "valid";
  } else if (validationResponse && (statusCode || status)) {
    kind = "invalid";
  } else {
    kind = "unexpected";
  }

  let summary: string;
  if (valid) {
    summary = "Valid";
  } else if (kind === "invalid") {
    summary = "Invalid";
  } else {
    summary = "Unexpected FBR response";
  }

  return {
    valid,
    kind,
    status,
    statusCode,
    invoiceNumber,
    issues,
    summary,
  };
}
