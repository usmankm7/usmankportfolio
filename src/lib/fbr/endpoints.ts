import type { FbrEnvironment, FbrMode } from "./types";

export const FBR_DI_BASE_URL = "https://gw.fbr.gov.pk/di_data/v1/di";

/**
 * DI data acquisition URLs are the same for sandbox and production; FBR routes
 * requests based on the bearer token. The sandbox paths carry a `_sb` suffix.
 */
export const FBR_ENDPOINTS: Record<
  FbrEnvironment,
  Record<FbrMode, string>
> = {
  sandbox: {
    submit: `${FBR_DI_BASE_URL}/postinvoicedata_sb`,
    validate: `${FBR_DI_BASE_URL}/validateinvoicedata_sb`,
  },
  production: {
    submit: `${FBR_DI_BASE_URL}/postinvoicedata`,
    validate: `${FBR_DI_BASE_URL}/validateinvoicedata`,
  },
};

export const FBR_REFERENCE_URLS = {
  provinces: "https://gw.fbr.gov.pk/pdi/v1/provinces",
  documentTypes: "https://gw.fbr.gov.pk/pdi/v1/doctypecode",
  itemDescriptions: "https://gw.fbr.gov.pk/pdi/v1/itemdesccode",
  sroItemCodes: "https://gw.fbr.gov.pk/pdi/v1/sroitemcode",
  transactionTypes: "https://gw.fbr.gov.pk/pdi/v1/transtypecode",
  uoms: "https://gw.fbr.gov.pk/pdi/v1/uom",
  sroSchedules: "https://gw.fbr.gov.pk/pdi/v1/SroSchedule",
  saleTypeToRate: "https://gw.fbr.gov.pk/pdi/v2/SaleTypeToRate",
  hsUom: "https://gw.fbr.gov.pk/pdi/v2/HS_UOM",
  sroItems: "https://gw.fbr.gov.pk/pdi/v2/SROItem",
  statl: "https://gw.fbr.gov.pk/dist/v1/statl",
  registrationType: "https://gw.fbr.gov.pk/dist/v1/Get_Reg_Type",
} as const;
