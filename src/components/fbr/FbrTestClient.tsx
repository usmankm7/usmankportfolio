"use client";

import { useMemo, useState } from "react";

import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import type { FbrSeller } from "@/lib/fbr/company";
import { FBR_ENDPOINTS } from "@/lib/fbr/endpoints";
import { evaluateFbrResponse } from "@/lib/fbr/response";
import {
  createSampleInvoice,
  getServiceScenarioId,
  SAMPLE_SCENARIO_OPTIONS,
  type SampleScenarioId,
} from "@/lib/fbr/sandbox";
import type {
  FbrEnvironment,
  FbrEvaluation,
  FbrMode,
  FbrProxyResponse,
  FbrRegistrationType,
  ReferenceValidationResult,
  RegistrationLookupResponse,
} from "@/lib/fbr/types";

type LookupState = {
  loading: boolean;
  message: string | null;
  error: string | null;
};

type Verdict = {
  label: string;
  tone: "success" | "error";
  evaluation: FbrEvaluation;
};

function getProxyError(result: FbrProxyResponse): string | null {
  return "error" in result && typeof result.error === "string"
    ? result.error
    : null;
}

function getProxyErrorCode(result: FbrProxyResponse): string | null {
  return "code" in result && typeof result.code === "string"
    ? result.code
    : null;
}

function getVerdict(result: FbrProxyResponse): Verdict {
  const evaluation =
    result.evaluation ?? evaluateFbrResponse(result.response);
  const proxyError = getProxyError(result);

  if (proxyError || result.upstreamStatus === null) {
    return {
      label:
        getProxyErrorCode(result) === "RATE_LIMITED"
          ? "Rate limited"
          : "Proxy error",
      tone: "error",
      evaluation,
    };
  }

  if (evaluation.valid) {
    return { label: "Valid", tone: "success", evaluation };
  }

  if (evaluation.kind === "malformed") {
    return { label: "Non-JSON response", tone: "error", evaluation };
  }

  if (evaluation.kind === "invalid") {
    return { label: "Invalid", tone: "error", evaluation };
  }

  return { label: "Unexpected response", tone: "error", evaluation };
}

function getIssueScopeLabel(scope: string, itemSNo?: string): string {
  if (scope === "item") return `Item ${itemSNo ?? "?"}`;
  if (scope === "invoice") return "Invoice";
  return "Response";
}

