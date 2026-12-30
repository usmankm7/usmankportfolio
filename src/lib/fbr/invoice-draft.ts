import type { FbrSeller } from "./company";
import { evaluateFbrResponse } from "./response";
import type {
  FbrEnvironment,
  FbrInvoice,
  FbrIssue,
  FbrMode,
  FbrProxyResponse,
  InvoiceRate,
} from "./types";

/** Amounts are kept as typed text and only parsed when they are used. */
export type DraftLine = {
  id: string;
  serviceCode: string;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  rate: InvoiceRate | null;
  schedule: string;
  scheduleEntry: string;
  discount: string;
  furtherTax: string;
  extraTax: string;
  federalExcise: string;
};

export type InvoiceDraft = {
  date: string;
  customer: {
    number: string;
    registration: "" | "Registered" | "Unregistered";
    name: string;
    province: string;
    address: string;
  };
  /** One sale type per invoice: FBR's sandbox tests one scenario at a time. */
  saleType: string;
  withheld: boolean;
  lines: DraftLine[];
};

export const DEFAULT_UNIT = "Numbers, pieces, units";
const LINE_AMOUNTS = ["discount", "furtherTax", "extraTax", "federalExcise"] as const;

export function createLine(id: string, from?: DraftLine): DraftLine {
  return {
    id,
    serviceCode: from?.serviceCode ?? "",
    description: "",
    quantity: "1",
    unit: from?.unit ?? DEFAULT_UNIT,
    unitPrice: "",
    rate: from?.rate ?? null,
    schedule: from?.schedule ?? "",
    scheduleEntry: from?.scheduleEntry ?? "",
    discount: "",
    furtherTax: "",
    extraTax: "",
    federalExcise: "",
  };
}

export function createDraft(date: string, saleType: string): InvoiceDraft {
  return {
    date,
    customer: {
      number: "",
      registration: "",
      name: "",
      province: "",
      address: "",
    },
    saleType,
    withheld: false,
    lines: [createLine("1")],
  };
}

export function nextLineId(lines: DraftLine[]): string {
  return String(Math.max(0, ...lines.map((line) => Number(line.id) || 0)) + 1);
}

export function roundMoney(value: number): number {
  // The nudge stops results such as 1.005 * 100 = 100.49999 rounding down.
  return Math.round(value * 100 + Math.sign(value) * 1e-6) / 100;
}

/** Null when the text is not a plain number. Commas are allowed. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  return /^(?:\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : null;
}

const money = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value: number): string {
  return money.format(value);
}

/**
 * FBR wants digits only. Accepts an NTN with its check digit (1234567-8) and a
 * CNIC written with dashes.
 */
export function normalizeRegistrationNumber(text: string): string {
  const value = text.replace(/\s/g, "");
  return /^\d{7}-\d$/.test(value) ? value.slice(0, 7) : value.replace(/-/g, "");
}

export function isRegistrationNumber(value: string): boolean {
  return /^(?:\d{7}|\d{9}|\d{13})$/.test(value);
}

type RateKind =
  | { kind: "percent"; percent: number }
  | { kind: "exempt" }
  | { kind: "fixed"; amount: number; unit: string | null };

/** FBR mixes percentages, "Exempt" and fixed charges such as "200/bill". */
export function getRateKind(rate: InvoiceRate): RateKind {
  const text = rate.description.trim();
  if (/^exempt$/i.test(text)) return { kind: "exempt" };
  const percent = /^(\d+(?:\.\d+)?)%$/.exec(text);
  if (percent) return { kind: "percent", percent: Number(percent[1]) };

  // FBR rejects these rates unless the unit matches (errors 0060 and 0061).
  const unit = /sqy/i.test(text)
    ? "SqY"
    : /bill|^rs\.?\s*1000$/i.test(text)
      ? "Bill of lading"
      : null;
  return { kind: "fixed", amount: rate.value ?? 0, unit };
}

export function formatRate(rate: InvoiceRate): string {
  const kind = getRateKind(rate);
  if (kind.kind !== "fixed") return rate.description;
  const unit = { SqY: "square yard", "Bill of lading": "bill of lading" }[
    kind.unit ?? ""
  ];
  return unit
    ? `Rs ${kind.amount.toLocaleString("en-US")} per ${unit}`
    : rate.description;
}

export type LineAmounts = {
  value: number;
  salesTax: number;
  otherTaxes: number;
  total: number;
};

