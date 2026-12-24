import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";

import { GET, POST } from "../app/fbr-test/api/route";
import { FALLBACK_SANDBOX_TOKEN } from "../src/lib/fbr/config";
import { clearReferenceCache } from "../src/lib/fbr/reference";
import { resetRateLimiter } from "../src/lib/fbr/security";
import { createSampleInvoice } from "../src/lib/fbr/sandbox";
import type {
  FbrProxyResponse,
  RegistrationLookupResponse,
} from "../src/lib/fbr/types";
import {
  installFetchMock,
  itemInvalidResponse,
  referenceFixture,
  unauthorizedBuyerResponse,
  unauthorizedSellerResponse,
  validSubmitResponse,
  validValidateResponse,
  type MockFetchResult,
  type ReferenceOverrides,
} from "./helpers";

const FBR_ENV_KEYS = [
  "FBR_ENVIRONMENT",
  "FBR_PRODUCTION_ENABLED",
  "FBR_PRODUCTION_TOKEN",
  "FBR_RELAY_KEY",
  "FBR_RELAY_URL",
  "FBR_SANDBOX_TOKEN",
  "FBR_TEST_ACCESS_KEY",
  "FBR_TEST_RATE_LIMIT_MAX",
  "FBR_TEST_ALLOWED_ORIGINS",
  "FBR_TEST_ROUTE_ENABLED",
] as const;

let savedEnv: Partial<Record<(typeof FBR_ENV_KEYS)[number], string | undefined>> =
  {};
let ipCounter = 1;

function nextIp(): string {
  const index = ipCounter;
  ipCounter += 1;
  return `203.0.${Math.floor(index / 250)}.${(index % 250) + 1}`;
}

beforeEach(() => {
  clearReferenceCache();
  resetRateLimiter();
  savedEnv = {};
  for (const key of FBR_ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of FBR_ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

function makePostRequest(
  body: unknown,
  options: {
    mode?: "submit" | "validate";
    rawBody?: string;
    headers?: Record<string, string>;
  } = {}
): NextRequest {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "x-forwarded-for": nextIp(),
    ...(options.headers ?? {}),
  };

  const mode = options.mode ?? "submit";
  return new NextRequest(`http://localhost:3000/fbr-test/api?mode=${mode}`, {
    method: "POST",
    headers,
    body: options.rawBody ?? JSON.stringify(body),
  });
}

function installGatewayMock(options: {
  fbr: (url: string, init?: RequestInit) => MockFetchResult;
  reference?: ReferenceOverrides;
}) {
  return installFetchMock((url, init) => {
    if (url.startsWith("https://gw.fbr.gov.pk/di_data/v1/di/")) {
      return options.fbr(url, init);
    }
    const reference = referenceFixture(url, options.reference ?? {}, init);
    if (reference) return reference;
    throw new Error(`Unexpected upstream fetch: ${url}`);
  });
}

async function readProxyResponse(response: Response): Promise<FbrProxyResponse> {
  return (await response.json()) as FbrProxyResponse;
}

test("POST validate sends the server-side sandbox token and reports Valid", async () => {
  let upstreamCall: { url: string; init?: RequestInit } | null = null;
  const mock = installGatewayMock({
    fbr: (url, init) => {
      upstreamCall = { url, init };
      return { body: validValidateResponse };
    },
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const response = await POST(
      makePostRequest(invoice, { mode: "validate" })
    );
    assert.equal(response.status, 200);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, true);
    assert.equal(body.mode, "validate");
    assert.equal(body.environment, "sandbox");
    assert.equal(
      body.endpoint,
      "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata_sb"
    );
    assert.equal(body.upstreamStatus, 200);
    assert.equal(body.evaluation?.valid, true);
    assert.equal(body.referenceValidation?.ok, true);
    assert.deepEqual(body.notes, []);

    assert.ok(upstreamCall);
    const call = upstreamCall as { url: string; init?: RequestInit };
    assert.equal(call.url, body.endpoint);
    assert.equal(call.init?.method, "POST");
    const headers = new Headers(call.init?.headers);
    assert.equal(
      headers.get("authorization"),
      `Bearer ${FALLBACK_SANDBOX_TOKEN}`
    );
    assert.deepEqual(JSON.parse(String(call.init?.body)), invoice);
    assert.equal(JSON.stringify(body).includes(FALLBACK_SANDBOX_TOKEN), false);
  } finally {
    mock.restore();
  }
});

test("POST submit calls postinvoicedata_sb and returns the invoice number", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validSubmitResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const response = await POST(makePostRequest(invoice, { mode: "submit" }));
    assert.equal(response.status, 200);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, true);
    assert.equal(
      body.endpoint,
      "https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb"
    );
    assert.equal(body.evaluation?.valid, true);
    assert.equal(
      body.evaluation?.invoiceNumber,
      "7262904DIQ0WRXV256378"
    );
  } finally {
    mock.restore();
  }
});

