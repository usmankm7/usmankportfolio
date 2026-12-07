import type { NextRequest } from "next/server";

import { isFbrTestEnabled } from "@/lib/fbr/enabled";
import {
  FBR_SANDBOX_ENDPOINTS,
  createSampleInvoice,
  type FbrSandboxMode,
} from "@/lib/fbr/sandbox";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const REQUEST_TIMEOUT_MS = 30_000;

// Sandbox-only credential provided for this test harness. Override it with
// FBR_SANDBOX_TOKEN and remove the fallback before using this route in production.
const FALLBACK_SANDBOX_TOKEN = "9758901b-2b8f-32fa-93a2-d8f0a155349a";

function disabledResponse() {
  return Response.json(
    {
      ok: false,
      error:
        "The FBR test route is disabled. Set FBR_TEST_ROUTE_ENABLED=true to enable it.",
    },
    { status: 404 }
  );
}

function getMode(request: NextRequest, body: unknown): FbrSandboxMode {
  const queryMode = request.nextUrl.searchParams.get("mode");
  if (queryMode === "validate" || queryMode === "submit") {
    return queryMode;
  }

  if (body && typeof body === "object" && !Array.isArray(body)) {
    const bodyMode = (body as Record<string, unknown>).mode;
    if (bodyMode === "validate" || bodyMode === "submit") {
      return bodyMode;
    }
  }

  return "submit";
}

/**
 * Supports both the raw invoice body and a `{ mode, invoice }` wrapper. The
 * raw body keeps the route curl/Postman-friendly.
 */
function unwrapInvoice(body: unknown): unknown {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const record = body as Record<string, unknown>;
    if (record.invoice && typeof record.invoice === "object") {
      return record.invoice;
    }
  }

  return body;
}

/**
 * FBR sometimes returns JSON with a trailing comma. Try a normal parse first,
 * then remove trailing commas so the UI can show the structured response.
 */
function parseFbrJson(raw: string): unknown {
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    try {
      return JSON.parse(raw.replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}

export async function GET() {
  if (!isFbrTestEnabled()) {
    return disabledResponse();
  }

  return Response.json({
    name: "FBR DI sandbox test proxy",
    endpoints: FBR_SANDBOX_ENDPOINTS,
    token: {
      configured: true,
      source: process.env.FBR_SANDBOX_TOKEN
        ? "FBR_SANDBOX_TOKEN"
        : "built-in sandbox token",
    },
    usage: {
      submit: "POST /fbr-test/api?mode=submit with the invoice JSON body",
      validate: "POST /fbr-test/api?mode=validate with the invoice JSON body",
    },
    sampleInvoice: createSampleInvoice(),
  });
}

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();

  if (!isFbrTestEnabled()) {
    console.warn(`[fbr-test][${requestId}] Route is disabled.`);
    return disabledResponse();
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    console.warn(`[fbr-test][${requestId}] Request body was not valid JSON.`);
    return Response.json(
      { ok: false, error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const mode = getMode(request, body);
  const invoice = unwrapInvoice(body);

  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) {
    console.warn(
      `[fbr-test][${requestId}] Request body was not an invoice object.`
    );
    return Response.json(
      { ok: false, error: "Request body must be an invoice JSON object." },
      { status: 400 }
    );
  }

  const token =
    process.env.FBR_SANDBOX_TOKEN?.trim() || FALLBACK_SANDBOX_TOKEN;
  const endpoint = FBR_SANDBOX_ENDPOINTS[mode];
  const startedAt = Date.now();

  console.log(
    `[fbr-test][${requestId}] Sending invoice to FBR\n${JSON.stringify(
      {
        mode,
        endpoint,
        tokenSource: process.env.FBR_SANDBOX_TOKEN
          ? "FBR_SANDBOX_TOKEN"
          : "built-in sandbox token",
        invoice,
      },
      null,
      2
    )}`
  );

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(invoice),
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const raw = await upstream.text();
    let parsed: unknown = null;

    try {
      parsed = parseFbrJson(raw);
    } catch {
      // FBR sometimes returns XML/HTML (for example WSO2 endpoint faults).
    }

    console.log(
      `[fbr-test][${requestId}] FBR responded\n${JSON.stringify(
        {
          upstreamStatus: upstream.status,
          upstreamOk: upstream.ok,
          durationMs: Date.now() - startedAt,
          contentType: upstream.headers.get("content-type"),
          response: parsed,
          ...(parsed === null ? { rawResponse: raw.slice(0, 4000) } : {}),
        },
        null,
        2
      )}`
    );

    // 204/304 cannot carry a response body, so don't mirror those statuses.
    const proxyStatus =
      upstream.status === 204 || upstream.status === 304 ? 502 : upstream.status;

    return Response.json(
      {
        ok: upstream.ok,
        requestId,
        mode,
        endpoint,
        upstreamStatus: upstream.status,
        durationMs: Date.now() - startedAt,
        response: parsed,
        ...(parsed === null && raw ? { rawResponse: raw } : {}),
      },
      { status: proxyStatus }
    );
  } catch (error) {
    console.error(`[fbr-test][${requestId}] FBR request failed`, error);

    return Response.json(
      {
        ok: false,
        requestId,
        mode,
        endpoint,
        upstreamStatus: null,
        durationMs: Date.now() - startedAt,
        error:
          error instanceof Error
            ? error.message
            : "Unknown error while contacting FBR.",
      },
      { status: 502 }
    );
  }
}
