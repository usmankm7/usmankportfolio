/**
 * Runs the real relay/fbr-relay.php under PHP's built-in server against a fake
 * FBR. Skipped when PHP is not installed; set PHP_BINARY to use a specific one.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";

import { fbrFetch } from "../src/lib/fbr/transport";

const php = process.env.PHP_BINARY || "php";
const hasPhp = spawnSync(php, ["-v"]).status === 0;

const KEY = "a1".repeat(32);
const FBR = "https://gw.fbr.gov.pk";
const SANDBOX = "/di_data/v1/di/validateinvoicedata_sb";
const PRODUCTION = "/di_data/v1/di/postinvoicedata";

type FbrCall = {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
  body: string;
};

describe("fbr-relay.php", { skip: hasPhp ? false : "PHP is not installed" }, () => {
  let folder: string;
  let configFile: string;
  let relayUrl: string;
  let fakeFbr: Server;
  let relay: ChildProcess;
  let calls: FbrCall[] = [];
  let reply = { status: 200, body: "{}", location: "" };
  const originalEnv = { ...process.env };

  function writeConfig(key: string, allowProduction = false) {
    writeFileSync(
      configFile,
      `<?php return ['key' => '${key}', 'allow_production' => ${allowProduction}];`
    );
  }

  async function listen(server: Server): Promise<number> {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return (server.address() as AddressInfo).port;
  }

  function callRelay(
    target: string,
    options: { key?: string; token?: string; method?: string; body?: string } = {}
  ) {
    const method = options.method ?? "POST";
    return fetch(relayUrl, {
      method,
      headers: {
        "X-Relay-Key": options.key ?? KEY,
        "X-Relay-Target": target,
        "X-Relay-Authorization": options.token ?? "Bearer test-token",
      },
      ...(method === "POST" ? { body: options.body ?? "{}" } : {}),
    });
  }

  async function assertRefused(
    response: Response,
    status: number,
    code: string
  ) {
    assert.equal(response.status, status);
    assert.equal(response.headers.get("X-Fbr-Upstream-Status"), null);
    assert.equal((await response.json()).relayError, code);
    assert.equal(calls.length, 0);
  }

  before(async () => {
    fakeFbr = createServer(async (request, response) => {
      let body = "";
      for await (const chunk of request) body += chunk;
      calls.push({
        method: request.method,
        url: request.url,
        headers: request.headers,
        body,
      });
      response.writeHead(reply.status, {
        "Content-Type": "application/json",
        ...(reply.location ? { Location: reply.location } : {}),
      });
      response.end(reply.body);
    });
    const fbrPort = await listen(fakeFbr);

    const placeholder = createServer();
    const relayPort = await listen(placeholder);
    await new Promise((resolve) => placeholder.close(resolve));

    folder = mkdtempSync(path.join(tmpdir(), "fbr-relay-"));
    configFile = path.join(folder, "fbr-relay-config.php");
    const webRoot = path.join(folder, "public_html");
    mkdirSync(webRoot);

    // The shipped script only allows FBR over https, so the copy under test
    // needs exactly these two changes to reach the fake server.
    const source = readFileSync("relay/fbr-relay.php", "utf8");
    const patched = source
      .replace(`'${FBR}'`, `'http://127.0.0.1:${fbrPort}'`)
      .replace("CURLPROTO_HTTPS", "CURLPROTO_HTTP");
    assert.ok(patched.includes(`127.0.0.1:${fbrPort}`));
    assert.ok(patched.includes("=> CURLPROTO_HTTP,"));
    writeFileSync(path.join(webRoot, "fbr-relay.php"), patched);

    relay = spawn(php, ["-S", `127.0.0.1:${relayPort}`, "-t", webRoot], {
      stdio: "ignore",
    });
    relayUrl = `http://127.0.0.1:${relayPort}/fbr-relay.php`;

    for (let attempt = 0; ; attempt += 1) {
      try {
        await fetch(relayUrl);
        break;
      } catch (error) {
        if (attempt >= 50) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  });

  after(() => {
    relay?.kill();
    fakeFbr?.close();
    if (folder) rmSync(folder, { recursive: true, force: true });
  });

  beforeEach(() => {
    calls = [];
    reply = { status: 200, body: "{}", location: "" };
    writeConfig(KEY);
    process.env.FBR_RELAY_URL = relayUrl;
    process.env.FBR_RELAY_KEY = KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  test("forwards an invoice unchanged and returns FBR's answer", async () => {
    reply.body = '{"status":"Valid","note":"ٹیسٹ"}';
    const invoice = JSON.stringify({ item: "خدمات", pad: "x".repeat(5000) });
    const response = await fbrFetch(`${FBR}${SANDBOX}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer real-token",
        "Content-Type": "application/json",
      },
      body: invoice,
    });

    assert.equal(response.status, 200);
    assert.equal(await response.text(), reply.body);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "POST");
    assert.equal(calls[0].url, SANDBOX);
    assert.equal(calls[0].body, invoice);
    assert.equal(calls[0].headers.authorization, "Bearer real-token");
    assert.equal(calls[0].headers["content-type"], "application/json");
    assert.equal(calls[0].headers["x-relay-key"], undefined);
  });

  test("forwards lookups as GET with their query string", async () => {
    const query = "/pdi/v2/SaleTypeToRate?date=24-Dec-2026&transTypeId=18&x=a%20b";
    await fbrFetch(`${FBR}${query}`, {
      headers: { Authorization: "Bearer t" },
    });
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[0].url, query);
    assert.equal(calls[0].body, "");
  });

  test("keeps FBR's error status and does not follow redirects", async () => {
    reply = { status: 401, body: '{"error":"no"}', location: "" };
    const denied = await fbrFetch(`${FBR}${SANDBOX}`, {
      method: "POST",
      headers: { Authorization: "Bearer t" },
      body: "{}",
    });
    assert.equal(denied.status, 401);
    assert.equal(await denied.text(), '{"error":"no"}');

    calls = [];
    reply = { status: 302, body: "", location: "/pdi/v1/uom" };
    const redirected = await callRelay(SANDBOX);
    assert.equal(redirected.headers.get("X-Fbr-Upstream-Status"), "302");
    assert.equal(calls.length, 1);
  });

  test("refuses wrong keys and an unsafe config", async () => {
    await assertRefused(await callRelay(SANDBOX, { key: "" }), 401, "RELAY_KEY_INVALID");
    await assertRefused(
      await callRelay(SANDBOX, { key: "b2".repeat(32) }),
      401,
      "RELAY_KEY_INVALID"
    );

    writeConfig("");
    await assertRefused(
      await callRelay(SANDBOX, { key: "" }),
      503,
      "RELAY_NOT_CONFIGURED"
    );
    rmSync(configFile);
    await assertRefused(await callRelay(SANDBOX), 503, "RELAY_NOT_CONFIGURED");
  });

  test("blocks production invoices until the config allows them", async () => {
    await assertRefused(
      await callRelay(PRODUCTION),
      403,
      "RELAY_PRODUCTION_BLOCKED"
    );
    writeConfig(KEY, true);
    assert.equal((await callRelay(PRODUCTION)).status, 200);
    assert.equal(calls[0].url, PRODUCTION);
  });

  test("refuses every address that is not on the list", async () => {
    const targets = [
      "",
      "/",
      "/other",
      "https://evil.example/",
      "//evil.example/pdi/v1/uom",
      "@evil.example/pdi/v1/uom",
      ".evil.example/pdi/v1/uom",
      "/pdi/v1/../v1/uom",
      "/pdi/v1/uom/extra",
      "/pdi/v1/uom#x",
      `${SANDBOX}/../postinvoicedata`,
      "/di_data/v1/di/postinvoicedata%5fsb",
    ];
    for (const target of targets) {
      await assertRefused(
        await callRelay(target),
        403,
        "RELAY_TARGET_NOT_ALLOWED"
      );
    }
  });

  test("refuses bad methods, tokens and bodies", async () => {
    await assertRefused(
      await callRelay(SANDBOX, { method: "GET" }),
      405,
      "RELAY_METHOD_NOT_ALLOWED"
    );
    await assertRefused(
      await callRelay(SANDBOX, { token: "" }),
      400,
      "RELAY_TOKEN_MISSING"
    );
    await assertRefused(
      await callRelay(SANDBOX, { body: "" }),
      400,
      "RELAY_BODY_MISSING"
    );
    await assertRefused(
      await callRelay(SANDBOX, { body: "x".repeat(256_001) }),
      413,
      "RELAY_BODY_TOO_LARGE"
    );
  });
});
