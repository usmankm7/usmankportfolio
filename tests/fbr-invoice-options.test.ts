import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server";

import { GET } from "../app/fbr-test-2/api/route";
import { clearReferenceCache } from "../src/lib/fbr/reference";
import { resetRateLimiter } from "../src/lib/fbr/security";
import { installFetchMock, referenceFixture } from "./helpers";

const KEY = "page-password";
const savedEnv = { ...process.env };

function clearEnv() {
  for (const name of Object.keys(process.env)) {
    if (/^FBR2?_/.test(name)) delete process.env[name];
  }
}

beforeEach(() => {
  clearEnv();
  Object.assign(process.env, {
    FBR2_TEST_ACCESS_KEY: KEY,
    FBR2_SANDBOX_TOKEN: "second-sandbox-token",
    FBR2_SELLER_NTN: "1234567-8",
    FBR2_SELLER_NAME: "Second Company",
    FBR2_SELLER_PROVINCE: "Punjab",
    FBR2_SELLER_ADDRESS: "Test Address",
  });
  clearReferenceCache();
  resetRateLimiter();
});

afterEach(() => {
  clearEnv();
  Object.assign(process.env, savedEnv);
});

function get(query: string, key: string | null = KEY) {
  return GET(
    new NextRequest(`http://localhost:3000/fbr-test-2/api?${query}`, {
      headers: key ? { "x-fbr-test-key": key } : {},
    })
  );
}

function mockLists(failing?: string) {
  return installFetchMock((url, init) => {
    if (failing && url.includes(failing)) return { status: 500, body: {} };
    if (url.includes("/pdi/v1/uom")) {
      return { body: [{ uoM_ID: 13, description: "KG" }, { uoM_ID: 99, description: "KG" }] };
    }
    if (url.includes("transtypecode")) {
      return {
        body: [
          { transactioN_TYPE_ID: 75, transactioN_DESC: "Goods at standard rate (default)" },
          { transactioN_TYPE_ID: 18, transactioN_DESC: "Services" },
          { transactioN_TYPE_ID: 22, transactioN_DESC: "Services (FED in ST Mode)" },
        ],
      };
    }
    return referenceFixture(url, {}, init) ?? { status: 404 };
  });
}

test("lists and seller details need the page password", async () => {
  const mock = mockLists();
  try {
    for (const query of ["action=invoice-options", "action=schedules&rateId=728"]) {
      const response = await get(query, null);
      assert.equal(response.status, 401);
      assert.doesNotMatch(await response.text(), /Second Company|1234567/);
    }
    assert.equal(mock.requests.length, 0);
  } finally {
    mock.restore();
  }
});

test("invoice-options returns the seller and service lists only", async () => {
  const mock = mockLists();
  try {
    const response = await get("action=invoice-options&date=2026-12-30");
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.doesNotMatch(text, /second-sandbox-token|page-password/);
    const body = JSON.parse(text);
    assert.equal(body.environment, "sandbox");
    assert.equal(body.seller.sellerNTNCNIC, "1234567");
    assert.deepEqual(body.units, ["KG"]);
    assert.deepEqual(
      body.saleTypes.map((type: { description: string }) => type.description),
      ["Services", "Services (FED in ST Mode)"]
    );
    assert.equal(body.saleTypes[0].rates[0].description, "18%");
  } finally {
    mock.restore();
  }
});

test("schedules returns each schedule with its entries", async () => {
  const mock = mockLists();
  try {
    const response = await get("action=schedules&rateId=728&date=2026-12-30");
    assert.deepEqual(await response.json(), {
      schedules: [{ sroId: 444, description: "EIGHTH SCHEDULE Table 1", entries: ["56"] }],
    });
    for (const bad of ["action=schedules", "action=schedules&rateId=1&date=30-12-2026", "action=invoice-options&date=2026-13-45"]) {
      assert.equal((await get(bad)).status, 400, bad);
    }
  } finally {
    mock.restore();
  }
});

test("a failed list is reported, not returned half empty", async () => {
  const mock = mockLists("SaleTypeToRate");
  try {
    const response = await get("action=invoice-options");
    assert.equal(response.status, 502);
    assert.equal((await response.json()).code, "FBR_LISTS_UNAVAILABLE");
  } finally {
    mock.restore();
  }
});
