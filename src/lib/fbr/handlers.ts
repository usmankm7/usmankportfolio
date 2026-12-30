import type { NextRequest } from "next/server";

import {
  applySeller,
  BLANK_SELLER,
  getCompanyEnv,
  type FbrCompany,
  type FbrSeller,
} from "@/lib/fbr/company";
import {
  getCompanyTokenSource,
  getPublicCompanyConfig,
  resolveCompanyConfig,
  type ResolvedFbrConfig,
} from "@/lib/fbr/config";
import { isFbrTestEnabled } from "@/lib/fbr/enabled";
import {
  getProvinces,
  getSaleTypeRates,
  getSroItems,
  getSroSchedules,
  getTransactionTypes,
  getUoms,
  lookupRegistrationType,
  validateInvoiceReferences,
} from "@/lib/fbr/reference";
import { evaluateFbrResponse } from "@/lib/fbr/response";
import {
  checkAccessKey,
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
} from "@/lib/fbr/security";
import {
  createSampleInvoice,
  formatKarachiDate,
  getServiceScenarioId,
  isServiceSaleType,
} from "@/lib/fbr/sandbox";
import { FbrRelayError, fbrFetch } from "@/lib/fbr/transport";
import type {
  FbrEnvironment,
  FbrEvaluation,
  FbrMode,
  FbrProxyResponse,
  FbrProxySuccess,
  InvoiceOptions,
  InvoiceSchedule,
  ReferenceValidationResult,
  RegistrationLookupResponse,
} from "@/lib/fbr/types";

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_BODY_BYTES = 200_000;
const REGISTRATION_NUMBER_PATTERN = /^(?:\d{7}|\d{9}|\d{13})$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "no-store");
  return Response.json(body, { ...init, headers });
}

function disabledResponse() {
  return jsonResponse(
    {
      ok: false,
      error:
        "The FBR test route is disabled. Set FBR_TEST_ROUTE_ENABLED=true to enable it.",
    },
    { status: 404 }
  );
}

function proxyError(params: {
  status: number;
  requestId: string;
  error: string;
  code?: string;
  mode?: FbrMode;
  environment?: FbrEnvironment;
  endpoint?: string;
  durationMs?: number;
  headers?: HeadersInit;
}): Response {
  const body: FbrProxyResponse = {
    ok: false,
    requestId: params.requestId,
    ...(params.mode ? { mode: params.mode } : {}),
    ...(params.environment ? { environment: params.environment } : {}),
    ...(params.endpoint ? { endpoint: params.endpoint } : {}),
    upstreamStatus: null,
    durationMs: params.durationMs ?? 0,
    response: null,
    error: params.error,
    ...(params.code ? { code: params.code } : {}),
  };

  return jsonResponse(body, {
    status: params.status,
    headers: params.headers,
  });
}

