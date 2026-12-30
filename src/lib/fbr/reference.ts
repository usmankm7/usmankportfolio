import { FBR_REFERENCE_URLS } from "./endpoints";
import { formatKarachiDate, getServiceScenarioId } from "./sandbox";
import { fbrFetch } from "./transport";
import type {
  FbrRegistrationType,
  ReferenceIssue,
  ReferenceSuggestions,
  ReferenceValidationResult,
  RegistrationTypeLookup,
} from "./types";

const REFERENCE_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 10 * 60_000;
const REGISTRATION_CACHE_TTL_MS = 5 * 60_000;
const HS_ANNEXURE_ID = "3";

export type ProvinceReference = {
  code: number;
  description: string;
};

export type DocumentTypeReference = {
  id: number;
  description: string;
};

export type UomReference = {
  id: number;
  description: string;
};

export type TransactionTypeReference = {
  id: number;
  description: string;
};

export type SaleTypeRateReference = {
  rateId: number;
  description: string;
  value: number | null;
};

export type SroScheduleReference = {
  sroId: number;
  description: string;
};

export type SroItemReference = {
  itemId: number;
  description: string;
};

type CacheEntry = {
  expiresAt: number;
  data: unknown;
};

const referenceCache = new Map<string, CacheEntry>();

export function clearReferenceCache() {
  referenceCache.clear();
}

