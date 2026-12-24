import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";

import { GET, POST } from "../app/fbr-test/api/route";
import {
  FALLBACK_SANDBOX_TOKEN,
  getPublicFbrConfig,
  resolveFbrConfig,
} from "../src/lib/fbr/config";
import { clearReferenceCache } from "../src/lib/fbr/reference";
import { createSampleInvoice } from "../src/lib/fbr/sandbox";
import { resetRateLimiter } from "../src/lib/fbr/security";
import { fbrFetch, resolveRelayConfig } from "../src/lib/fbr/transport";
import type { FbrProxyResponse } from "../src/lib/fbr/types";
import {
  referenceFixture,
  unauthorizedSellerResponse,
  validSubmitResponse,
} from "./helpers";

const RELAY_URL = "https://relay.example/fbr-relay.php";
const RELAY_KEY = "k".repeat(64);
const SUBMIT_PATH = "/di_data/v1/di/postinvoicedata_sb";

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

type RelayCall = { url: string; init: RequestInit; headers: Headers };

beforeEach(() => {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("FBR_")) delete process.env[key];
  }
  process.env.FBR_RELAY_URL = RELAY_URL;
  process.env.FBR_RELAY_KEY = RELAY_KEY;
  clearReferenceCache();
  resetRateLimiter();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  process.env = { ...originalEnv };
});

function forwarded(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
      "X-Fbr-Upstream-Status": String(status),
    },
  });
}

/** Mocks the relay. Lookups get fixtures; invoices get the given handler. */
function mockRelay(onInvoice: (call: RelayCall) => Response): RelayCall[] {
  const calls: RelayCall[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init = {}) => {
    const call = {
      url: String(input),
      init,
      headers: new Headers(init.headers),
    };
    calls.push(call);
    const target = call.headers.get("X-Relay-Target") ?? "";
    if (target.startsWith("/di_data/")) return onInvoice(call);
    const lookup = referenceFixture(`https://gw.fbr.gov.pk${target}`);
    if (!lookup) throw new Error(`Unexpected target ${target}`);
    return forwarded(lookup.body, lookup.status);
  }) as typeof fetch;
  return calls;
}

async function send(mode: "submit" | "validate") {
  const response = await POST(
    new NextRequest(`http://localhost:3000/fbr-test/api?mode=${mode}`, {
      method: "POST",
      body: JSON.stringify(createSampleInvoice({ date: "2026-12-16" })),
    })
  );
  return {
    status: response.status,
    body: (await response.json()) as FbrProxyResponse,
  };
}

test("relay settings are optional but must be complete and safe", () => {
  assert.deepEqual(resolveRelayConfig({}), { ok: true, relay: null });
  assert.deepEqual(
    resolveRelayConfig({ FBR_RELAY_URL: RELAY_URL, FBR_RELAY_KEY: RELAY_KEY }),
    { ok: true, relay: { url: RELAY_URL, key: RELAY_KEY } }
  );

  const invalid = [
    { FBR_RELAY_URL: RELAY_URL },
    { FBR_RELAY_KEY: RELAY_KEY },
    { FBR_RELAY_URL: "not a url", FBR_RELAY_KEY: RELAY_KEY },
    { FBR_RELAY_URL: "http://relay.example/r.php", FBR_RELAY_KEY: RELAY_KEY },
    { FBR_RELAY_URL: RELAY_URL, FBR_RELAY_KEY: "too-short" },
  ];
  for (const env of invalid) {
    assert.equal(resolveRelayConfig(env).ok, false, JSON.stringify(env));
    assert.equal(resolveFbrConfig(env).ok, false, JSON.stringify(env));
  }
});

test("public config shows the connection but not the relay address or key", async () => {
  assert.equal(getPublicFbrConfig({}).connection, "direct");

  const response = await GET(
    new NextRequest("http://localhost:3000/fbr-test/api")
  );
  const text = await response.text();
  assert.equal(JSON.parse(text).connection, "relay");
  assert.equal(text.includes("relay.example"), false);
  assert.equal(text.includes(RELAY_KEY), false);
});

test("every FBR call of a submission goes through the relay", async () => {
  const calls = mockRelay(() => forwarded(validSubmitResponse));
  const { status, body } = await send("submit");

  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.referenceValidation?.ok, true);
  assert.ok(calls.length > 1);

  for (const { url, init, headers } of calls) {
    assert.equal(url, RELAY_URL);
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(headers.get("Authorization"), null);
    assert.equal(headers.get("X-Relay-Key"), RELAY_KEY);
    assert.equal(
      headers.get("X-Relay-Authorization"),
      `Bearer ${FALLBACK_SANDBOX_TOKEN}`
    );
  }

  const submissions = calls.filter(
    ({ headers }) => headers.get("X-Relay-Target") === SUBMIT_PATH
  );
  assert.equal(submissions.length, 1);
  assert.deepEqual(
    JSON.parse(String(submissions[0].init.body)),
    createSampleInvoice({ date: "2026-12-16" })
  );
});

test("FBR's own error status survives the relay", async () => {
  mockRelay(() => forwarded(unauthorizedSellerResponse, 401));
  const { status, body } = await send("validate");
  assert.equal(status, 401);
  assert.equal(body.upstreamStatus, 401);
  assert.equal(body.evaluation?.issues[0].code, "0401");
});

test("a relay refusal is not mistaken for an FBR answer", async () => {
  mockRelay(() =>
    Response.json(
      { relayError: "RELAY_KEY_INVALID", message: "The relay key is wrong." },
      { status: 401 }
    )
  );
  const { status, body } = await send("submit");
  assert.equal(status, 502);
  assert.equal(body.upstreamStatus, null);
  assert.equal("code" in body ? body.code : null, "FBR_RELAY_ERROR");
  assert.equal(
    "error" in body ? body.error : null,
    "Could not reach FBR: The relay key is wrong."
  );
});

test("an unclear relay failure warns that the invoice may be recorded", async () => {
  // A hosting error page, even with HTTP 200, has no FBR status header.
  mockRelay(() => new Response("<html>Please wait</html>", { status: 200 }));
  const submit = await send("submit");
  assert.equal(submit.status, 502);
  assert.match(
    "error" in submit.body ? submit.body.error : "",
    /without an FBR response\. The invoice may still have been recorded/
  );

  const validate = await send("validate");
  assert.doesNotMatch(
    "error" in validate.body ? validate.body.error : "",
    /may still have been recorded/
  );
});

test("the relay key is never sent for a non-FBR address", async () => {
  const calls = mockRelay(() => forwarded({}));
  await assert.rejects(fbrFetch("https://evil.example/pdi/v1/uom"), {
    name: "FbrRelayError",
  });
  assert.equal(calls.length, 0);
});
