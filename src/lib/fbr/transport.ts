type EnvRecord = Record<string, string | undefined>;

const FBR_ORIGIN = "https://gw.fbr.gov.pk";
const MIN_RELAY_KEY_LENGTH = 32;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type RelayConfig = { url: string; key: string };

export type RelayConfigResult =
  | { ok: true; relay: RelayConfig | null }
  | { ok: false; error: string };

/** Relay failures where the call may already have reached FBR. */
const POSSIBLY_SENT_CODES = new Set([
  "RELAY_FBR_TIMEOUT",
  "RELAY_FBR_UNREACHABLE",
  "RELAY_UNEXPECTED_RESPONSE",
]);

/** The relay failed, so FBR's own answer is not available. */
export class FbrRelayError extends Error {
  readonly relayCode: string;
  readonly possiblySent: boolean;

  constructor(relayCode: string, message: string) {
    super(message);
    this.name = "FbrRelayError";
    this.relayCode = relayCode;
    this.possiblySent = POSSIBLY_SENT_CODES.has(relayCode);
  }
}

/**
 * Optional fixed-IP relay (see relay/README.md). With neither variable set,
 * calls go straight to FBR. A partial or invalid setup is an error rather than
 * a fallback, so calls never leave from the wrong IP address unnoticed.
 */
export function resolveRelayConfig(
  env: EnvRecord = process.env
): RelayConfigResult {
  const url = env.FBR_RELAY_URL?.trim() ?? "";
  const key = env.FBR_RELAY_KEY?.trim() ?? "";

  if (!url && !key) {
    return { ok: true, relay: null };
  }
  if (!url || !key) {
    return {
      ok: false,
      error: "Set both FBR_RELAY_URL and FBR_RELAY_KEY, or neither.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "FBR_RELAY_URL is not a valid URL." };
  }

  const isLocalHttp =
    parsed.protocol === "http:" && LOCAL_HOSTS.has(parsed.hostname);
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    return { ok: false, error: "FBR_RELAY_URL must use https." };
  }
  if (key.length < MIN_RELAY_KEY_LENGTH) {
    return {
      ok: false,
      error: `FBR_RELAY_KEY must be at least ${MIN_RELAY_KEY_LENGTH} characters.`,
    };
  }

  return { ok: true, relay: { url: parsed.toString(), key } };
}

async function toRelayError(response: Response): Promise<FbrRelayError> {
  const raw = await response.text();
  try {
    const body = JSON.parse(raw) as { relayError?: unknown; message?: unknown };
    if (
      typeof body?.relayError === "string" &&
      typeof body.message === "string"
    ) {
      return new FbrRelayError(body.relayError, body.message);
    }
  } catch {
    // Not from the relay script: usually an error page from the hosting server.
  }
  return new FbrRelayError(
    "RELAY_UNEXPECTED_RESPONSE",
    `The relay server returned HTTP ${response.status} without an FBR response.`
  );
}

/** `fetch` for FBR URLs that goes through the relay when one is configured. */
export async function fbrFetch(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  const config = resolveRelayConfig();
  if (!config.ok) {
    throw new FbrRelayError("RELAY_CONFIG_ERROR", config.error);
  }
  if (!config.relay) {
    return fetch(url, init);
  }

  const target = new URL(url);
  if (target.origin !== FBR_ORIGIN) {
    throw new FbrRelayError(
      "RELAY_TARGET_NOT_ALLOWED",
      "Only FBR addresses can be sent through the relay."
    );
  }

  const headers = new Headers(init.headers);
  // Hosting servers often drop Authorization before PHP sees it.
  headers.set("X-Relay-Authorization", headers.get("Authorization") ?? "");
  headers.delete("Authorization");
  headers.set("X-Relay-Key", config.relay.key);
  headers.set("X-Relay-Target", `${target.pathname}${target.search}`);

  const response = await fetch(config.relay.url, {
    ...init,
    method: "POST",
    headers,
    // Following a redirect would send the key and token to another address.
    redirect: "error",
  });

  const upstreamStatus = Number(response.headers.get("X-Fbr-Upstream-Status"));
  if (
    !response.ok ||
    !Number.isInteger(upstreamStatus) ||
    upstreamStatus < 200 ||
    upstreamStatus > 599
  ) {
    throw await toRelayError(response);
  }

  const contentType = response.headers.get("Content-Type");
  const hasNoBody = [204, 205, 304].includes(upstreamStatus);
  return new Response(hasNoBody ? null : await response.text(), {
    status: upstreamStatus,
    headers: contentType ? { "Content-Type": contentType } : {},
  });
}
