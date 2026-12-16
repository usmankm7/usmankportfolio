export const provincesFixture = [
  { stateProvinceCode: 7, stateProvinceDesc: "PUNJAB" },
  { stateProvinceCode: 8, stateProvinceDesc: "SINDH" },
  { stateProvinceCode: 5, stateProvinceDesc: "CAPITAL TERRITORY" },
];

export const documentTypesFixture = [
  { docTypeId: 4, docDescription: "Sale Invoice" },
  { docTypeId: 9, docDescription: "Debit Note" },
];

export const transactionTypesFixture = [
  {
    transactioN_TYPE_ID: 75,
    transactioN_DESC: "Goods at standard rate (default)",
  },
  { transactioN_TYPE_ID: 80, transactioN_DESC: "Goods at zero-rate" },
];

export const hsUomFixture = [
  { uoM_ID: 69, description: "Numbers, pieces, units" },
];

export const ratesFixture = [
  { ratE_ID: 728, ratE_DESC: "18%", ratE_VALUE: 18 },
];

export const registrationFixture = {
  statuscode: "00",
  REGISTRATION_NO: "7654321",
  REGISTRATION_TYPE: "Unregistered",
};

export const sroSchedulesFixture = [
  { srO_ID: 444, serNo: 0, srO_DESC: "EIGHTH SCHEDULE Table 1" },
];

export const sroItemsFixture = [{ srO_ITEM_ID: 18159, srO_ITEM_DESC: "56" }];

export type MockFetchResult = {
  status?: number;
  body?: unknown;
  rawBody?: string;
};

export type ReferenceValue =
  | MockFetchResult
  | ((url: URL, init?: RequestInit) => MockFetchResult);

export type ReferenceOverrides = {
  provinces?: ReferenceValue;
  documentTypes?: ReferenceValue;
  transactionTypes?: ReferenceValue;
  hsUom?: ReferenceValue;
  rates?: ReferenceValue;
  registration?: ReferenceValue;
  sroSchedules?: ReferenceValue;
  sroItems?: ReferenceValue;
};

function resolveReference(
  value: ReferenceValue | undefined,
  fallbackBody: unknown,
  url: URL,
  init?: RequestInit
): MockFetchResult {
  if (typeof value === "function") {
    return value(url, init);
  }
  if (value !== undefined) {
    return value;
  }
  return { body: fallbackBody };
}

export function referenceFixture(
  url: string,
  overrides: ReferenceOverrides = {},
  init?: RequestInit
): MockFetchResult | null {
  if (!url.startsWith("https://gw.fbr.gov.pk/")) {
    return null;
  }

  const parsed = new URL(url);

  switch (parsed.pathname) {
    case "/pdi/v1/provinces":
      return resolveReference(overrides.provinces, provincesFixture, parsed, init);
    case "/pdi/v1/doctypecode":
      return resolveReference(
        overrides.documentTypes,
        documentTypesFixture,
        parsed,
        init
      );
    case "/pdi/v1/transtypecode":
      return resolveReference(
        overrides.transactionTypes,
        transactionTypesFixture,
        parsed,
        init
      );
    case "/pdi/v2/HS_UOM":
      return resolveReference(overrides.hsUom, hsUomFixture, parsed, init);
    case "/pdi/v2/SaleTypeToRate":
      return resolveReference(overrides.rates, ratesFixture, parsed, init);
    case "/dist/v1/Get_Reg_Type":
      return resolveReference(
        overrides.registration,
        registrationFixture,
        parsed,
        init
      );
    case "/pdi/v1/SroSchedule":
      return resolveReference(
        overrides.sroSchedules,
        sroSchedulesFixture,
        parsed,
        init
      );
    case "/pdi/v2/SROItem":
      return resolveReference(overrides.sroItems, sroItemsFixture, parsed, init);
    default:
      return null;
  }
}

export type FetchRecord = {
  url: string;
  init?: RequestInit;
};

export function installFetchMock(
  handler: (
    url: string,
    init?: RequestInit
  ) => MockFetchResult | Promise<MockFetchResult>
): { requests: FetchRecord[]; restore: () => void } {
  const originalFetch = globalThis.fetch;
  const requests: FetchRecord[] = [];

  globalThis.fetch = (async (
    input: string | URL | Request,
    init?: RequestInit
  ): Promise<Response> => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    requests.push({ url, init });

    const result = await handler(url, init);
    const responseBody =
      result.rawBody !== undefined
        ? result.rawBody
        : JSON.stringify(result.body ?? null);

    return new Response(responseBody, {
      status: result.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  return {
    requests,
    restore: () => {
      globalThis.fetch = originalFetch;
    },
  };
}

export const validValidateResponse = {
  dated: "2026-12-16 16:03:24",
  validationResponse: {
    statusCode: "00",
    status: "Valid",
    error: "",
    invoiceStatuses: [
      {
        itemSNo: "1",
        statusCode: "00",
        status: "Valid",
        invoiceNo: "",
        errorCode: "",
        error: "",
      },
    ],
  },
};

export const validSubmitResponse = {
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
};

export const itemInvalidResponse = {
  dated: "2026-12-16 16:03:30",
  sourceInvoiceNo: "",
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
        invoiceNo: null,
        errorCode: "0046",
        error: "Provide rate.",
      },
    ],
  },
};

export const unauthorizedSellerResponse = {
  dated: "2026-12-16 16:03:34",
  sourceInvoiceNo: "",
  validationResponse: {
    statusCode: "01",
    status: "Invalid",
    errorCode: "0401",
    error:
      "Unauthorized access: Provided seller registration number is not 13 digits (CNIC) or 7 digits (NTN) or the authorized token does not exist against seller registration number",
  },
};

export const unauthorizedBuyerResponse = {
  dated: "2026-12-16 16:03:35",
  sourceInvoiceNo: "",
  validationResponse: {
    statusCode: "01",
    status: "Invalid",
    errorCode: "0402",
    error:
      "Unauthorized access: Provided buyer registration number is not 13 digits (CNIC) or 7 digits (NTN) or the authorized token does not exist against buyer registration number",
  },
};
