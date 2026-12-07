"use client";

import { useMemo, useState } from "react";

import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import {
  FBR_SANDBOX_ENDPOINTS,
  type FbrSandboxMode,
} from "@/lib/fbr/sandbox";

type FbrValidationResponse = {
  statusCode?: string;
  status?: string;
  errorCode?: string;
  error?: string;
};

type FbrTestResult = {
  ok: boolean;
  requestId?: string;
  mode: FbrSandboxMode;
  endpoint: string;
  upstreamStatus: number | null;
  durationMs: number;
  response: unknown;
  rawResponse?: string;
  error?: string;
};

function getValidation(
  result: FbrTestResult
): FbrValidationResponse | null {
  if (!result.response || typeof result.response !== "object") {
    return null;
  }

  const value = (result.response as { validationResponse?: unknown })
    .validationResponse;

  if (!value || typeof value !== "object") {
    return null;
  }

  return value as FbrValidationResponse;
}

function getResultBadge(result: FbrTestResult) {
  const validation = getValidation(result);

  if (result.error || result.upstreamStatus === null) {
    return { label: "Proxy error", tone: "error" as const };
  }

  if (validation?.statusCode === "00") {
    return { label: "Valid", tone: "success" as const };
  }

  if (validation?.status) {
    return { label: validation.status, tone: "error" as const };
  }

  if (result.ok) {
    return { label: "Success", tone: "success" as const };
  }

  return {
    label: `HTTP ${result.upstreamStatus}`,
    tone: "error" as const,
  };
}

function Spinner() {
  return (
    <span
      aria-hidden
      className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
  );
}

export default function FbrTestClient({
  initialInvoiceJson,
}: {
  initialInvoiceJson: string;
}) {
  const [invoiceJson, setInvoiceJson] = useState(initialInvoiceJson);
  const [result, setResult] = useState<FbrTestResult | null>(null);
  const [runningMode, setRunningMode] = useState<FbrSandboxMode | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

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

  async function run(mode: FbrSandboxMode) {
    setClientError(null);

    if (parsed.error) {
      setClientError(`Fix the JSON before sending: ${parsed.error}`);
      return;
    }

    setRunningMode(mode);
    setResult(null);
    setCopied(false);

    const endpoint = `/fbr-test/api?mode=${mode}`;
    console.log(`[fbr-test] POST ${endpoint}`, parsed.value);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(parsed.value),
      });

      const body = (await response.json()) as FbrTestResult;
      console.log(
        `[fbr-test] Proxy response (HTTP ${response.status})`,
        body
      );
      setResult(body);
    } catch (error) {
      console.error("[fbr-test] Request failed", error);
      setClientError(
        error instanceof Error
          ? error.message
          : "Could not reach the FBR test proxy."
      );
    } finally {
      setRunningMode(null);
    }
  }

  function formatInvoice() {
    if (parsed.error) return;
    setInvoiceJson(JSON.stringify(parsed.value, null, 2));
  }

  async function copyResponse() {
    if (!result) return;

    const text =
      result.rawResponse ?? JSON.stringify(result.response, null, 2);

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setClientError("The browser blocked clipboard access.");
    }
  }

  const badge = result ? getResultBadge(result) : null;
  const validation = result ? getValidation(result) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)]">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Invoice payload
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              JSON posted to the selected FBR sandbox endpoint.
            </p>
          </div>
          <div className="flex gap-2">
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
              onClick={() => setInvoiceJson(initialInvoiceJson)}
            >
              Reset
            </Button>
          </div>
        </div>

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
        </div>

        {clientError && (
          <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-400">
            {clientError}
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
          <code className="font-mono">postinvoicedata_sb</code>. Validate calls{" "}
          <code className="font-mono">validateinvoicedata_sb</code>. Both use
          the sandbox bearer token from the server.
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
                Raw response returned by the sandbox.
              </p>
            </div>
            {result && (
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
            ) : result && badge ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      badge.tone === "success"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-red-500/10 text-red-600 dark:text-red-400"
                    }`}
                  >
                    {badge.label}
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

                <div className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {result.mode}
                  </span>
                  {" · "}
                  <span className="break-all font-mono">
                    {result.endpoint}
                  </span>
                </div>

                {validation?.error && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {validation.error}
                  </p>
                )}

                {result.error && (
                  <p className="text-sm text-red-600 dark:text-red-400">
                    {result.error}
                  </p>
                )}

                <pre className="max-h-[480px] overflow-auto rounded-lg border border-border bg-surface-elevated p-4 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">
                  {result.rawResponse ??
                    JSON.stringify(result.response, null, 2)}
                </pre>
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
            A quick checklist for a valid sandbox submission.
          </p>

          <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
            <li>
              <span className="text-foreground">Seller NTN/CNIC</span> must be 7
              digits (NTN) or 13 digits (CNIC) and authorized for the sandbox
              token. A mismatch returns error{" "}
              <code className="font-mono text-xs">0401</code>.
            </li>
            <li>
              <span className="text-foreground">Buyer details</span> must match
              the registration type (registered or unregistered).
            </li>
            <li>
              <span className="text-foreground">Scenario ID</span> selects the
              invoice scenario. The sample uses{" "}
              <code className="font-mono text-xs">SN002</code> for unregistered
              buyers. Use <code className="font-mono text-xs">SN001</code> for a
              registered buyer.
            </li>
            <li>
              <span className="text-foreground">Sale type</span> must match the
              scenario exactly. For SN001/SN002 use{" "}
              <code className="font-mono text-xs">
                Goods at standard rate (default)
              </code>
              .
            </li>
            <li>
              <span className="text-foreground">Items</span> need an HS code,
              UoM, rate as a string (for example{" "}
              <code className="font-mono text-xs">18%</code>), and numeric
              values. The sample uses HS code{" "}
              <code className="font-mono text-xs">0101.2100</code>.
            </li>
          </ul>

          <div className="mt-4 rounded-lg border border-border bg-surface-elevated p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Sandbox note</p>
            The validate endpoint can intermittently return a WSO2
            &quot;endpoint suspended&quot; fault. If that happens, retry or use
            Submit.
          </div>

          <div className="mt-4 space-y-1 text-xs text-muted-foreground">
            <p className="font-medium text-foreground">Endpoints</p>
            <code className="block break-all">
              {FBR_SANDBOX_ENDPOINTS.submit}
            </code>
            <code className="block break-all">
              {FBR_SANDBOX_ENDPOINTS.validate}
            </code>
          </div>

          <div className="mt-4 rounded-lg border border-border bg-surface-elevated p-3 text-xs text-muted-foreground">
            <p className="mb-1 font-medium text-foreground">Debugging</p>
            Browser logs are prefixed with{" "}
            <code className="font-mono">[fbr-test]</code>. The same request ID
            appears in the Vercel function logs, so you can match the browser
            request to the server-side FBR response.
          </div>
        </Card>
      </div>
    </div>
  );
}