async function cached<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs: number = CACHE_TTL_MS
): Promise<T> {
  const hit = referenceCache.get(key);
  if (hit && hit.expiresAt > Date.now()) {
    return hit.data as T;
  }

  const data = await loader();
  referenceCache.set(key, {
    expiresAt: Date.now() + ttlMs,
    data,
  });
  return data;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function asString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function readField(
  record: Record<string, unknown>,
  keys: string[]
): unknown {
  for (const key of keys) {
    if (key in record) {
      return record[key];
    }
  }

  const lowerKeys = new Map(
    Object.keys(record).map((key) => [key.toLowerCase(), key])
  );
  for (const key of keys) {
    const actual = lowerKeys.get(key.toLowerCase());
    if (actual) {
      return record[actual];
    }
  }

  return undefined;
}

function normalizeText(value: unknown): string {
  return asString(value).replace(/\s+/g, " ").trim().toLowerCase();
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseJsonLoose(raw: string): unknown {
  if (!raw) return null;

  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(raw.replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}

function buildUrl(
  base: string,
  params: Record<string, string | number>
): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function fetchReferenceJson<T>(
  url: string,
  token: string,
  init: { method?: "GET" | "POST"; body?: string } = {}
): Promise<T> {
  const response = await fbrFetch(url, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    ...(init.body ? { body: init.body } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(REFERENCE_TIMEOUT_MS),
  });

  const raw = await response.text();
  const parsed = parseJsonLoose(raw);

  if (parsed === null) {
    throw new Error(
      `Reference API returned a non-JSON response (HTTP ${response.status}).`
    );
  }

  return parsed as T;
}

/** FBR answers `[]` when nothing matches. Anything else is a failed lookup. */
function toRecords(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) {
    throw new Error("Reference API returned an error instead of a list.");
  }
  return value
    .map((entry) => asRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null);
}

export async function getProvinces(
  token: string
): Promise<ProvinceReference[]> {
  return cached(`${FBR_REFERENCE_URLS.provinces}`, async () => {
    const raw = await fetchReferenceJson<unknown>(
      FBR_REFERENCE_URLS.provinces,
      token
    );
    return toRecords(raw)
      .map((record) => ({
        code: toNumber(readField(record, ["stateProvinceCode"])) ?? 0,
        description: asString(readField(record, ["stateProvinceDesc"])),
      }))
      .filter((province) => province.description.length > 0);
  });
}

export async function getDocumentTypes(
  token: string
): Promise<DocumentTypeReference[]> {
  return cached(`${FBR_REFERENCE_URLS.documentTypes}`, async () => {
    const raw = await fetchReferenceJson<unknown>(
      FBR_REFERENCE_URLS.documentTypes,
      token
    );
    return toRecords(raw)
      .map((record) => ({
        id: toNumber(readField(record, ["docTypeId"])) ?? 0,
        description: asString(readField(record, ["docDescription"])),
      }))
      .filter((document) => document.description.length > 0);
  });
}

export async function getUoms(token: string): Promise<UomReference[]> {
  return cached(`${FBR_REFERENCE_URLS.uoms}`, async () => {
    const raw = await fetchReferenceJson<unknown>(
      FBR_REFERENCE_URLS.uoms,
      token
    );
    return toRecords(raw)
      .map((record) => ({
        id: toNumber(readField(record, ["uoM_ID", "uom_id"])) ?? 0,
        description: asString(readField(record, ["description"])),
      }))
      .filter((uom) => uom.description.length > 0);
  });
}

export async function getTransactionTypes(
  token: string
): Promise<TransactionTypeReference[]> {
  return cached(`${FBR_REFERENCE_URLS.transactionTypes}`, async () => {
    const raw = await fetchReferenceJson<unknown>(
      FBR_REFERENCE_URLS.transactionTypes,
      token
    );
    return toRecords(raw)
      .map((record) => ({
        id:
          toNumber(
            readField(record, [
              "transactioN_TYPE_ID",
              "transaction_TYPE_ID",
              "transTypeId",
            ])
          ) ?? 0,
        description: asString(
          readField(record, ["transactioN_DESC", "transaction_DESC"])
        ),
      }))
      .filter((type) => type.description.length > 0 && type.id > 0);
  });
}

export async function getHsUoms(
  hsCode: string,
  token: string
): Promise<UomReference[]> {
  const url = buildUrl(FBR_REFERENCE_URLS.hsUom, {
    hs_code: hsCode,
    annexure_id: HS_ANNEXURE_ID,
  });

  return cached(url, async () => {
    const raw = await fetchReferenceJson<unknown>(url, token);
    return toRecords(raw)
      .map((record) => ({
        id: toNumber(readField(record, ["uoM_ID", "uom_id"])) ?? 0,
        description: asString(readField(record, ["description"])),
      }))
      .filter((uom) => uom.description.length > 0);
  });
}

export async function getSaleTypeRates(
  date: string,
  transTypeId: number,
  token: string,
  originationSupplier = 1
): Promise<SaleTypeRateReference[]> {
  const url = buildUrl(FBR_REFERENCE_URLS.saleTypeToRate, {
    date: formatSroReferenceDate(date),
    transTypeId,
    originationSupplier,
  });

  return cached(url, async () => {
    const raw = await fetchReferenceJson<unknown>(url, token);
    return toRecords(raw)
      .map((record) => ({
        rateId: toNumber(readField(record, ["ratE_ID", "rate_id"])) ?? 0,
        description: asString(readField(record, ["ratE_DESC", "rate_desc"])),
        value: toNumber(readField(record, ["ratE_VALUE", "rate_value"])),
      }))
      .filter((rate) => rate.description.length > 0);
  });
}

const SRO_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * The SroSchedule reference endpoint expects dd-MMM-yyyy (for example
 * 24-Feb-2024), while invoice dates use YYYY-MM-DD.
 */
export function formatSroReferenceDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!match) return date.trim();

  const monthIndex = Number(match[2]) - 1;
  const month = SRO_MONTHS[monthIndex];
  if (!month) return date.trim();

  return `${match[3]}-${month}-${match[1]}`;
}

export async function getSroSchedules(
  rateId: number,
  date: string,
  token: string,
  originationSupplier = 1
): Promise<SroScheduleReference[]> {
  const url = buildUrl(FBR_REFERENCE_URLS.sroSchedules, {
    rate_id: rateId,
    date: formatSroReferenceDate(date),
    origination_supplier_csv: originationSupplier,
  });

  return cached(url, async () => {
    const raw = await fetchReferenceJson<unknown>(url, token);
    return toRecords(raw)
      .map((record) => ({
        sroId: toNumber(readField(record, ["srO_ID", "sro_id"])) ?? 0,
        description: asString(readField(record, ["srO_DESC", "sro_desc"])),
      }))
      .filter((schedule) => schedule.description.length > 0);
  });
}