export function computeLine(line: DraftLine): LineAmounts {
  const amount = (text: string) => parseAmount(text) ?? 0;
  const quantity = amount(line.quantity);
  const value = Math.max(
    0,
    roundMoney(roundMoney(quantity * amount(line.unitPrice)) - amount(line.discount))
  );

  let salesTax = 0;
  if (line.rate) {
    const rate = getRateKind(line.rate);
    if (rate.kind === "percent") salesTax = (value * rate.percent) / 100;
    if (rate.kind === "fixed") salesTax = quantity * rate.amount;
  }
  salesTax = roundMoney(salesTax);

  const otherTaxes = roundMoney(
    amount(line.furtherTax) + amount(line.extraTax) + amount(line.federalExcise)
  );
  return {
    value,
    salesTax,
    otherTaxes,
    total: roundMoney(value + salesTax + otherTaxes),
  };
}

export type InvoiceTotals = LineAmounts & {
  discount: number;
  withheld: number;
  payable: number;
};

export function canWithhold(draft: InvoiceDraft): boolean {
  return draft.customer.registration === "Registered";
}

export function computeTotals(draft: InvoiceDraft): InvoiceTotals {
  const lines = draft.lines.map(computeLine);
  const sum = (pick: (line: LineAmounts) => number) =>
    roundMoney(lines.reduce((total, line) => total + pick(line), 0));
  const salesTax = sum((line) => line.salesTax);
  const total = sum((line) => line.total);
  const withheld = draft.withheld && canWithhold(draft) ? salesTax : 0;

  return {
    value: sum((line) => line.value),
    salesTax,
    otherTaxes: sum((line) => line.otherTaxes),
    total,
    discount: roundMoney(
      draft.lines.reduce(
        (total, line) => total + (parseAmount(line.discount) ?? 0),
        0
      )
    ),
    withheld,
    payable: roundMoney(total - withheld),
  };
}

export type InvoiceStep = "customer" | "services";
/** Keyed by field path: "date", "customer.name", "lines.2.unitPrice". */
export type DraftErrors = Record<string, string>;

export function getStepForField(path: string): InvoiceStep {
  return path === "date" || path.startsWith("customer.")
    ? "customer"
    : "services";
}

export type ValidateContext = {
  today: string;
  sellerNumber: string;
  /** Whether FBR lists schedules for a rate. Undefined while unknown. */
  rateNeedsSchedule: (rateId: number) => boolean | undefined;
};

export function validateDraft(
  draft: InvoiceDraft,
  context: ValidateContext
): DraftErrors {
  const errors: DraftErrors = {};
  const { customer } = draft;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date)) {
    errors.date = "Choose the invoice date.";
  } else if (draft.date > context.today) {
    errors.date = "The date can't be in the future. FBR rejects it.";
  }

  const number = normalizeRegistrationNumber(customer.number);
  if (number && !isRegistrationNumber(number)) {
    errors["customer.number"] =
      "Enter a 7-digit NTN or a 13-digit CNIC. This has " +
      (/^\d+$/.test(number) ? `${number.length} digits.` : "other characters.");
  } else if (number && number === context.sellerNumber) {
    errors["customer.number"] =
      "This is your own number. FBR doesn't allow an invoice to yourself.";
  } else if (!number && customer.registration === "Registered") {
    errors["customer.number"] = "A registered customer needs an NTN or CNIC.";
  }
  if (!customer.registration) {
    errors["customer.registration"] =
      "Choose whether the customer is registered for sales tax.";
  }
  if (!customer.name.trim()) {
    errors["customer.name"] = "Enter the customer's name.";
  }
  if (!customer.province) {
    errors["customer.province"] = "Choose the customer's province.";
  }
  if (!customer.address.trim()) {
    errors["customer.address"] = "Enter the customer's address.";
  }

  if (!draft.saleType) errors.saleType = "Choose how these services are taxed.";

  const seen = new Set<string>();
  for (const line of draft.lines) {
    const fail = (field: keyof DraftLine, message: string) => {
      errors[`lines.${line.id}.${field}`] ??= message;
    };

    if (!/^\d{4}\.\d{4}$/.test(line.serviceCode)) {
      fail("serviceCode", "Choose the type of service.");
    }
    if (!line.description.trim()) {
      fail("description", "Describe the work, as the customer should read it.");
    }

    const quantity = parseAmount(line.quantity);
    if (quantity === null) fail("quantity", "Enter a number.");
    else if (quantity <= 0) fail("quantity", "Must be more than 0.");
    if (!line.unit) fail("unit", "Choose a unit.");

    const price = parseAmount(line.unitPrice);
    if (price === null) {
      fail("unitPrice", line.unitPrice.trim() ? "Enter a number." : "Enter the price.");
    } else if (price <= 0) {
      fail("unitPrice", "Must be more than 0.");
    }

    for (const field of LINE_AMOUNTS) {
      if (line[field].trim() && parseAmount(line[field]) === null) {
        fail(field, "Enter a number, or leave it empty.");
      }
    }
    const discount = parseAmount(line.discount) ?? 0;
    if (price && quantity && discount >= roundMoney(price * quantity)) {
      fail("discount", "The discount must be less than the price.");
    }

    if (!line.rate) {
      fail("rate", "Choose the tax rate.");
    } else {
      const kind = getRateKind(line.rate);
      if (kind.kind === "fixed" && kind.unit && line.unit !== kind.unit) {
        fail("unit", `FBR needs the unit "${kind.unit}" for this rate.`);
      }

      const needsSchedule = context.rateNeedsSchedule(line.rate.rateId);
      if (needsSchedule === undefined) {
        fail("schedule", "FBR's schedule list for this rate hasn't loaded yet.");
      } else if (needsSchedule) {
        if (!line.schedule) fail("schedule", "Choose the tax schedule.");
        else if (!line.scheduleEntry) {
          fail("scheduleEntry", "Choose the entry that covers this service.");
        }
      }
    }

    // FBR answers "DUPLICATE INVOICE EXISTS" even when the amounts differ.
    const key = [
      line.serviceCode,
      line.description.trim().toLowerCase(),
      line.rate?.rateId,
    ].join("|");
    if (line.description.trim() && seen.has(key)) {
      fail(
        "description",
        "Another line has the same service, description and rate. FBR rejects that, so word this one differently."
      );
    }
    seen.add(key);
  }

  return errors;
}

