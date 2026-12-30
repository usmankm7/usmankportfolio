import type { FbrInvoice } from "./types";

type EnvRecord = Record<string, string | undefined>;

/**
 * Each company has its own page, FBR tokens and production switch. Its
 * settings are read from variables starting with `variablePrefix`. The relay,
 * rate limit, allowed origins and FBR_TEST_ROUTE_ENABLED are shared.
 */
export type FbrCompany = {
  label: string;
  basePath: string;
  variablePrefix: string;
  /**
   * The repository is public, so this company's seller details come from
   * server settings and are added to each invoice on the server.
   */
  sellerFromSettings: boolean;
};

export const FIRST_COMPANY: FbrCompany = {
  label: "Company 1",
  basePath: "/fbr-test",
  variablePrefix: "FBR",
  sellerFromSettings: false,
};

export const SECOND_COMPANY: FbrCompany = {
  label: "Company 2",
  basePath: "/fbr-test-2",
  variablePrefix: "FBR2",
  sellerFromSettings: true,
};

const COMPANY_SETTINGS = [
  "ENVIRONMENT",
  "PRODUCTION_ENABLED",
  "PRODUCTION_TOKEN",
  "SANDBOX_TOKEN",
] as const;

/**
 * Settings of one company under the standard FBR_* names. A company never
 * inherits another company's token or production switch. Only the page's access
 * key is shared, unless the company has its own.
 */
export function getCompanyEnv(
  company: FbrCompany,
  env: EnvRecord = process.env
): EnvRecord {
  if (company.variablePrefix === "FBR") {
    return env;
  }

  const companyEnv: EnvRecord = { ...env };
  for (const setting of COMPANY_SETTINGS) {
    companyEnv[`FBR_${setting}`] = env[`${company.variablePrefix}_${setting}`];
  }
  companyEnv.FBR_TEST_ACCESS_KEY =
    env[`${company.variablePrefix}_TEST_ACCESS_KEY`]?.trim() ||
    env.FBR_TEST_ACCESS_KEY;
  return companyEnv;
}

export type FbrSeller = Pick<
  FbrInvoice,
  "sellerNTNCNIC" | "sellerBusinessName" | "sellerProvince" | "sellerAddress"
>;

/** Shown in place of seller details that only the server knows. */
export const BLANK_SELLER: FbrSeller = {
  sellerNTNCNIC: "",
  sellerBusinessName: "",
  sellerProvince: "",
  sellerAddress: "",
};

export type SellerResult =
  | { ok: true; seller: FbrSeller }
  | { ok: false; error: string };

/** FBR expects 7 digits, but IRIS shows an NTN with a check digit: 1234567-8. */
function normalizeSellerNumber(value: string): string {
  return /^\d{7}-\d$/.test(value) ? value.slice(0, 7) : value.replace(/-/g, "");
}

export function resolveCompanySeller(
  company: FbrCompany,
  env: EnvRecord = process.env
): SellerResult {
  const read = (name: string) =>
    env[`${company.variablePrefix}_SELLER_${name}`]?.trim() ?? "";

  const missing = ["NTN", "NAME", "PROVINCE", "ADDRESS"].filter(
    (name) => !read(name)
  );
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Missing seller settings: ${missing
        .map((name) => `${company.variablePrefix}_SELLER_${name}`)
        .join(", ")}.`,
    };
  }

  const sellerNTNCNIC = normalizeSellerNumber(read("NTN"));
  if (!/^(?:\d{7}|\d{13})$/.test(sellerNTNCNIC)) {
    return {
      ok: false,
      error: `${company.variablePrefix}_SELLER_NTN must be a 7-digit NTN or 13-digit CNIC.`,
    };
  }

  return {
    ok: true,
    seller: {
      sellerNTNCNIC,
      sellerBusinessName: read("NAME"),
      sellerProvince: read("PROVINCE"),
      sellerAddress: read("ADDRESS"),
    },
  };
}

/**
 * Fill blank seller fields from settings. An invoice naming a different seller
 * is refused, so one company's invoice cannot go out through another's page.
 */
export function applySeller(
  invoice: Record<string, unknown>,
  seller: FbrSeller
):
  | { ok: true; invoice: Record<string, unknown>; filled: boolean }
  | { ok: false; error: string } {
  const isBlank = (value: unknown) =>
    value === undefined || value === null || String(value).trim() === "";

  if (
    !isBlank(invoice.sellerNTNCNIC) &&
    normalizeSellerNumber(String(invoice.sellerNTNCNIC).trim()) !==
      seller.sellerNTNCNIC
  ) {
    return {
      ok: false,
      error:
        "The invoice's sellerNTNCNIC belongs to a different company than this page. Leave it blank to use the saved seller.",
    };
  }

  const blankFields = (Object.keys(seller) as (keyof FbrSeller)[]).filter(
    (field) => isBlank(invoice[field])
  );
  return {
    ok: true,
    filled: blankFields.length > 0,
    invoice: {
      ...invoice,
      sellerNTNCNIC: seller.sellerNTNCNIC,
      ...Object.fromEntries(blankFields.map((field) => [field, seller[field]])),
    },
  };
}
