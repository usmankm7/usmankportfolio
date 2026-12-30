export type FbrMode = "submit" | "validate";
export type FbrEnvironment = "sandbox" | "production";
export type FbrRegistrationType = "Registered" | "Unregistered";

export type FbrInvoiceItem = {
  hsCode: string;
  productDescription: string;
  rate: string;
  uoM: string;
  quantity: number;
  totalValues: number;
  valueSalesExcludingST: number;
  fixedNotifiedValueOrRetailPrice: number;
  salesTaxApplicable: number;
  salesTaxWithheldAtSource: number;
  extraTax: number;
  furtherTax: number;
  sroScheduleNo: string;
  fedPayable: number;
  discount: number;
  /** Must match the scenario, for example "Goods at standard rate (default)". */
  saleType: string;
  sroItemSerialNo: string;
};

export type FbrInvoice = {
  invoiceType: string;
  invoiceDate: string;
  sellerNTNCNIC: string;
  sellerBusinessName: string;
  sellerProvince: string;
  sellerAddress: string;
  buyerNTNCNIC: string;
  buyerBusinessName: string;
  buyerProvince: string;
  buyerAddress: string;
  buyerRegistrationType: FbrRegistrationType | string;
  invoiceRefNo: string;
  /** Required in sandbox only. Omitted from production payloads. */
  scenarioId?: string;
  items: FbrInvoiceItem[];
};

export type FbrIssueScope = "invoice" | "item" | "response";

export type FbrIssue = {
  scope: FbrIssueScope;
  itemSNo?: string;
  code: string | null;
  /** Raw FBR message, or a fallback when FBR did not send one. */
  message: string;
  /** Human-friendly description mapped from the FBR error code. */
  friendly: string | null;
};

export type FbrEvaluationKind = "valid" | "invalid" | "malformed" | "unexpected";

export type FbrEvaluation = {
  valid: boolean;
  kind: FbrEvaluationKind;
  status: string | null;
  statusCode: string | null;
  invoiceNumber: string | null;
  issues: FbrIssue[];
  summary: string;
};

export type ReferenceIssue = {
  field: string;
  message: string;
  code?: string;
};

export type ReferenceSuggestions = {
  buyerRegistrationType?: FbrRegistrationType;
  scenarioId?: string;
};

export type ReferenceValidationResult = {
  ok: boolean;
  errors: ReferenceIssue[];
  warnings: ReferenceIssue[];
  checked: string[];
  suggestions: ReferenceSuggestions;
};

export type FbrProxySuccess = {
  ok: boolean;
  requestId: string;
  mode: FbrMode;
  environment: FbrEnvironment;
  endpoint: string;
  upstreamStatus: number;
  durationMs: number;
  response: unknown;
  rawResponse?: string;
  evaluation: FbrEvaluation;
  referenceValidation?: ReferenceValidationResult;
  notes: string[];
};

export type FbrProxyError = {
  ok: false;
  requestId: string;
  mode?: FbrMode;
  environment?: FbrEnvironment;
  endpoint?: string;
  upstreamStatus: number | null;
  durationMs: number;
  response: null;
  rawResponse?: string;
  error: string;
  code?: string;
  /** False when the request certainly never reached FBR. */
  possiblySent?: boolean;
  evaluation?: FbrEvaluation;
  referenceValidation?: ReferenceValidationResult;
  notes?: string[];
};

export type FbrProxyResponse = FbrProxySuccess | FbrProxyError;

export type RegistrationTypeLookup = {
  registrationNo: string;
  registrationType: FbrRegistrationType | "Unknown";
  rawType: string;
};

export type RegistrationLookupResponse = {
  ok: boolean;
  requestId?: string;
  registrationNo?: string;
  registrationType?: FbrRegistrationType | "Unknown";
  rawType?: string;
  error?: string;
};

export type InvoiceRate = {
  rateId: number;
  description: string;
  value: number | null;
};

export type InvoiceSaleType = {
  id: number;
  description: string;
  rates: InvoiceRate[];
};

/** Lists and seller details the guided invoice page needs. */
export type InvoiceOptions = {
  environment: FbrEnvironment;
  seller: Pick<
    FbrInvoice,
    "sellerNTNCNIC" | "sellerBusinessName" | "sellerProvince" | "sellerAddress"
  > | null;
  provinces: string[];
  units: string[];
  saleTypes: InvoiceSaleType[];
};

export type InvoiceSchedule = {
  sroId: number;
  description: string;
  entries: string[];
};