/** The body FBR receives. The server adds the seller and sandbox scenario. */
export function toFbrInvoice(
  draft: InvoiceDraft,
  seller: FbrSeller
): FbrInvoice {
  const withheld = draft.withheld && canWithhold(draft);
  const amount = (text: string) => roundMoney(parseAmount(text) ?? 0);

  return {
    invoiceType: "Sale Invoice",
    invoiceDate: draft.date,
    ...seller,
    buyerNTNCNIC: normalizeRegistrationNumber(draft.customer.number),
    buyerBusinessName: draft.customer.name.trim(),
    buyerProvince: draft.customer.province,
    buyerAddress: draft.customer.address.trim(),
    buyerRegistrationType: draft.customer.registration,
    invoiceRefNo: "",
    items: draft.lines.map((line) => {
      const { value, salesTax, total } = computeLine(line);
      return {
        hsCode: line.serviceCode,
        productDescription: line.description.trim(),
        rate: line.rate?.description ?? "",
        uoM: line.unit,
        quantity: parseAmount(line.quantity) ?? 0,
        totalValues: total,
        valueSalesExcludingST: value,
        fixedNotifiedValueOrRetailPrice: 0,
        salesTaxApplicable: salesTax,
        salesTaxWithheldAtSource: withheld ? salesTax : 0,
        extraTax: amount(line.extraTax),
        furtherTax: amount(line.furtherTax),
        sroScheduleNo: line.schedule,
        fedPayable: amount(line.federalExcise),
        discount: amount(line.discount),
        saleType: draft.saleType,
        sroItemSerialNo: line.scheduleEntry,
      };
    }),
  };
}

export type SendProblem = { message: string; field: string | null };

export type SendOutcome =
  | { kind: "passed"; warnings: SendProblem[] }
  | { kind: "accepted"; invoiceNumber: string; issuedAt: string }
  | { kind: "rejected"; problems: SendProblem[] }
  /** Certainly not recorded by FBR. */
  | { kind: "failed"; message: string }
  /** FBR may have recorded the invoice, so it must not simply be sent again. */
  | { kind: "unknown"; message: string }
  | { kind: "locked"; message: string };

const HEADER_FIELDS: Record<string, string> = {
  "0002": "customer.number",
  "0009": "customer.number",
  "0058": "customer.number",
  "0106": "customer.number",
  "0107": "customer.number",
  "0402": "customer.number",
  "0010": "customer.name",
  "0012": "customer.registration",
  "0053": "customer.registration",
  "0070": "customer.registration",
  "0074": "customer.province",
  "0005": "date",
  "0042": "date",
  "0043": "date",
  "0113": "date",
  "0013": "saleType",
};

const LINE_FIELDS: Record<string, keyof DraftLine> = {
  "0019": "serviceCode",
  "0044": "serviceCode",
  "0052": "serviceCode",
  "0018": "rate",
  "0020": "rate",
  "0023": "rate",
  "0046": "rate",
  "0079": "rate",
  "0104": "rate",
  "0105": "rate",
  "0060": "unit",
  "0061": "unit",
  "0099": "unit",
  "0021": "unitPrice",
  "0098": "quantity",
  "0077": "schedule",
  "0078": "scheduleEntry",
  "0080": "furtherTax",
  "0091": "extraTax",
  "0095": "extraTax",
  "0089": "federalExcise",
};

