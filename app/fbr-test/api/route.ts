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
  if (!isFbrTestEnabled()) {
    return disabledResponse();
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return Response.json(
      { ok: false, error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  const mode = getMode(request, body);
  const invoice = unwrapInvoice(body);

  if (!invoice || typeof invoice !== "object" || Array.isArray(invoice)) {
    return Response.json(
      { ok: false, error: "Request body must be an invoice JSON object." },
      { status: 400 }
    );
  }

  const token =
    process.env.FBR_SANDBOX_TOKEN?.trim() || FALLBACK_SANDBOX_TOKEN;
  const endpoint = FBR_SANDBOX_ENDPOINTS[mode];
  const startedAt = Date.now();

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
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      // FBR sometimes returns XML/HTML (for example WSO2 endpoint faults).
    }

    // 204/304 cannot carry a response body, so don't mirror those statuses.
    const proxyStatus =
      upstream.status === 204 || upstream.status === 304 ? 502 : upstream.status;

    return Response.json(
      {
        ok: upstream.ok,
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
    return Response.json(
      {
        ok: false,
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
