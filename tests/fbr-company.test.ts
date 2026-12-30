import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";

import { GET as firstGET, POST as firstPOST } from "../app/fbr-test/api/route";
import { GET, POST } from "../app/fbr-test-2/api/route";
import { BLANK_SELLER, SECOND_COMPANY } from "../src/lib/fbr/company";
import {
  FALLBACK_SANDBOX_TOKEN,
  resolveCompanyConfig,
} from "../src/lib/fbr/config";
import { clearReferenceCache } from "../src/lib/fbr/reference";
import { createSampleInvoice } from "../src/lib/fbr/sandbox";
import { resetRateLimiter } from "../src/lib/fbr/security";
import { installFetchMock, referenceFixture, validSubmitResponse } from "./helpers";

const KEY = "page-password";
const SETTINGS = {
  FBR_TEST_ACCESS_KEY: KEY,
  FBR2_SANDBOX_TOKEN: "second-sandbox-token",
  FBR2_SELLER_NTN: "1234567-8",
  FBR2_SELLER_NAME: "Second Company",
  FBR2_SELLER_PROVINCE: "Punjab",
  FBR2_SELLER_ADDRESS: "Test Address",
};

const savedEnv = { ...process.env };

beforeEach(() => {
  for (const name of Object.keys(process.env)) {
    if (/^FBR2?_/.test(name)) delete process.env[name];
  }
  Object.assign(process.env, SETTINGS);
  clearReferenceCache();
  resetRateLimiter();
});

afterEach(() => {
  for (const name of Object.keys(process.env)) {
    if (/^FBR2?_/.test(name)) delete process.env[name];
  }
  Object.assign(process.env, savedEnv);
});

