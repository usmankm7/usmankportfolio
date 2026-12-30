import type { FbrSeller } from "./company";
import { FBR_ENDPOINTS } from "./endpoints";
import type {
  FbrEnvironment,
  FbrInvoice,
  FbrInvoiceItem,
  FbrMode,
} from "./types";

export const FBR_SANDBOX_BASE_URL = "https://gw.fbr.gov.pk/di_data/v1/di";

export const FBR_SANDBOX_ENDPOINTS = FBR_ENDPOINTS.sandbox;

/** Backwards-compatible alias for the endpoint mode. */
export type FbrSandboxMode = FbrMode;

/**
 * FBR expects invoice dates in Pakistan local time (Asia/Karachi), formatted
 * as YYYY-MM-DD.
 */
export function formatKarachiDate(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Could not format the current date for Asia/Karachi.");
  }

  return `${year}-${month}-${day}`;
}

export type SampleScenarioId = "SN002" | "SN018" | "SN019";

/**
 * Scenario-specific item values. The service samples were accepted by FBR's
 * sandbox validate endpoint; HS code, sale type, rate and SRO must agree with
 * each other or FBR returns 0052.
 */
const SAMPLE_SCENARIOS: Record<
  SampleScenarioId,
  { label: string; item: Partial<FbrInvoiceItem> }
> = {
  SN018: {
    label: "Services (FED in ST mode)",
    item: {
      hsCode: "9801.3000",
      productDescription: "Test service",
      rate: "8%",
      totalValues: 1080,
      salesTaxApplicable: 80,
      saleType: "Services (FED in ST Mode)",
    },
  },
  SN019: {
    label: "Services",
    item: {
      hsCode: "9815.6000",
      productDescription: "Test service",
      rate: "5%",
      totalValues: 1050,
      salesTaxApplicable: 50,
      saleType: "Services",
      sroScheduleNo: "ICTO TABLE I",
      sroItemSerialNo: "1(ii)(ii)(a)",
    },
  },
  SN002: {
    label: "Goods, unregistered buyer",
    item: {},
  },
};

export const SAMPLE_SCENARIO_OPTIONS = (
  Object.keys(SAMPLE_SCENARIOS) as SampleScenarioId[]
).map((id) => ({ id, label: SAMPLE_SCENARIOS[id].label }));

/**
 * Service scenarios depend on the sale type, not on the buyer's registration.
 * Returns null unless every item uses the same service sale type.
 */
export function getServiceScenarioId(
  items: unknown
): "SN018" | "SN019" | null {
  if (!Array.isArray(items) || items.length === 0) return null;

  const saleTypes = new Set(
    items.map((item: unknown) => {
      const saleType =
        item && typeof item === "object"
          ? (item as { saleType?: unknown }).saleType
          : null;
      return typeof saleType === "string"
        ? saleType.replace(/\s+/g, " ").trim().toLowerCase()
        : "";
    })
  );
  if (saleTypes.size !== 1) return null;
  const [saleType] = saleTypes;
  return SERVICE_SCENARIOS.get(saleType) ?? null;
}

const SERVICE_SCENARIOS = new Map<string, "SN018" | "SN019">([
  ["services (fed in st mode)", "SN018"],
  ["services", "SN019"],
]);

export function isServiceSaleType(saleType: string): boolean {
  return SERVICE_SCENARIOS.has(
    saleType.replace(/\s+/g, " ").trim().toLowerCase()
  );
}

export type CreateSampleInvoiceOptions = {
  /** Date used for invoiceDate; defaults to now in Asia/Karachi. */
  date?: Date | string;
  /** Production payloads omit scenarioId. Defaults to sandbox. */
  environment?: FbrEnvironment;
  /** Scenario whose item values are used. Defaults to SN002. */
  scenarioId?: SampleScenarioId;
  /** Replaces the first company's seller details. */
  seller?: FbrSeller;
};

/**
 * Sample payload for the FBR sandbox. The seller NTN/CNIC must be the one
 * registered against the sandbox bearer token, otherwise FBR returns 0401.
 */
export function createSampleInvoice(
  options: CreateSampleInvoiceOptions = {}
): FbrInvoice {
  const environment = options.environment ?? "sandbox";
  const scenarioId = options.scenarioId ?? "SN002";
  const invoiceDate =
    typeof options.date === "string"
      ? options.date
      : formatKarachiDate(options.date ?? new Date());

  const invoice: FbrInvoice = {
    invoiceType: "Sale Invoice",
    invoiceDate,
    sellerNTNCNIC: "7262904",
    sellerBusinessName: "M/S Muhammad Ayub Khan",
    sellerProvince: "Punjab",
    sellerAddress: "Test Address, Lahore",
    buyerNTNCNIC: "7654321",
    buyerBusinessName: "Test Buyer (Pvt) Ltd",
    buyerProvince: "Punjab",
    buyerAddress: "Test Address, Lahore",
    buyerRegistrationType: "Unregistered",
    invoiceRefNo: "",
    items: [
      {
        hsCode: "0101.2100",
        productDescription: "Test item",
        rate: "18%",
        uoM: "Numbers, pieces, units",
        quantity: 1,
        totalValues: 1180,
        valueSalesExcludingST: 1000,
        fixedNotifiedValueOrRetailPrice: 0,
        salesTaxApplicable: 180,
        salesTaxWithheldAtSource: 0,
        extraTax: 0,
        furtherTax: 0,
        sroScheduleNo: "",
        fedPayable: 0,
        discount: 0,
        saleType: "Goods at standard rate (default)",
        sroItemSerialNo: "",
        ...SAMPLE_SCENARIOS[scenarioId].item,
      },
    ],
    ...options.seller,
  };

  if (environment === "sandbox") {
    invoice.scenarioId = scenarioId;
  }

  return invoice;
}