export async function getSroItems(
  date: string,
  sroId: number,
  token: string
): Promise<SroItemReference[]> {
  const url = buildUrl(FBR_REFERENCE_URLS.sroItems, {
    date,
    sro_id: sroId,
  });

  return cached(url, async () => {
    const raw = await fetchReferenceJson<unknown>(url, token);
    return toRecords(raw)
      .map((record) => ({
        itemId: toNumber(readField(record, ["srO_ITEM_ID", "sro_item_id"])) ?? 0,
        description: asString(
          readField(record, ["srO_ITEM_DESC", "sro_item_desc"])
        ),
      }))
      .filter((item) => item.description.length > 0);
  });
}

export function normalizeRegistrationType(
  rawType: unknown
): FbrRegistrationType | null {
  const normalized = normalizeText(rawType);
  if (!normalized) return null;
  if (normalized.includes("unregistered") || normalized.includes("un-registered")) {
    return "Unregistered";
  }
  if (normalized === "registered") {
    return "Registered";
  }
  return null;
}

export async function lookupRegistrationType(
  ntn: string,
  token: string
): Promise<RegistrationTypeLookup> {
  const registrationNo = ntn.trim();
  const cacheKey = `${FBR_REFERENCE_URLS.registrationType}:${registrationNo}`;

  return cached(
    cacheKey,
    async () => {
      const raw = await fetchReferenceJson<unknown>(
        FBR_REFERENCE_URLS.registrationType,
        token,
        {
          method: "POST",
          body: JSON.stringify({ Registration_No: registrationNo }),
        }
      );
      const record = asRecord(raw);
      if (!record) {
        throw new Error("Get_Reg_Type returned an unexpected response.");
      }

      const rawType = asString(
        readField(record, ["REGISTRATION_TYPE", "registration_type"])
      );
      const statusCode = asString(
        readField(record, ["statuscode", "status code", "statusCode"])
      );
      const responseRegistrationNo =
        asString(readField(record, ["REGISTRATION_NO", "registration_no"])) ||
        registrationNo;

      let registrationType = normalizeRegistrationType(rawType);
      if (!registrationType && statusCode === "00") {
        registrationType = "Registered";
      } else if (!registrationType && statusCode === "01") {
        registrationType = "Unregistered";
      }

      if (!registrationType) {
        throw new Error(
          `Get_Reg_Type returned an unknown registration type "${rawType || statusCode || "empty"}".`
        );
      }

      return {
        registrationNo: responseRegistrationNo,
        registrationType,
        rawType: rawType || registrationType,
      } satisfies RegistrationTypeLookup;
    },
    REGISTRATION_CACHE_TTL_MS
  );
}

export type ValidateInvoiceReferencesOptions = {
  token: string;
  /** Fallback YYYY-MM-DD date when invoiceDate is missing. */
  today?: string;
};

function isBuyerRegistrationType(value: string): value is FbrRegistrationType {
  return value === "Registered" || value === "Unregistered";
}

function validRegistrationNumber(value: string): boolean {
  return /^\d{7}$|^\d{9}$|^\d{13}$/.test(value);
}