test("item-level invalid response with statusCode 00 is not marked valid", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: itemInvalidResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    invoice.items[0].rate = "99%";
    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 200);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, false);
    assert.equal(body.upstreamStatus, 200);
    assert.equal(body.evaluation?.valid, false);
    assert.equal(body.evaluation?.kind, "invalid");
    assert.equal(body.evaluation?.issues.length, 1);
    assert.equal(body.evaluation?.issues[0].scope, "item");
    assert.equal(body.evaluation?.issues[0].itemSNo, "1");
    assert.equal(body.evaluation?.issues[0].code, "0046");
    assert.equal(body.evaluation?.issues[0].message, "Provide rate.");
    assert.match(body.evaluation?.issues[0].friendly ?? "", /Rate is invalid/i);
  } finally {
    mock.restore();
  }
});

test("0401 seller authorization errors are surfaced with a friendly message", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ status: 401, body: unauthorizedSellerResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    invoice.sellerNTNCNIC = "1234567";
    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 401);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, false);
    assert.equal(body.upstreamStatus, 401);
    assert.equal(body.evaluation?.valid, false);
    assert.equal(body.evaluation?.issues[0].code, "0401");
    assert.match(
      body.evaluation?.issues[0].friendly ?? "",
      /Seller NTN\/CNIC is not authorized/i
    );
  } finally {
    mock.restore();
  }
});

test("0402 buyer authorization errors are surfaced with a friendly message", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ status: 401, body: unauthorizedBuyerResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 401);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, false);
    assert.equal(body.evaluation?.issues[0].code, "0402");
    assert.match(
      body.evaluation?.issues[0].friendly ?? "",
      /Buyer NTN\/CNIC is not authorized/i
    );
  } finally {
    mock.restore();
  }
});

test("malformed JSON request bodies return 400 without contacting FBR", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const response = await POST(
      makePostRequest(null, { rawBody: "{not valid json" })
    );
    assert.equal(response.status, 400);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, false);
    assert.equal(
      "error" in body ? body.error : null,
      "Request body must be valid JSON."
    );
    assert.equal(mock.requests.length, 0);
  } finally {
    mock.restore();
  }
});

test("upstream timeouts return 502 with a readable timeout error", async () => {
  const mock = installFetchMock((url) => {
    if (url.startsWith("https://gw.fbr.gov.pk/di_data/v1/di/")) {
      const error = new Error("The operation was aborted due to timeout");
      error.name = "TimeoutError";
      throw error;
    }
    const reference = referenceFixture(url);
    if (reference) return reference;
    throw new Error(`Unexpected fetch ${url}`);
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 502);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, false);
    assert.equal(body.upstreamStatus, null);
    assert.equal("code" in body ? body.code : null, "FBR_TIMEOUT");
    assert.equal(
      "error" in body ? body.error : null,
      "FBR did not respond within 30 seconds."
    );
    assert.equal(body.referenceValidation?.ok, true);
  } finally {
    mock.restore();
  }
});

test("non-JSON upstream responses are preserved as malformed", async () => {
  const mock = installGatewayMock({
    fbr: () => ({
      status: 502,
      rawBody: "<html><body>Bad Gateway</body></html>",
    }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    const response = await POST(makePostRequest(invoice, { mode: "submit" }));
    assert.equal(response.status, 502);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, false);
    assert.equal(body.upstreamStatus, 502);
    assert.equal(body.response, null);
    assert.match(
      "rawResponse" in body ? body.rawResponse ?? "" : "",
      /Bad Gateway/
    );
    assert.equal(body.evaluation?.valid, false);
    assert.equal(body.evaluation?.kind, "malformed");
    assert.equal(body.evaluation?.issues[0].scope, "response");
  } finally {
    mock.restore();
  }
});

test("access key gate rejects missing/wrong keys and accepts the configured key", async () => {
  process.env.FBR_TEST_ACCESS_KEY = "open-sesame";
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });

    const missing = await POST(makePostRequest(invoice));
    assert.equal(missing.status, 401);
    const missingBody = await readProxyResponse(missing);
    assert.equal(missingBody.ok, false);
    assert.equal("code" in missingBody ? missingBody.code : null, "ACCESS_KEY_REQUIRED");
    assert.match(
      "error" in missingBody ? missingBody.error : "",
      /x-fbr-test-key/
    );

    const wrong = await POST(
      makePostRequest(invoice, { headers: { "x-fbr-test-key": "wrong" } })
    );
    assert.equal(wrong.status, 401);
    assert.equal(mock.requests.length, 0);

    const valid = await POST(
      makePostRequest(invoice, {
        headers: { "x-fbr-test-key": "open-sesame" },
      })
    );
    assert.equal(valid.status, 200);
    const validBody = await readProxyResponse(valid);
    assert.equal(validBody.ok, true);
  } finally {
    mock.restore();
  }
});