function post(
  handler: typeof POST,
  path: string,
  invoice: unknown,
  key: string | null = KEY
) {
  return handler(
    new NextRequest(`http://localhost:3000${path}/api?mode=submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(key ? { "x-fbr-test-key": key } : {}),
      },
      body: JSON.stringify(invoice),
    })
  );
}

function mockFbr() {
  return installFetchMock(
    (url, init) => referenceFixture(url, {}, init) ?? { body: validSubmitResponse }
  );
}

function invoiceCall(calls: { url: string; init?: RequestInit }[]) {
  const call = calls.find(({ url }) => url.includes("/di_data/"));
  assert.ok(call, "no invoice was sent");
  return {
    url: call.url,
    token: new Headers(call.init?.headers).get("authorization"),
    invoice: JSON.parse(String(call.init?.body)),
  };
}

const blankInvoice = () =>
  createSampleInvoice({ scenarioId: "SN018", seller: BLANK_SELLER });

test("the second company sends its own token and seller to sandbox", async () => {
  const mock = mockFbr();
  try {
    const response = await post(POST, "/fbr-test-2", blankInvoice());
    const body = await response.json();
    assert.equal(body.environment, "sandbox");

    const sent = invoiceCall(mock.requests);
    assert.match(sent.url, /postinvoicedata_sb$/);
    assert.equal(sent.token, "Bearer second-sandbox-token");
    assert.equal(sent.invoice.sellerNTNCNIC, "1234567");
    assert.equal(sent.invoice.sellerBusinessName, "Second Company");
    assert.equal(sent.invoice.scenarioId, "SN018");
    assert.equal(JSON.stringify(body).includes("second-sandbox-token"), false);
  } finally {
    mock.restore();
  }
});

test("an invoice for a different seller is refused before reaching FBR", async () => {
  const mock = mockFbr();
  try {
    const response = await post(
      POST,
      "/fbr-test-2",
      createSampleInvoice({ scenarioId: "SN018" })
    );
    assert.equal(response.status, 400);
    assert.equal((await response.json()).code, "SELLER_MISMATCH");
    assert.equal(mock.requests.length, 0);
  } finally {
    mock.restore();
  }
});

test("the first company is unaffected by the second company's settings", async () => {
  process.env.FBR2_ENVIRONMENT = "production";
  process.env.FBR2_PRODUCTION_ENABLED = "true";
  process.env.FBR2_PRODUCTION_TOKEN = "second-production-token";
  const mock = mockFbr();
  try {
    await post(firstPOST, "/fbr-test", createSampleInvoice());
    const sent = invoiceCall(mock.requests);
    assert.match(sent.url, /postinvoicedata_sb$/);
    assert.equal(sent.token, `Bearer ${FALLBACK_SANDBOX_TOKEN}`);
    assert.equal(sent.invoice.sellerNTNCNIC, "7262904");
  } finally {
    mock.restore();
  }
});

test("the first company's production switch does not reach the second", () => {
  const result = resolveCompanyConfig(SECOND_COMPANY, {
    ...SETTINGS,
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_ENABLED: "true",
    FBR_PRODUCTION_TOKEN: "first-production-token",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.config.environment, "sandbox");
  assert.equal(result.config.token, "second-sandbox-token");
});

test("second company production needs its own switch and token", () => {
  const production = { ...SETTINGS, FBR2_ENVIRONMENT: "production" };
  const errorOf = (extra: Record<string, string>) => {
    const result = resolveCompanyConfig(SECOND_COMPANY, { ...production, ...extra });
    return result.ok ? null : result.error;
  };

  assert.match(
    errorOf({ FBR_PRODUCTION_ENABLED: "true" }) ?? "",
    /FBR2_PRODUCTION_ENABLED=true/
  );
  assert.match(
    errorOf({
      FBR2_PRODUCTION_ENABLED: "true",
      FBR_PRODUCTION_TOKEN: "first-production-token",
    }) ?? "",
    /FBR2_PRODUCTION_TOKEN is required/
  );
  assert.match(
    errorOf({
      FBR2_PRODUCTION_ENABLED: "true",
      FBR2_PRODUCTION_TOKEN: SETTINGS.FBR2_SANDBOX_TOKEN,
    }) ?? "",
    /FBR2_PRODUCTION_TOKEN matches FBR2_SANDBOX_TOKEN/
  );
  assert.equal(
    errorOf({
      FBR2_PRODUCTION_ENABLED: "true",
      FBR2_PRODUCTION_TOKEN: "second-production-token",
    }),
    null
  );
});

test("an incomplete setup sends nothing", async () => {
  const required = [
    ["FBR2_SANDBOX_TOKEN", /FBR2_SANDBOX_TOKEN is required/],
    ["FBR2_SELLER_NTN", /FBR2_SELLER_NTN/],
    ["FBR2_SELLER_NAME", /FBR2_SELLER_NAME/],
    ["FBR2_SELLER_PROVINCE", /FBR2_SELLER_PROVINCE/],
    ["FBR2_SELLER_ADDRESS", /FBR2_SELLER_ADDRESS/],
    ["FBR_TEST_ACCESS_KEY", /FBR2_TEST_ACCESS_KEY/],
  ] as const;

  const mock = mockFbr();
  try {
    for (const [name, message] of required) {
      const saved = process.env[name];
      delete process.env[name];
      const response = await post(POST, "/fbr-test-2", blankInvoice());
      assert.equal(response.status, 503, name);
      assert.match((await response.json()).error, message);
      process.env[name] = saved;
    }
    assert.equal(mock.requests.length, 0);
  } finally {
    mock.restore();
  }
});

test("a company's own access key replaces the shared one", async () => {
  process.env.FBR2_TEST_ACCESS_KEY = "second-password";
  const mock = mockFbr();
  try {
    assert.equal(
      (await post(POST, "/fbr-test-2", blankInvoice(), KEY)).status,
      401
    );
    assert.equal(
      (await post(POST, "/fbr-test-2", blankInvoice(), null)).status,
      401
    );
    assert.equal(mock.requests.length, 0);
    assert.equal(
      (await post(POST, "/fbr-test-2", blankInvoice(), "second-password")).status,
      200
    );
  } finally {
    mock.restore();
  }
});

test("public details name the right settings and hide the seller", async () => {
  const response = await GET(
    new NextRequest("http://localhost:3000/fbr-test-2/api")
  );
  const text = await response.text();
  const body = JSON.parse(text);
  assert.equal(body.token.source, "FBR2_SANDBOX_TOKEN");
  assert.equal(body.accessKeyRequired, true);
  assert.equal(body.sampleInvoice.sellerNTNCNIC, "");
  assert.match(body.usage.submit, /\/fbr-test-2\/api/);
  for (const secret of ["second-sandbox-token", "1234567", "Second Company"]) {
    assert.equal(text.includes(secret), false, secret);
  }

  const first = await (
    await firstGET(new NextRequest("http://localhost:3000/fbr-test/api"))
  ).json();
  assert.match(first.usage.submit, /\/fbr-test\/api/);
});