async function validateSroForItem(params: {
  fieldPrefix: string;
  sroScheduleNo: string;
  sroItemSerialNo: string;
  rate: SaleTypeRateReference;
  date: string;
  token: string;
}): Promise<{
  errors: ReferenceIssue[];
  warnings: ReferenceIssue[];
  checked: string[];
}> {
  const errors: ReferenceIssue[] = [];
  const warnings: ReferenceIssue[] = [];
  const checked: string[] = [];

  try {
    const schedules = await getSroSchedules(
      params.rate.rateId,
      params.date,
      params.token
    );
    checked.push("items.sroSchedule");

    const schedule = schedules.find(
      (entry) =>
        normalizeText(entry.description) === normalizeText(params.sroScheduleNo) ||
        String(entry.sroId) === params.sroScheduleNo.trim()
    );

    if (!schedule) {
      errors.push({
        field: `${params.fieldPrefix}.sroScheduleNo`,
        code: "0077",
        message: `SRO/schedule "${params.sroScheduleNo}" was not found for rate "${params.rate.description}" on ${params.date}. Available schedules: ${
          schedules
            .map((entry) => `${entry.description} (ID ${entry.sroId})`)
            .join(", ") || "(none returned)"
        }.`,
      });
      return { errors, warnings, checked };
    }

    if (params.sroItemSerialNo) {
      try {
        const sroItems = await getSroItems(
          params.date,
          schedule.sroId,
          params.token
        );
        checked.push("items.sroItemSerialNo");

        const matchedItem = sroItems.find(
          (entry) =>
            normalizeText(entry.description) ===
              normalizeText(params.sroItemSerialNo) ||
            String(entry.itemId) === params.sroItemSerialNo.trim()
        );

        if (!matchedItem) {
          errors.push({
            field: `${params.fieldPrefix}.sroItemSerialNo`,
            code: "0078",
            message: `SRO item serial "${params.sroItemSerialNo}" was not found for schedule "${schedule.description}". Available items: ${
              sroItems.map((entry) => entry.description).join(", ") ||
              "(none returned)"
            }.`,
          });
        }
      } catch (error) {
        warnings.push({
          field: `${params.fieldPrefix}.sroItemSerialNo`,
          message: `Could not verify SRO item serial via SROItem: ${errorMessage(error)}`,
        });
      }
    }
  } catch (error) {
    warnings.push({
      field: `${params.fieldPrefix}.sroScheduleNo`,
      message: `Could not verify SRO schedule via SroSchedule: ${errorMessage(error)}`,
    });
  }

  return { errors, warnings, checked };
}

/**
 * Validate an invoice against FBR reference APIs.
 *
 * This check is advisory: reference API failures become warnings instead of
 * blocking a submission, because FBR remains the source of truth. Missing
 * required reference fields and confirmed mismatches are reported as errors.
 */