test("cross-origin browser requests are rejected while same-origin and configured origins pass", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });

    const crossOrigin = await POST(
      makePostRequest(invoice, {
        headers: { origin: "https://evil.example" },
      })
    );
    assert.equal(crossOrigin.status, 403);
    const crossBody = await readProxyResponse(crossOrigin);
    assert.equal(
      "code" in crossBody ? crossBody.code : null,
      "ORIGIN_NOT_ALLOWED"
    );
    assert.equal(mock.requests.length, 0);

    const sameOrigin = await POST(
      makePostRequest(invoice, {
        headers: { origin: "http://localhost:3000" },
      })
    );
    assert.equal(sameOrigin.status, 200);

    process.env.FBR_TEST_ALLOWED_ORIGINS = "https://partner.example";
    const allowedExtra = await POST(
      makePostRequest(invoice, {
        headers: { origin: "https://partner.example" },
      })
    );
    assert.equal(allowedExtra.status, 200);
  } finally {
    mock.restore();
  }
});

test("rate limiting returns 429 with Retry-After after the configured limit", async () => {
  process.env.FBR_TEST_RATE_LIMIT_MAX = "3";
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const ip = "198.51.100.7";
    const statuses: number[] = [];
    let lastResponse: Response | null = null;

    for (let index = 0; index < 4; index += 1) {
      const response = await POST(
        makePostRequest(null, {
          rawBody: "{bad json",
          headers: { "x-forwarded-for": ip },
        })
      );
      statuses.push(response.status);
      lastResponse = response;
    }

    assert.deepEqual(statuses, [400, 400, 400, 429]);
    assert.ok(lastResponse);
    assert.ok(Number(lastResponse.headers.get("retry-after")) > 0);
    const body = await readProxyResponse(lastResponse);
    assert.equal("code" in body ? body.code : null, "RATE_LIMITED");
    assert.equal(mock.requests.length, 0);
  } finally {
    mock.restore();
  }
});

test("production mode refuses to run without enable flag and production token", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    process.env.FBR_ENVIRONMENT = "production";

    const disabled = await POST(makePostRequest(invoice));
    assert.equal(disabled.status, 503);
    const disabledBody = await readProxyResponse(disabled);
    assert.equal(
      "code" in disabledBody ? disabledBody.code : null,
      "FBR_CONFIG_ERROR"
    );
    assert.match(
      "error" in disabledBody ? disabledBody.error : "",
      /FBR_PRODUCTION_ENABLED/
    );
    assert.equal(mock.requests.length, 0);

    process.env.FBR_PRODUCTION_ENABLED = "true";
    const noToken = await POST(makePostRequest(invoice));
    assert.equal(noToken.status, 503);
    const noTokenBody = await readProxyResponse(noToken);
    assert.match(
      "error" in noTokenBody ? noTokenBody.error : "",
      /FBR_PRODUCTION_TOKEN/
    );
    assert.equal(mock.requests.length, 0);
  } finally {
    mock.restore();
  }
});

test("production requests use the production endpoint/token and remove scenarioId", async () => {
  process.env.FBR_ENVIRONMENT = "production";
  process.env.FBR_PRODUCTION_ENABLED = "true";
  process.env.FBR_PRODUCTION_TOKEN = "prod-token-abc";

  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    assert.equal(invoice.scenarioId, "SN002");

    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 200);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, true);
    assert.equal(body.environment, "production");
    assert.equal(
      body.endpoint,
      "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata"
    );
    assert.ok(
      body.notes?.some((note) => note.includes("Removed scenarioId"))
    );

    const upstream = mock.requests.find((request) =>
      request.url.startsWith("https://gw.fbr.gov.pk/di_data/")
    );
    assert.ok(upstream);
    assert.equal(
      upstream.url,
      "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata"
    );
    const headers = new Headers(upstream.init?.headers);
    assert.equal(headers.get("authorization"), "Bearer prod-token-abc");
    const sentInvoice = JSON.parse(String(upstream.init?.body)) as Record<
      string,
      unknown
    >;
    assert.equal("scenarioId" in sentInvoice, false);
    assert.equal(sentInvoice.sellerNTNCNIC, "7262904");
    assert.equal(body.referenceValidation?.ok, true);
  } finally {
    mock.restore();
  }
});