function Spinner() {
  return (
    <span
      aria-hidden
      className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

function ReferenceCheckPanel({
  result,
}: {
  result: ReferenceValidationResult;
}) {
  const tone = !result.ok
    ? "border-red-500/20 bg-red-500/10"
    : result.warnings.length > 0
      ? "border-amber-500/30 bg-amber-500/10"
      : "border-emerald-500/20 bg-emerald-500/10";

  const summary = !result.ok
    ? `${result.errors.length} issue${result.errors.length === 1 ? "" : "s"}`
    : result.warnings.length > 0
      ? `passed with ${result.warnings.length} warning${
          result.warnings.length === 1 ? "" : "s"
        }`
      : "passed";

  return (
    <div className={`rounded-lg border p-3 text-xs ${tone}`}>
      <p className="font-medium text-foreground">
        Reference-data checks: {summary}
      </p>

      {result.errors.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {result.errors.map((issue, index) => (
            <li
              key={`ref-error-${issue.field}-${index}`}
              className="text-red-700 dark:text-red-300"
            >
              <span className="font-mono">{issue.field}</span>
              {issue.code ? (
                <span className="font-mono"> [{issue.code}]</span>
              ) : null}
              : {issue.message}
            </li>
          ))}
        </ul>
      )}

      {result.warnings.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {result.warnings.map((issue, index) => (
            <li
              key={`ref-warning-${issue.field}-${index}`}
              className="text-amber-700 dark:text-amber-300"
            >
              <span className="font-mono">{issue.field}</span>: {issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function FbrTestClient({
  initialInvoiceJson,
  environment,
  accessKeyRequired,
  basePath,
  variablePrefix,
  sampleSeller,
}: {
  initialInvoiceJson: string;
  environment: FbrEnvironment;
  accessKeyRequired: boolean;
  basePath: string;
  variablePrefix: string;
  /** Blank when the server fills in this company's seller details. */
  sampleSeller?: FbrSeller;
}) {
  const logTag = `[${basePath.slice(1)}]`;
  const [invoiceJson, setInvoiceJson] = useState(initialInvoiceJson);
  const [result, setResult] = useState<FbrProxyResponse | null>(null);
  const [runningMode, setRunningMode] = useState<FbrMode | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [accessKey, setAccessKey] = useState("");
  const [lookupState, setLookupState] = useState<LookupState>({
    loading: false,
    message: null,
    error: null,
  });

  const isSandbox = environment === "sandbox";
  const endpoints = FBR_ENDPOINTS[environment];

  const parsed = useMemo(() => {
    try {
      return {
        value: JSON.parse(invoiceJson) as unknown,
        error: null as string | null,
      };
    } catch (error) {
      return {
        value: null,
        error:
          error instanceof Error
            ? error.message
            : "The payload is not valid JSON.",
      };
    }
  }, [invoiceJson]);

  const itemCount = useMemo(() => {
    if (!parsed.value || typeof parsed.value !== "object") {
      return null;
    }

    const items = (parsed.value as { items?: unknown }).items;
    return Array.isArray(items) ? items.length : null;
  }, [parsed.value]);

  const isRunning = runningMode !== null;

  function getAccessKeyHeader(): Record<string, string> {
    const key = accessKey.trim();
    return key ? { "x-fbr-test-key": key } : {};
  }

  function requireAccessKey(): boolean {
    if (accessKeyRequired && !accessKey.trim()) {
      setClientError(
        "Enter the access key for this deployment before sending a request."
      );
      return false;
    }
    return true;
  }

  async function run(mode: FbrMode) {
    setClientError(null);

    if (parsed.error) {
      setClientError(`Fix the JSON before sending: ${parsed.error}`);
      return;
    }

    if (!requireAccessKey()) {
      return;
    }

    setRunningMode(mode);
    setResult(null);
    setCopied(false);

    const endpoint = `${basePath}/api?mode=${mode}`;
    console.log(`${logTag} POST ${endpoint}`, parsed.value);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...getAccessKeyHeader(),
        },
        body: JSON.stringify(parsed.value),
      });

      const text = await response.text();
      let body: FbrProxyResponse | null = null;

      try {
        body = JSON.parse(text) as FbrProxyResponse;
      } catch {
        console.error(
          `${logTag} Proxy returned a non-JSON response`,
          text.slice(0, 500)
        );
        setClientError(
          `The proxy returned HTTP ${response.status} with a non-JSON body.`
        );
        return;
      }

      console.log(
        `${logTag} Proxy response (HTTP ${response.status})`,
        body
      );
      setResult(body);
    } catch (error) {
      console.error(`${logTag} Request failed`, error);
      setClientError(
        error instanceof Error
          ? error.message
          : "Could not reach the FBR test proxy."
      );
    } finally {
      setRunningMode(null);
    }
  }

  async function autoSelectScenario() {
    setLookupState({ loading: true, message: null, error: null });

    if (parsed.error) {
      setLookupState({
        loading: false,
        message: null,
        error: "Fix the JSON before selecting a scenario.",
      });
      return;
    }

    if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
      setLookupState({
        loading: false,
        message: null,
        error: "The payload must be an invoice JSON object.",
      });
      return;
    }

    if (!requireAccessKey()) {
      setLookupState({
        loading: false,
        message: null,
        error: "Enter the access key for this deployment before looking up the buyer.",
      });
      return;
    }

    const invoiceRecord = parsed.value as Record<string, unknown>;
    const buyerNtn =
      typeof invoiceRecord.buyerNTNCNIC === "string"
        ? invoiceRecord.buyerNTNCNIC.trim()
        : "";

    if (!buyerNtn) {
      setLookupState({
        loading: false,
        message: null,
        error: "Add buyerNTNCNIC before selecting a scenario.",
      });
      return;
    }

    const lookupEndpoint = `${basePath}/api?action=registration-type&ntn=${encodeURIComponent(
      buyerNtn
    )}`;

    try {
      const response = await fetch(lookupEndpoint, {
        headers: {
          Accept: "application/json",
          ...getAccessKeyHeader(),
        },
      });
      const body = (await response.json()) as RegistrationLookupResponse;
      console.log(
        `${logTag} Buyer registration lookup (HTTP ${response.status})`,
        body
      );

      if (
        !response.ok ||
        !body.ok ||
        !body.registrationType ||
        body.registrationType === "Unknown"
      ) {
        setLookupState({
          loading: false,
          message: null,
          error:
            body.error ?? `Buyer lookup failed with HTTP ${response.status}.`,
        });
        return;
      }

      const registrationType: FbrRegistrationType = body.registrationType;
      const scenarioId =
        getServiceScenarioId(invoiceRecord.items) ??
        (registrationType === "Registered" ? "SN001" : "SN002");
      const updated: Record<string, unknown> = {
        ...invoiceRecord,
        buyerRegistrationType: registrationType,
        scenarioId,
      };

      setInvoiceJson(JSON.stringify(updated, null, 2));
      setResult(null);
      setClientError(null);
      setLookupState({
        loading: false,
        message: `Buyer ${
          body.registrationNo ?? buyerNtn
        } is ${registrationType}. Set scenarioId to ${scenarioId}.`,
        error: null,
      });
    } catch (error) {
      console.error(`${logTag} Buyer lookup failed`, error);
      setLookupState({
        loading: false,
        message: null,
        error:
          error instanceof Error
            ? error.message
            : "Could not look up buyer registration type.",
      });
    }
  }

  function formatInvoice() {
    if (parsed.error) return;
    setInvoiceJson(JSON.stringify(parsed.value, null, 2));
  }

  function replaceInvoice(json: string) {
    setInvoiceJson(json);
    setLookupState({ loading: false, message: null, error: null });
    setClientError(null);
    setResult(null);
  }

  function loadSample(scenarioId: SampleScenarioId) {
    replaceInvoice(
      JSON.stringify(createSampleInvoice({ environment, scenarioId, seller: sampleSeller }),
        null,
        2
      )
    );
  }

  async function copyResponse() {
    if (!result) return;

    const text =
      result.rawResponse ??
      (result.response === null || result.response === undefined
        ? getProxyError(result) ?? "null"
        : JSON.stringify(result.response, null, 2));

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setClientError("The browser blocked clipboard access.");
    }
  }

  const verdict = result ? getVerdict(result) : null;
  const hasRawContent = result
    ? Boolean(result.rawResponse) || result.response !== null
    : false;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Invoice payload
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              JSON posted to the selected FBR {environment} endpoint.
              {sampleSeller
                ? " Leave the seller fields blank: the server fills them in."
                : ""}
              {isSandbox
                ? ""
                : " scenarioId is removed before production submission."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isSandbox && (
              <Button
                variant="secondary"
                size="sm"
                onClick={autoSelectScenario}
                disabled={
                  isRunning || lookupState.loading || Boolean(parsed.error)
                }
              >
                {lookupState.loading ? "Looking up..." : "Pick scenario"}
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={formatInvoice}
              disabled={Boolean(parsed.error)}
            >
              Format
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => replaceInvoice(initialInvoiceJson)}
            >
              Reset
            </Button>
          </div>
        </div>

        {isSandbox && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Load sample:</span>
            {SAMPLE_SCENARIO_OPTIONS.map(({ id, label }) => (
              <Button
                key={id}
                variant="secondary"
                size="sm"
                onClick={() => loadSample(id)}
                disabled={isRunning}
              >
                {id} · {label}
              </Button>
            ))}
          </div>
        )}

        <div className="mt-4 space-y-2">
          <textarea
            value={invoiceJson}
            onChange={(event) => setInvoiceJson(event.target.value)}
            spellCheck={false}
            aria-invalid={Boolean(parsed.error)}
            aria-label="FBR invoice JSON payload"
            className={`min-h-[520px] w-full resize-y rounded-lg border bg-surface p-4 font-mono text-xs leading-relaxed text-foreground transition-colors duration-200 outline-none placeholder:text-muted-foreground/50 focus:ring-2 focus:ring-accent/30 ${
              parsed.error
                ? "border-red-500 focus:border-red-500 dark:border-red-400"
                : "border-border hover:border-border/80 focus:border-accent"
            }`}
          />
          {parsed.error ? (
            <p className="text-xs text-red-600 dark:text-red-400">
              Invalid JSON: {parsed.error}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Valid JSON
              {itemCount === null
                ? ""
                : ` · ${itemCount} item${itemCount === 1 ? "" : "s"}`}
            </p>
          )}
          {lookupState.error && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {lookupState.error}
            </p>
          )}
          {lookupState.message && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              {lookupState.message}
            </p>
          )}
        </div>

        {clientError && (
          <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">
            {clientError}
          </div>
        )}

        {accessKeyRequired && (
          <div className="mt-4">
            <label
              htmlFor="fbr-test-access-key"
              className="text-xs font-medium text-foreground"
            >
              Access key
            </label>
            <input
              id="fbr-test-access-key"
              type="password"
              value={accessKey}
              onChange={(event) => setAccessKey(event.target.value)}
              autoComplete="off"
              placeholder="Required by this deployment"
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none transition-colors focus:border-accent focus:ring-2 focus:ring-accent/30"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Sent as the{" "}
              <code className="font-mono">x-fbr-test-key</code> header on
              requests to this route. Kept in memory for this page only.
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            className="sm:flex-1"
            onClick={() => run("submit")}
            disabled={isRunning || Boolean(parsed.error)}
          >
            {runningMode === "submit" && <Spinner />}
            <span className={runningMode === "submit" ? "ml-2" : ""}>
              Submit invoice
            </span>
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="sm:flex-1"
            onClick={() => run("validate")}
            disabled={isRunning || Boolean(parsed.error)}
          >
            {runningMode === "validate" && <Spinner />}
            <span className={runningMode === "validate" ? "ml-2" : ""}>
              Validate only
            </span>
          </Button>
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          Submit calls{" "}
          <code className="font-mono">
            {isSandbox ? "postinvoicedata_sb" : "postinvoicedata"}
          </code>
          . Validate calls{" "}
          <code className="font-mono">
            {isSandbox ? "validateinvoicedata_sb" : "validateinvoicedata"}
          </code>
          . Both use the server-side bearer token for the{" "}
          {environment} environment.
        </p>
      </Card>

      <div className="space-y-6">
        <Card>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                FBR response
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Raw response returned by {environment}.
              </p>
            </div>
            {result && hasRawContent && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={copyResponse}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            )}
          </div>

          <div className="mt-4">
            {runningMode ? (
              <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
                <Spinner />
                Sending to FBR...
              </div>
            ) : result && verdict ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      verdict.tone === "success"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-red-500/10 text-red-600 dark:text-red-400"
                    }`}
                  >
                    {verdict.label}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    HTTP {result.upstreamStatus ?? "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {result.durationMs} ms
                  </span>
                  {result.requestId && (
                    <span
                      className="font-mono text-xs text-muted-foreground"
                      title={result.requestId}
                    >
                      ID {result.requestId.slice(0, 8)}
                    </span>
                  )}
                </div>

                {result.mode && result.endpoint && (
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {result.mode}
                    </span>
                    {result.environment ? ` · ${result.environment}` : ""}
                    {" · "}
                    <span className="break-all font-mono">
                      {result.endpoint}
                    </span>
                  </div>
                )}

                {getProxyError(result) && (
                  <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">
                    {getProxyError(result)}
                  </div>
                )}

                {result.upstreamStatus !== null && verdict.evaluation.valid && (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                    {verdict.evaluation.invoiceNumber
                      ? `FBR accepted the invoice. Invoice number: ${verdict.evaluation.invoiceNumber}`
                      : "FBR marked the invoice as Valid."}
                  </div>
                )}

                {result.upstreamStatus !== null &&
                  verdict.evaluation.issues.length > 0 && (
                    <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3">
                      <p className="text-xs font-semibold tracking-wide text-red-600 uppercase dark:text-red-400">
                        FBR validation errors
                      </p>
                      <ul className="mt-2 space-y-2">
                        {verdict.evaluation.issues.map((issue, index) => (
                          <li
                            key={`fbr-issue-${issue.scope}-${
                              issue.itemSNo ?? "x"
                            }-${issue.code ?? "none"}-${index}`}
                            className="text-sm text-red-700 dark:text-red-300"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                              <span className="rounded bg-red-500/10 px-1.5 py-0.5">
                                {getIssueScopeLabel(
                                  issue.scope,
                                  issue.itemSNo
                                )}
                              </span>
                              {issue.code && (
                                <span className="font-mono">
                                  [{issue.code}]
                                </span>
                              )}
                            </div>
                            <p className="mt-1">
                              {issue.friendly ?? issue.message}
                            </p>
                            {issue.friendly && issue.message && (
                              <p className="mt-0.5 text-xs opacity-80">
                                {issue.message}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                {result.notes && result.notes.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-border bg-surface-elevated p-3 text-xs text-muted-foreground">
                    {result.notes.map((note, index) => (
                      <li key={`note-${index}`}>{note}</li>
                    ))}
                  </ul>
                )}

                {result.referenceValidation && (
                  <ReferenceCheckPanel result={result.referenceValidation} />
                )}

                {hasRawContent && (
                  <pre className="max-h-[480px] overflow-auto rounded-lg border border-border bg-surface-elevated p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">
                    {result.rawResponse ??
                      JSON.stringify(result.response, null, 2)}
                  </pre>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <span className="font-mono text-2xl text-muted-foreground">
                  {"{ }"}
                </span>
                <p className="text-sm font-medium text-foreground">
                  No request sent yet
                </p>
                <p className="text-xs text-muted-foreground">
                  Send the invoice to see the raw FBR response here.
                </p>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-foreground">
            What FBR expects
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A quick checklist for a valid {environment} submission.
          </p>

          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              <span className="text-foreground">Seller NTN/CNIC</span> must be 7
              digits (NTN) or 13 digits (CNIC) and authorized for the token. A
              seller mismatch returns error{" "}
              <code className="font-mono text-xs">0401</code>; a buyer
              authorization mismatch returns{" "}
              <code className="font-mono text-xs">0402</code>.
            </li>
            <li>
              <span className="text-foreground">Buyer details</span> must match
              the registration type (registered or unregistered). FBR&apos;s{" "}
              <code className="font-mono text-xs">Get_Reg_Type</code> lookup is
              used to check this.
            </li>
            <li>
              <span className="text-foreground">Scenario ID</span>{" "}
              {isSandbox ? (
                <>
                  selects the sandbox scenario and must be one listed as
                  eligible in IRIS; other scenarios can validate without
                  counting towards approval. If it is missing, the proxy picks
                  SN018/SN019 from a services sale type, or SN001/SN002 from
                  the buyer NTN for standard-rate goods.
                </>
              ) : (
                <>
                  is sandbox-only and is removed from production payloads before
                  sending.
                </>
              )}
            </li>
            <li>
              <span className="text-foreground">Sale type</span> must match the
              scenario exactly. For SN001/SN002 use{" "}
              <code className="font-mono text-xs">
                Goods at standard rate (default)
              </code>
              , for SN018{" "}
              <code className="font-mono text-xs">
                Services (FED in ST Mode)
              </code>{" "}
              and for SN019{" "}
              <code className="font-mono text-xs">Services</code>.
            </li>
            <li>
              <span className="text-foreground">Items</span> need a valid HS
              code, UoM, rate as a string (for example{" "}
              <code className="font-mono text-xs">18%</code>), and numeric
              values. Services use HS codes starting with{" "}
              <code className="font-mono text-xs">98</code>. Province,
              HS/UoM, rate, sale type, SRO and buyer registration references
              are checked against FBR reference APIs.
            </li>
          </ul>

          {isSandbox ? (
            <div className="mt-4 rounded-lg border border-border bg-surface-elevated p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">Sandbox note</p>
              The validate endpoint can intermittently return a WSO2
              &quot;endpoint suspended&quot; fault. If that happens, retry or
              use Submit.
            </div>
          ) : (
            <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">
                Production note
              </p>
              Production requests use a separate{" "}
              <code className="font-mono">
                {variablePrefix}_PRODUCTION_TOKEN
              </code> and
              require <code className="font-mono">
                {variablePrefix}_PRODUCTION_ENABLED=true
              </code>.
              Invoices submitted here are real production submissions.
            </div>
          )}

          <div className="mt-4 space-y-1 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Endpoints</p>
            <code className="block break-all">{endpoints.submit}</code>
            <code className="block break-all">{endpoints.validate}</code>
          </div>

          <div className="mt-4 rounded-lg border border-border bg-surface-elevated p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Debugging</p>
            Browser logs are prefixed with{" "}
            <code className="font-mono">{logTag}</code>. The same request ID
            appears in the Vercel function logs, so you can match the browser
            request to the server-side FBR response.
          </div>
        </Card>
      </div>
    </div>
  );
}