export async function validateInvoiceReferences(
  rawInvoice: unknown,
  options: ValidateInvoiceReferencesOptions
): Promise<ReferenceValidationResult> {
  const invoice = asRecord(rawInvoice);
  const errors: ReferenceIssue[] = [];
  const warnings: ReferenceIssue[] = [];
  const checked: string[] = [];
  const suggestions: ReferenceSuggestions = {};

  if (!invoice) {
    return {
      ok: false,
      errors: [{ field: "invoice", message: "Invoice must be a JSON object." }],
      warnings: [],
      checked: [],
      suggestions: {},
    };
  }

  const token = options.token;
  const invoiceDate =
    asString(invoice.invoiceDate) || options.today || formatKarachiDate();

  const addError = (issue: ReferenceIssue) => {
    errors.push(issue);
  };
  const addWarning = (issue: ReferenceIssue) => {
    warnings.push(issue);
  };

  const invoiceType = asString(invoice.invoiceType);
  const sellerProvince = asString(invoice.sellerProvince);
  const buyerProvince = asString(invoice.buyerProvince);
  const sellerNtn = asString(invoice.sellerNTNCNIC);
  const buyerNtn = asString(invoice.buyerNTNCNIC);
  const buyerRegistrationRaw = asString(invoice.buyerRegistrationType);
  const buyerRegistrationNormalized = normalizeText(buyerRegistrationRaw);
  const buyerRegistrationType = isBuyerRegistrationType(
    buyerRegistrationRaw
  )
    ? buyerRegistrationRaw
    : buyerRegistrationNormalized === "registered"
      ? "Registered"
      : buyerRegistrationNormalized === "unregistered"
        ? "Unregistered"
        : null;
  const scenarioId = asString(invoice.scenarioId);

  if (!invoiceType) {
    addError({
      field: "invoiceType",
      code: "0003",
      message: "invoiceType is required.",
    });
  }

  if (!sellerNtn) {
    addError({
      field: "sellerNTNCNIC",
      message: "sellerNTNCNIC is required.",
    });
  } else if (!validRegistrationNumber(sellerNtn)) {
    addError({
      field: "sellerNTNCNIC",
      code: "0401",
      message:
        "sellerNTNCNIC must be a 7-digit NTN, 9-digit NTN or 13-digit CNIC.",
    });
  }

  if (!buyerRegistrationRaw) {
    addError({
      field: "buyerRegistrationType",
      code: "0012",
      message:
        "buyerRegistrationType is required (Registered or Unregistered).",
    });
  } else if (!buyerRegistrationType) {
    addError({
      field: "buyerRegistrationType",
      code: "0053",
      message: `buyerRegistrationType "${buyerRegistrationRaw}" is invalid. Use "Registered" or "Unregistered".`,
    });
  }

  if (buyerRegistrationType === "Registered" && !buyerNtn) {
    addError({
      field: "buyerNTNCNIC",
      code: "0009",
      message: "buyerNTNCNIC is required for registered buyers.",
    });
  } else if (buyerNtn && !validRegistrationNumber(buyerNtn)) {
    addError({
      field: "buyerNTNCNIC",
      code: "0002",
      message:
        "buyerNTNCNIC must be a 7-digit NTN, 9-digit NTN or 13-digit CNIC.",
    });
  }

  if (sellerNtn && buyerNtn && sellerNtn === buyerNtn) {
    addError({
      field: "buyerNTNCNIC",
      code: "0058",
      message:
        "Buyer and seller registration numbers are the same; self-invoicing is not allowed.",
    });
  }

  if (!sellerProvince) {
    addError({
      field: "sellerProvince",
      message: "sellerProvince is required.",
    });
  }
  if (!buyerProvince) {
    addError({
      field: "buyerProvince",
      message: "buyerProvince is required.",
    });
  }

  const [provincesResult, documentTypesResult, transactionTypesResult] =
    await Promise.allSettled([
      getProvinces(token),
      getDocumentTypes(token),
      getTransactionTypes(token),
    ]);

  if (documentTypesResult.status === "fulfilled") {
    const docs = documentTypesResult.value;
    if (
      invoiceType &&
      !docs.some(
        (doc) => normalizeText(doc.description) === normalizeText(invoiceType)
      )
    ) {
      addError({
        field: "invoiceType",
        code: "0003",
        message: `invoiceType "${invoiceType}" is not in FBR's document type list. Use one of: ${docs
          .map((doc) => doc.description)
          .join(", ")}.`,
      });
    }
    if (invoiceType) checked.push("documentType");
  } else {
    addWarning({
      field: "invoiceType",
      message: `Could not verify invoiceType via doctypecode: ${errorMessage(
        documentTypesResult.reason
      )}`,
    });
  }

  if (provincesResult.status === "fulfilled") {
    const provinces = provincesResult.value;
    const validProvinces = new Set(
      provinces.map((province) => normalizeText(province.description))
    );
    const provinceNames = provinces.map((province) => province.description);

    if (
      sellerProvince &&
      !validProvinces.has(normalizeText(sellerProvince))
    ) {
      addError({
        field: "sellerProvince",
        message: `sellerProvince "${sellerProvince}" is not valid. Use one of: ${provinceNames.join(
          ", "
        )}.`,
      });
    }
    if (buyerProvince && !validProvinces.has(normalizeText(buyerProvince))) {
      addError({
        field: "buyerProvince",
        message: `buyerProvince "${buyerProvince}" is not valid. Use one of: ${provinceNames.join(
          ", "
        )}.`,
      });
    }
    if (sellerProvince || buyerProvince) checked.push("provinces");
  } else {
    addWarning({
      field: "provinces",
      message: `Could not verify provinces via the provinces API: ${errorMessage(
        provincesResult.reason
      )}`,
    });
  }

  let lookedUpBuyerType: FbrRegistrationType | null = null;
  if (buyerNtn && validRegistrationNumber(buyerNtn)) {
    try {
      const lookup = await lookupRegistrationType(buyerNtn, token);
      if (isBuyerRegistrationType(lookup.registrationType)) {
        lookedUpBuyerType = lookup.registrationType;
        checked.push("buyerRegistrationType");

        if (buyerRegistrationType !== lookedUpBuyerType) {
          suggestions.buyerRegistrationType = lookedUpBuyerType;
        }

        if (
          buyerRegistrationType &&
          buyerRegistrationType !== lookedUpBuyerType
        ) {
          addError({
            field: "buyerRegistrationType",
            code: "0053",
            message: `FBR Get_Reg_Type reports buyer ${buyerNtn} as "${lookedUpBuyerType}", but the payload says "${buyerRegistrationType}". Update buyerRegistrationType to "${lookedUpBuyerType}".`,
          });
        }
      }
    } catch (error) {
      addWarning({
        field: "buyerRegistrationType",
        message: `Could not verify buyer registration type via Get_Reg_Type: ${errorMessage(
          error
        )}`,
      });
    }
  }

  const effectiveBuyerType =
    lookedUpBuyerType ?? buyerRegistrationType ?? null;

  if (scenarioId === "SN001" || scenarioId === "SN002") {
    const expectedType: FbrRegistrationType =
      scenarioId === "SN001" ? "Registered" : "Unregistered";
    if (effectiveBuyerType && effectiveBuyerType !== expectedType) {
      const suggestedScenario =
        effectiveBuyerType === "Registered" ? "SN001" : "SN002";
      suggestions.scenarioId = suggestedScenario;
      addError({
        field: "scenarioId",
        message: `${scenarioId} requires a ${expectedType.toLowerCase()} buyer, but the buyer is ${effectiveBuyerType}. Use ${suggestedScenario} instead.`,
      });
    }
  } else if (!scenarioId && lookedUpBuyerType) {
    suggestions.scenarioId =
      getServiceScenarioId(invoice.items) ??
      (lookedUpBuyerType === "Registered" ? "SN001" : "SN002");
  }

  const itemsValue = invoice.items;
  const items = Array.isArray(itemsValue) ? itemsValue : [];
  if (!Array.isArray(itemsValue) || items.length === 0) {
    addError({
      field: "items",
      message: "items must be a non-empty array.",
    });
  }

  let transactionTypes: TransactionTypeReference[] | null = null;
  if (transactionTypesResult.status === "fulfilled") {
    transactionTypes = transactionTypesResult.value;
  } else {
    addWarning({
      field: "saleType",
      message: `Could not verify sale types via transtypecode: ${errorMessage(
        transactionTypesResult.reason
      )}`,
    });
  }

  const itemChecks = await Promise.all(
    items.map(async (rawItem, index) => {
      const localErrors: ReferenceIssue[] = [];
      const localWarnings: ReferenceIssue[] = [];
      const localChecked: string[] = [];
      const fieldPrefix = `items[${index}]`;
      const item = asRecord(rawItem);

      if (!item) {
        localErrors.push({
          field: fieldPrefix,
          message: "Item must be a JSON object.",
        });
        return {
          errors: localErrors,
          warnings: localWarnings,
          checked: localChecked,
        };
      }

      const hsCode = asString(item.hsCode);
      const uoM = asString(item.uoM);
      const rate = asString(item.rate);
      const saleType = asString(item.saleType);
      const sroScheduleNo = asString(item.sroScheduleNo);
      const sroItemSerialNo = asString(item.sroItemSerialNo);

      if (!hsCode) {
        localErrors.push({
          field: `${fieldPrefix}.hsCode`,
          code: "0019",
          message: "hsCode is required.",
        });
      }
      if (!uoM) {
        localErrors.push({
          field: `${fieldPrefix}.uoM`,
          code: "0099",
          message: "uoM is required.",
        });
      }
      if (!rate) {
        localErrors.push({
          field: `${fieldPrefix}.rate`,
          code: "0020",
          message: "rate is required.",
        });
      }
      if (!saleType) {
        localErrors.push({
          field: `${fieldPrefix}.saleType`,
          code: "0013",
          message: "saleType is required.",
        });
      }

      if (hsCode) {
        try {
          const allowedUoms = await getHsUoms(hsCode, token);
          localChecked.push("items.hsCode");

          // HS_UOM has no rows for service codes (chapter 98), even valid ones.
          if (allowedUoms.length === 0 && hsCode.startsWith("98")) {
            localWarnings.push({
              field: `${fieldPrefix}.hsCode`,
              message: `FBR's HS_UOM list does not cover service code "${hsCode}", so its UoM could not be pre-checked.`,
            });
          } else if (allowedUoms.length === 0) {
            localErrors.push({
              field: `${fieldPrefix}.hsCode`,
              code: "0052",
              message: `HS code "${hsCode}" was not found in FBR's sales HS/UOM reference list (annexure ${HS_ANNEXURE_ID}).`,
            });
          } else {
            localChecked.push("items.uoM");
            const allowedDescriptions = allowedUoms.map(
              (entry) => entry.description
            );
            if (
              uoM &&
              !allowedDescriptions.some(
                (description) =>
                  normalizeText(description) === normalizeText(uoM)
              )
            ) {
              localErrors.push({
                field: `${fieldPrefix}.uoM`,
                code: "0099",
                message: `UoM "${uoM}" is not valid for HS code ${hsCode}. Allowed UoM: ${allowedDescriptions.join(
                  ", "
                )}.`,
              });
            }
          }
        } catch (error) {
          localWarnings.push({
            field: `${fieldPrefix}.hsCode`,
            message: `Could not verify HS code/UoM via HS_UOM: ${errorMessage(
              error
            )}`,
          });
        }
      }

      if (saleType && transactionTypes) {
        const transactionType = transactionTypes.find(
          (entry) => normalizeText(entry.description) === normalizeText(saleType)
        );

        if (!transactionType) {
          localErrors.push({
            field: `${fieldPrefix}.saleType`,
            code: "0013",
            message: `Sale type "${saleType}" is not in FBR's transaction type list.`,
          });
        } else {
          localChecked.push("items.saleType");

          if (rate) {
            try {
              const rates = await getSaleTypeRates(
                invoiceDate,
                transactionType.id,
                token
              );
              localChecked.push("items.rate");
              const rateMatch = rates.find(
                (entry) =>
                  normalizeText(entry.description) === normalizeText(rate)
              );

              if (!rateMatch) {
                localErrors.push({
                  field: `${fieldPrefix}.rate`,
                  code: "0046",
                  message: `Rate "${rate}" is not valid for sale type "${
                    transactionType.description
                  }". Allowed rates: ${
                    rates.map((entry) => entry.description).join(", ") ||
                    "(none returned)"
                  }.`,
                });
              } else if (sroScheduleNo) {
                const sroResult = await validateSroForItem({
                  fieldPrefix,
                  sroScheduleNo,
                  sroItemSerialNo,
                  rate: rateMatch,
                  date: invoiceDate,
                  token,
                });
                localErrors.push(...sroResult.errors);
                localWarnings.push(...sroResult.warnings);
                localChecked.push(...sroResult.checked);
              }
            } catch (error) {
              localWarnings.push({
                field: `${fieldPrefix}.rate`,
                message: `Could not verify rate via SaleTypeToRate: ${errorMessage(
                  error
                )}`,
              });
            }
          }
        }
      } else if (sroScheduleNo && !rate) {
        localWarnings.push({
          field: `${fieldPrefix}.sroScheduleNo`,
          message:
            "SRO schedule check skipped because rate is missing or invalid.",
        });
      } else if (sroScheduleNo && !transactionTypes) {
        localWarnings.push({
          field: `${fieldPrefix}.sroScheduleNo`,
          message:
            "SRO schedule check skipped because transaction types could not be loaded.",
        });
      }

      return {
        errors: localErrors,
        warnings: localWarnings,
        checked: localChecked,
      };
    })
  );

  for (const result of itemChecks) {
    errors.push(...result.errors);
    warnings.push(...result.warnings);
    checked.push(...result.checked);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    checked: Array.from(new Set(checked)),
    suggestions,
  };
}