test("sandbox auto-selects SN001/SN002 from Get_Reg_Type when scenarioId is missing", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
    reference: {
      registration: {
        body: {
          statuscode: "00",
          REGISTRATION_NO: "7654321",
          REGISTRATION_TYPE: "Registered",
        },
      },
    },
  });

  try {
    const invoice = createSampleInvoice({ date: "2026-12-16" });
    delete invoice.scenarioId;
    invoice.buyerRegistrationType = "Unregistered";

    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 200);

    const body = await readProxyResponse(response);
    assert.equal(body.ok, true);
    assert.ok(
      body.notes?.some((note) =>
        note.includes("Auto-selected scenarioId SN001")
      )
    );

    const upstream = mock.requests.find((request) =>
      request.url.startsWith("https://gw.fbr.gov.pk/di_data/")
    );
    assert.ok(upstream);
    const sentInvoice = JSON.parse(String(upstream.init?.body)) as Record<
      string,
      unknown
    >;
    assert.equal(sentInvoice.scenarioId, "SN001");
    assert.equal(sentInvoice.buyerRegistrationType, "Registered");
  } finally {
    mock.restore();
  }
});

test("GET registration-type action returns normalized buyer registration info", async () => {
  const mock = installGatewayMock({
    fbr: () => {
      throw new Error("Invoice endpoint should not be called");
    },
    reference: {
      registration: {
        body: {
          statuscode: "00",
          REGISTRATION_NO: "7654321",
          REGISTRATION_TYPE: "Registered",
        },
      },
    },
  });

  try {
    const response = await GET(
      new NextRequest(
        "http://localhost:3000/fbr-test/api?action=registration-type&ntn=7654321",
        { headers: { "x-forwarded-for": nextIp() } }
      )
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as RegistrationLookupResponse;
    assert.equal(body.ok, true);
    assert.equal(body.registrationNo, "7654321");
    assert.equal(body.registrationType, "Registered");

    const bad = await GET(
      new NextRequest(
        "http://localhost:3000/fbr-test/api?action=registration-type&ntn=abc",
        { headers: { "x-forwarded-for": nextIp() } }
      )
    );
    assert.equal(bad.status, 400);
  } finally {
    mock.restore();
  }
});

test("GET info exposes safe config without leaking tokens", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const response = await GET(
      new NextRequest("http://localhost:3000/fbr-test/api")
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      environment: string;
      endpoints: { submit: string; validate: string };
      token: { configured: boolean; source: string | null };
      accessKeyRequired: boolean;
      sampleInvoice: { sellerNTNCNIC: string; scenarioId?: string };
    };

    assert.equal(body.environment, "sandbox");
    assert.equal(body.token.configured, true);
    assert.equal(body.token.source, "built-in sandbox token");
    assert.equal(body.accessKeyRequired, false);
    assert.equal(body.sampleInvoice.sellerNTNCNIC, "7262904");
    assert.equal(body.sampleInvoice.scenarioId, "SN002");
    assert.equal(
      JSON.stringify(body).includes(FALLBACK_SANDBOX_TOKEN),
      false
    );
  } finally {
    mock.restore();
  }
});

test("sandbox auto-selects a service scenario from the sale type", async () => {
  const mock = installGatewayMock({
    fbr: () => ({ body: validValidateResponse }),
  });

  try {
    const invoice = createSampleInvoice({
      date: "2026-12-16",
      scenarioId: "SN019",
    });
    delete invoice.scenarioId;

    const response = await POST(makePostRequest(invoice, { mode: "validate" }));
    assert.equal(response.status, 200);

    const upstream = mock.requests.find((request) =>
      request.url.startsWith("https://gw.fbr.gov.pk/di_data/")
    );
    assert.ok(upstream);
    const sentInvoice = JSON.parse(String(upstream.init?.body)) as Record<
      string,
      unknown
    >;
    assert.equal(sentInvoice.scenarioId, "SN019");
  } finally {
    mock.restore();
  }
});
