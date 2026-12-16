import { FBR_ENDPOINTS } from "./endpoints";
import type {
  FbrEnvironment,
  FbrInvoice,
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

export type CreateSampleInvoiceOptions = {
  /** Date used for invoiceDate; defaults to now in Asia/Karachi. */
  date?: Date | string;
  /** Production payloads omit scenarioId. Defaults to sandbox. */
  environment?: FbrEnvironment;
};

/**
 * Sample payload for the FBR sandbox. The seller NTN/CNIC must be the one
 * registered against the sandbox bearer token, otherwise FBR returns 0401.
 */
export function createSampleInvoice(
  options: CreateSampleInvoiceOptions = {}
): FbrInvoice {
  const environment = options.environment ?? "sandbox";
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
      },
    ],
  };

  if (environment === "sandbox") {
    invoice.scenarioId = "SN002";
  }

  return invoice;
}