function getMode(request: NextRequest, body: unknown): FbrMode {
  const queryMode = request.nextUrl.searchParams.get("mode");
  if (queryMode === "validate" || queryMode === "submit") {
    return queryMode;
  }

  if (isRecord(body)) {
    const bodyMode = body.mode;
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
  if (isRecord(body) && isRecord(body.invoice)) {
    return body.invoice;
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function normalizeText(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().toLowerCase()
    : "";
}

/**
 * Runs origin, rate-limit and optional access-key checks. Returns a response
 * when the request should be rejected, otherwise null.
 */
function guardRequest(
  request: NextRequest,
  requestId: string,
  company: FbrCompany
): Response | null {
  const logTag = company.basePath.slice(1);
  const ip = getClientIp(request);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    console.warn(
      `[${logTag}][${requestId}] Rate limit exceeded for ${ip}. Retry after ${rate.retryAfterSeconds}s.`
    );
    return proxyError({
      status: 429,
      requestId,
      error: `Too many requests. Try again in ${rate.retryAfterSeconds} seconds.`,
      code: "RATE_LIMITED",
      headers: { "Retry-After": String(rate.retryAfterSeconds) },
    });
  }

  if (!isAllowedOrigin(request)) {
    console.warn(
      `[${logTag}][${requestId}] Rejected request from disallowed origin.`
    );
    return proxyError({
      status: 403,
      requestId,
      error: "Cross-origin requests to this route are not allowed.",
      code: "ORIGIN_NOT_ALLOWED",
    });
  }

  const accessKeyCheck = checkAccessKey(request, getCompanyEnv(company));
  if (!accessKeyCheck.ok) {
    console.warn(`[${logTag}][${requestId}] Missing or invalid access key.`);
    return proxyError({
      status: 401,
      requestId,
      error: accessKeyCheck.error,
      code: "ACCESS_KEY_REQUIRED",
    });
  }

  return null;
}

type UpstreamResult =
  | {
      transportOk: true;
      status: number;
      parsed: unknown;
      raw: string;
      contentType: string | null;
      durationMs: number;
    }
  | {
      transportOk: false;
      status: null;
      parsed: null;
      raw: "";
      contentType: null;
      error: string;
      code: "FBR_TIMEOUT" | "FBR_RELAY_ERROR" | "FBR_NETWORK_ERROR";
      possiblySent: boolean;
      durationMs: number;
    };

async function callFbr(
  endpoint: string,
  token: string,
  invoice: Record<string, unknown>
): Promise<UpstreamResult> {
  const startedAt = Date.now();

  try {
    const upstream = await fbrFetch(endpoint, {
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
    const parsed = parseFbrJson(raw);

    return {
      transportOk: true,
      status: upstream.status,
      parsed,
      raw,
      contentType: upstream.headers.get("content-type"),
      durationMs: Date.now() - startedAt,
    };
  } catch (error) {
    const relayError = error instanceof FbrRelayError ? error : null;
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");

    return {
      transportOk: false,
      status: null,
      parsed: null,
      raw: "",
      contentType: null,
      error: errorMessage(error),
      code: isTimeout
        ? "FBR_TIMEOUT"
        : relayError
          ? "FBR_RELAY_ERROR"
          : "FBR_NETWORK_ERROR",
      possiblySent: relayError ? relayError.possiblySent : true,
      durationMs: Date.now() - startedAt,
    };
  }
}

/**
 * Prepare the outgoing payload:
 * - production: remove scenarioId (sandbox only);
 * - sandbox: when scenarioId is missing for a services invoice, select SN018
 *   or SN019 from the sale type;
 * - sandbox: when scenarioId is missing for a standard-rate invoice, look up
 *   the buyer via Get_Reg_Type and select SN001 or SN002 automatically.
 */
async function prepareInvoice(
  invoice: Record<string, unknown>,
  config: ResolvedFbrConfig
): Promise<{ invoice: Record<string, unknown>; notes: string[] }> {
  const outgoing: Record<string, unknown> = { ...invoice };
  const notes: string[] = [];

  if (config.environment === "production") {
    if ("scenarioId" in outgoing) {
      delete outgoing.scenarioId;
      notes.push(
        "Removed scenarioId because it is only used for sandbox submissions."
      );
    }
    return { invoice: outgoing, notes };
  }

  const scenarioId =
    typeof outgoing.scenarioId === "string"
      ? outgoing.scenarioId.trim()
      : "";

  if (scenarioId) {
    return { invoice: outgoing, notes };
  }

  const serviceScenarioId = getServiceScenarioId(outgoing.items);
  if (serviceScenarioId) {
    outgoing.scenarioId = serviceScenarioId;
    notes.push(
      `Auto-selected scenarioId ${serviceScenarioId} from the item sale type.`
    );
    return { invoice: outgoing, notes };
  }

  const items = Array.isArray(outgoing.items) ? outgoing.items : [];
  const allStandardRate =
    items.length > 0 &&
    items.every(
      (item) =>
        isRecord(item) &&
        normalizeText(item.saleType) === "goods at standard rate (default)"
    );
  const buyerNtn =
    typeof outgoing.buyerNTNCNIC === "string"
      ? outgoing.buyerNTNCNIC.trim()
      : "";

  if (allStandardRate && REGISTRATION_NUMBER_PATTERN.test(buyerNtn)) {
    try {
      const lookup = await lookupRegistrationType(buyerNtn, config.token);
      if (
        lookup.registrationType === "Registered" ||
        lookup.registrationType === "Unregistered"
      ) {
        outgoing.buyerRegistrationType = lookup.registrationType;
        outgoing.scenarioId =
          lookup.registrationType === "Registered" ? "SN001" : "SN002";
        notes.push(
          `Auto-selected scenarioId ${outgoing.scenarioId} and buyerRegistrationType ${lookup.registrationType} from Get_Reg_Type for buyer ${buyerNtn}.`
        );
      }
    } catch (error) {
      notes.push(
        `Could not auto-select scenarioId via Get_Reg_Type: ${errorMessage(
          error
        )}`
      );
    }
  }

  return { invoice: outgoing, notes };
}

const LOOKUP_ACTIONS = new Set([
  "registration-type",
  "invoice-options",
  "schedules",
]);

type LookupContext = {
  request: NextRequest;
  requestId: string;
  logTag: string;
  config: ResolvedFbrConfig;
};

async function registrationTypeResponse({
  request,
  requestId,
  logTag,
  config,
}: LookupContext): Promise<Response> {
  const ntn = request.nextUrl.searchParams.get("ntn")?.trim() ?? "";
  if (!REGISTRATION_NUMBER_PATTERN.test(ntn)) {
    const body: RegistrationLookupResponse = {
      ok: false,
      requestId,
      error: "Provide a valid 7/9-digit NTN or 13-digit CNIC.",
    };
    return jsonResponse(body, { status: 400 });
  }

  try {
    const lookup = await lookupRegistrationType(ntn, config.token);
    console.log(
      `[${logTag}][${requestId}] Get_Reg_Type lookup\n${JSON.stringify({ ntn, ...lookup }, null, 2)}`
    );

    const body: RegistrationLookupResponse = {
      ok: true,
      requestId,
      registrationNo: lookup.registrationNo,
      registrationType: lookup.registrationType,
      rawType: lookup.rawType,
    };
    return jsonResponse(body);
  } catch (error) {
    console.error(
      `[${logTag}][${requestId}] Get_Reg_Type lookup failed`,
      error
    );
    const body: RegistrationLookupResponse = {
      ok: false,
      requestId,
      error: errorMessage(error),
    };
    return jsonResponse(body, { status: 502 });
  }
}

function getLookupDate(request: NextRequest): string | null {
  const date = request.nextUrl.searchParams.get("date")?.trim();
  if (!date) return formatKarachiDate();
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))
    ? date
    : null;
}

function badLookup(requestId: string, error: string): Response {
  return proxyError({ status: 400, requestId, error, code: "BAD_REQUEST" });
}

function failedLookup(
  { requestId, logTag }: LookupContext,
  error: unknown
): Response {
  console.error(`[${logTag}][${requestId}] FBR list lookup failed`, error);
  return proxyError({
    status: 502,
    requestId,
    error: `FBR's lists could not be loaded: ${errorMessage(error)}`,
    code: "FBR_LISTS_UNAVAILABLE",
  });
}

/** Seller details plus the values FBR accepts for a services invoice. */
async function invoiceOptionsResponse(
  context: LookupContext & { seller: FbrSeller | null }
): Promise<Response> {
  const { config, requestId, seller } = context;
  const date = getLookupDate(context.request);
  if (!date) return badLookup(requestId, "date must be YYYY-MM-DD.");

  try {
    const [provinces, units, transactionTypes] = await Promise.all([
      getProvinces(config.token),
      getUoms(config.token),
      getTransactionTypes(config.token),
    ]);
    const saleTypes = await Promise.all(
      transactionTypes
        .filter((type) => isServiceSaleType(type.description))
        // The plain "Services" type is the usual choice, so it comes first.
        .sort((x, y) => x.description.length - y.description.length)
        .map(async (type) => ({
          ...type,
          rates: await getSaleTypeRates(date, type.id, config.token),
        }))
    );

    const body: InvoiceOptions = {
      environment: config.environment,
      seller,
      provinces: provinces.map((province) => province.description).sort(),
      units: Array.from(new Set(units.map((unit) => unit.description))).sort(),
      saleTypes,
    };
    return jsonResponse(body);
  } catch (error) {
    return failedLookup(context, error);
  }
}

/** SRO schedules, with their entries, that FBR accepts for one rate. */
async function schedulesResponse(context: LookupContext): Promise<Response> {
  const { config, request, requestId } = context;
  const rateId = Number(request.nextUrl.searchParams.get("rateId"));
  if (!Number.isInteger(rateId) || rateId <= 0) {
    return badLookup(requestId, "rateId must be a positive whole number.");
  }
  const date = getLookupDate(request);
  if (!date) return badLookup(requestId, "date must be YYYY-MM-DD.");

  try {
    const schedules = await getSroSchedules(rateId, date, config.token);
    const body: { schedules: InvoiceSchedule[] } = {
      schedules: await Promise.all(
        schedules.map(async (schedule) => ({
          ...schedule,
          entries: (await getSroItems(date, schedule.sroId, config.token)).map(
            (entry) => entry.description
          ),
        }))
      ),
    };
    return jsonResponse(body);
  } catch (error) {
    return failedLookup(context, error);
  }
}

async function handleGet(request: NextRequest, company: FbrCompany) {
  const logTag = company.basePath.slice(1);
  if (!isFbrTestEnabled()) {
    return disabledResponse();
  }

  const action = request.nextUrl.searchParams.get("action");

  if (action !== null && LOOKUP_ACTIONS.has(action)) {
    const requestId = crypto.randomUUID();
    const guardResponse = guardRequest(request, requestId, company);
    if (guardResponse) {
      return guardResponse;
    }

    const configResult = resolveCompanyConfig(company);
    if (!configResult.ok) {
      console.error(
        `[${logTag}][${requestId}] FBR configuration error: ${configResult.error}`
      );
      return proxyError({
        status: 503,
        requestId,
        environment: getPublicCompanyConfig(company).environment,
        error: configResult.error,
        code: configResult.code,
      });
    }

    const { config, seller } = configResult;
    if (action === "invoice-options") {
      return invoiceOptionsResponse({ request, requestId, logTag, config, seller });
    }
    if (action === "schedules") {
      return schedulesResponse({ request, requestId, logTag, config });
    }
    return registrationTypeResponse({ request, requestId, logTag, config });
  }

  const publicConfig = getPublicCompanyConfig(company);

  return jsonResponse({
    name: "FBR DI test proxy",
    environment: publicConfig.environment,
    endpoints: publicConfig.endpoints,
    connection: publicConfig.connection,
    token: {
      configured: publicConfig.tokenConfigured,
      source:
        publicConfig.tokenSource &&
        getCompanyTokenSource(company, publicConfig.tokenSource),
    },
    production: {
      configured:
        publicConfig.environment === "production" &&
        publicConfig.configurationError === null,
      configurationError: publicConfig.configurationError,
    },
    accessKeyRequired: publicConfig.accessKeyRequired,
    usage: {
      submit: `POST ${company.basePath}/api?mode=submit with the invoice JSON body`,
      validate: `POST ${company.basePath}/api?mode=validate with the invoice JSON body`,
    },
    sampleInvoice: createSampleInvoice({
      environment: publicConfig.environment,
      ...(company.sellerFromSettings
        ? { scenarioId: "SN018", seller: BLANK_SELLER }
        : {}),
    }),
  });
}

async function handlePost(request: NextRequest, company: FbrCompany) {
  const logTag = company.basePath.slice(1);
  const requestId = crypto.randomUUID();

  if (!isFbrTestEnabled()) {
    console.warn(`[${logTag}][${requestId}] Route is disabled.`);
    return disabledResponse();
  }

  const guardResponse = guardRequest(request, requestId, company);
  if (guardResponse) {
    return guardResponse;
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return proxyError({
        status: 413,
        requestId,
        error: `Request body must be at most ${MAX_BODY_BYTES} bytes.`,
        code: "BODY_TOO_LARGE",
      });
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return proxyError({
      status: 400,
      requestId,
      error: "Request body could not be read.",
    });
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return proxyError({
      status: 413,
      requestId,
      error: `Request body must be at most ${MAX_BODY_BYTES} bytes.`,
      code: "BODY_TOO_LARGE",
    });
  }

  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    console.warn(`[${logTag}][${requestId}] Request body was not valid JSON.`);
    return proxyError({
      status: 400,
      requestId,
      error: "Request body must be valid JSON.",
    });
  }

  const mode = getMode(request, body);
  const invoice = unwrapInvoice(body);

  if (!isRecord(invoice)) {
    console.warn(
      `[${logTag}][${requestId}] Request body was not an invoice object.`
    );
    return proxyError({
      status: 400,
      requestId,
      mode,
      error: "Request body must be an invoice JSON object.",
    });
  }

  const configResult = resolveCompanyConfig(company);
  const publicConfig = getPublicCompanyConfig(company);

  if (!configResult.ok) {
    console.error(
      `[${logTag}][${requestId}] FBR configuration error: ${configResult.error}`
    );
    return proxyError({
      status: 503,
      requestId,
      mode,
      environment: publicConfig.environment,
      error: configResult.error,
      code: configResult.code,
    });
  }

  const config = configResult.config;
  const endpoint = config.endpoints[mode];

  let sourceInvoice = invoice;
  const notes: string[] = [];
  if (configResult.seller) {
    const applied = applySeller(invoice, configResult.seller);
    if (!applied.ok) {
      return proxyError({
        status: 400,
        requestId,
        mode,
        environment: config.environment,
        error: applied.error,
        code: "SELLER_MISMATCH",
      });
    }
    sourceInvoice = applied.invoice;
    if (applied.filled) {
      notes.push("Filled the blank seller details from server settings.");
    }
  }

  const prepared = await prepareInvoice(sourceInvoice, config);
  const outgoingInvoice = prepared.invoice;
  notes.push(...prepared.notes);

  console.log(
    `[${logTag}][${requestId}] Sending invoice to FBR\n${JSON.stringify(
      {
        mode,
        environment: config.environment,
        endpoint,
        connection: config.connection,
        tokenSource: getCompanyTokenSource(company, config.tokenSource),
        notes,
        invoice: outgoingInvoice,
      },
      null,
      2
    )}`
  );

  const referencePromise: Promise<ReferenceValidationResult> =
    validateInvoiceReferences(outgoingInvoice, {
      token: config.token,
    }).catch((error: unknown) => ({
      ok: false,
      errors: [
        {
          field: "referenceValidation",
          message: `Reference validation could not run: ${errorMessage(
            error
          )}`,
        },
      ],
      warnings: [],
      checked: [],
      suggestions: {},
    }));

  const [upstreamResult, referenceValidation] = await Promise.all([
    callFbr(endpoint, config.token, outgoingInvoice),
    referencePromise,
  ]);

  if (!upstreamResult.transportOk) {
    console.error(
      `[${logTag}][${requestId}] FBR request failed: ${upstreamResult.error}`
    );

    const reason =
      upstreamResult.code === "FBR_TIMEOUT"
        ? `FBR did not respond within ${REQUEST_TIMEOUT_MS / 1000} seconds.`
        : `Could not reach FBR: ${upstreamResult.error || "unknown error"}`;
    // FBR may have recorded the invoice even though its answer never arrived.
    const error =
      upstreamResult.possiblySent && mode === "submit"
        ? `${reason} The invoice may still have been recorded, so check IRIS before sending it again.`
        : reason;

    return jsonResponse(
      {
        ok: false,
        requestId,
        mode,
        environment: config.environment,
        endpoint,
        upstreamStatus: null,
        durationMs: upstreamResult.durationMs,
        response: null,
        error,
        code: upstreamResult.code,
        possiblySent: upstreamResult.possiblySent,
        referenceValidation,
        notes,
      } satisfies FbrProxyResponse,
      { status: 502 }
    );
  }

  const evaluation: FbrEvaluation = evaluateFbrResponse(
    upstreamResult.parsed
  );
  const upstreamOk =
    upstreamResult.status >= 200 && upstreamResult.status < 300;

  console.log(
    `[${logTag}][${requestId}] FBR responded\n${JSON.stringify(
      {
        upstreamStatus: upstreamResult.status,
        upstreamOk,
        durationMs: upstreamResult.durationMs,
        contentType: upstreamResult.contentType,
        evaluation: {
          valid: evaluation.valid,
          kind: evaluation.kind,
          summary: evaluation.summary,
          statusCode: evaluation.statusCode,
          status: evaluation.status,
          issues: evaluation.issues,
        },
        referenceValidation: {
          ok: referenceValidation.ok,
          errors: referenceValidation.errors.length,
          warnings: referenceValidation.warnings.length,
        },
        notes,
        response: upstreamResult.parsed,
        ...(upstreamResult.parsed === null
          ? { rawResponse: upstreamResult.raw.slice(0, 4000) }
          : {}),
      },
      null,
      2
    )}`
  );

  // 204/304 cannot carry a response body, so don't mirror those statuses.
  const proxyStatus =
    upstreamResult.status === 204 || upstreamResult.status === 304
      ? 502
      : upstreamResult.status;

  return jsonResponse(
    {
      ok: upstreamOk && evaluation.valid,
      requestId,
      mode,
      environment: config.environment,
      endpoint,
      upstreamStatus: upstreamResult.status,
      durationMs: upstreamResult.durationMs,
      response: upstreamResult.parsed,
      ...(upstreamResult.parsed === null && upstreamResult.raw
        ? { rawResponse: upstreamResult.raw.slice(0, 20_000) }
        : {}),
      evaluation,
      referenceValidation,
      notes,
    } satisfies FbrProxySuccess,
    { status: proxyStatus }
  );
}

export function createFbrHandlers(company: FbrCompany) {
  return {
    GET: (request: NextRequest) => handleGet(request, company),
    POST: (request: NextRequest) => handlePost(request, company),
  };
}