const REFERENCE_FIELDS: Record<string, string> = {
  invoiceDate: "date",
  buyerNTNCNIC: "customer.number",
  buyerRegistrationType: "customer.registration",
  buyerProvince: "customer.province",
  hsCode: "serviceCode",
  uoM: "unit",
  rate: "rate",
  saleType: "saleType",
  sroScheduleNo: "schedule",
  sroItemSerialNo: "scheduleEntry",
};

function getIssueField(issue: FbrIssue, draft: InvoiceDraft): string | null {
  const code = issue.code ?? "";
  if (HEADER_FIELDS[code]) return HEADER_FIELDS[code];

  const line = draft.lines[Number(issue.itemSNo ?? 1) - 1] ?? draft.lines[0];
  if (/duplicate invoice/i.test(issue.message)) {
    return `lines.${line.id}.description`;
  }
  return LINE_FIELDS[code] ? `lines.${line.id}.${LINE_FIELDS[code]}` : null;
}

function getReferenceField(path: string, draft: InvoiceDraft): string | null {
  const item = /^items\[(\d+)\]\.(\w+)$/.exec(path);
  const field = REFERENCE_FIELDS[item ? item[2] : path];
  if (!field) return null;
  const line = item && draft.lines[Number(item[1])];
  return line && field !== "saleType" ? `lines.${line.id}.${field}` : field;
}

function describeIssue(issue: FbrIssue): string {
  const text = /duplicate invoice/i.test(issue.message)
    ? "FBR treats this line as a duplicate. Change its description."
    : (issue.friendly ?? issue.message);
  return issue.scope === "item" ? `Line ${issue.itemSNo}: ${text}` : text;
}

/**
 * Turn the proxy's answer into what the user can do next. `body` is null when
 * the answer never arrived or was not JSON.
 */
export function interpretSend(
  mode: FbrMode,
  body: FbrProxyResponse | null,
  draft: InvoiceDraft
): SendOutcome {
  const noAnswer = (message: string, reachedFbr = true): SendOutcome =>
    mode === "submit" && reachedFbr
      ? { kind: "unknown", message }
      : { kind: "failed", message };

  if (!body) {
    return noAnswer("The connection dropped before an answer came back.");
  }

  if ("error" in body && body.error) {
    if (body.code === "ACCESS_KEY_REQUIRED") {
      return { kind: "locked", message: "The page password was not accepted." };
    }
    return noAnswer(body.error, body.possiblySent === true);
  }

  const evaluation = body.evaluation ?? evaluateFbrResponse(body.response);
  if (evaluation.valid) {
    if (mode === "validate") {
      const warnings = (body.referenceValidation?.errors ?? []).map(
        (issue) => ({
          message: issue.message,
          field: getReferenceField(issue.field, draft),
        })
      );
      return { kind: "passed", warnings };
    }
    if (evaluation.invoiceNumber) {
      const dated = (body.response as { dated?: unknown } | null)?.dated;
      return {
        kind: "accepted",
        invoiceNumber: evaluation.invoiceNumber,
        issuedAt: typeof dated === "string" ? dated : "",
      };
    }
    return noAnswer("FBR said the invoice is valid but gave no invoice number.");
  }

  if (body.upstreamStatus === 401 || body.upstreamStatus === 403) {
    return {
      kind: "failed",
      message:
        "FBR refused the connection. The FBR token or the server's IP approval needs attention.",
    };
  }

  if (evaluation.kind === "invalid" && !evaluation.invoiceNumber) {
    return {
      kind: "rejected",
      problems: evaluation.issues.map((issue) => ({
        message: describeIssue(issue),
        field: getIssueField(issue, draft),
      })),
    };
  }

  return noAnswer("FBR sent an answer this page doesn't understand.");
}

/** Realistic values for trying the page out. Never offered in production. */
export function createExampleDraft(
  date: string,
  saleType: string,
  rates: InvoiceRate[]
): InvoiceDraft {
  const draft = createDraft(date, saleType);
  return {
    ...draft,
    customer: {
      number: "7654321",
      registration: "Unregistered",
      name: "Test Buyer (Pvt) Ltd",
      province: "CAPITAL TERRITORY",
      address: "Office 4, Blue Area, Islamabad",
    },
    lines: [
      {
        ...draft.lines[0],
        serviceCode: "9815.5000",
        description: "Structural design review",
        unitPrice: "100000",
        rate: rates.find((rate) => rate.description === "16%") ?? null,
      },
    ],
  };
}

export type IssuedInvoice = {
  invoiceNumber: string;
  issuedAt: string;
  environment: FbrEnvironment;
  seller: FbrSeller;
  draft: InvoiceDraft;
};
