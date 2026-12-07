export const FBR_SANDBOX_BASE_URL = "https://gw.fbr.gov.pk/di_data/v1/di";

export const FBR_SANDBOX_ENDPOINTS = {
  validate: `${FBR_SANDBOX_BASE_URL}/validateinvoicedata_sb`,
  submit: `${FBR_SANDBOX_BASE_URL}/postinvoicedata_sb`,
} as const;

export type FbrSandboxMode = keyof typeof FBR_SANDBOX_ENDPOINTS;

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
  buyerRegistrationType: string;
  invoiceRefNo: string;
  scenarioId: string;
  items: FbrInvoiceItem[];
};

/**
 * Sample payload for the FBR sandbox. The seller NTN/CNIC must be the one
 * registered against the sandbox bearer token, otherwise FBR returns 0401.
 */
export function createSampleInvoice(date = new Date()): FbrInvoice {
  return {
    invoiceType: "Sale Invoice",
    invoiceDate: date.toISOString().slice(0, 10),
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
    scenarioId: "SN002",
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
}
