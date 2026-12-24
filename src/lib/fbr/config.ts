import { FBR_ENDPOINTS } from "./endpoints";
import { resolveRelayConfig } from "./transport";
import type { FbrEnvironment, FbrMode } from "./types";

type EnvRecord = Record<string, string | undefined>;

/**
 * Sandbox-only credential used by the public test console when
 * FBR_SANDBOX_TOKEN is not set. Never use this as a production credential.
 */
export const FALLBACK_SANDBOX_TOKEN = "9758901b-2b8f-32fa-93a2-d8f0a155349a";

export type FbrTokenSource =
  | "FBR_SANDBOX_TOKEN"
  | "built-in sandbox token"
  | "FBR_PRODUCTION_TOKEN";

/** Whether FBR calls go out directly or through the fixed-IP relay. */
export type FbrConnection = "direct" | "relay";

export type ResolvedFbrConfig = {
  environment: FbrEnvironment;
  endpoints: Record<FbrMode, string>;
  token: string;
  tokenSource: FbrTokenSource;
  accessKeyRequired: boolean;
  connection: FbrConnection;
};

export type FbrConfigResult =
  | { ok: true; config: ResolvedFbrConfig }
  | {
      ok: false;
      code: "FBR_CONFIG_ERROR";
      error: string;
    };

export function getFbrEnvironment(env: EnvRecord = process.env): FbrEnvironment {
  return env.FBR_ENVIRONMENT?.trim().toLowerCase() === "production"
    ? "production"
    : "sandbox";
}

export function isAccessKeyRequired(env: EnvRecord = process.env): boolean {
  return Boolean(env.FBR_TEST_ACCESS_KEY?.trim());
}

/**
 * Resolve server-side FBR configuration. Sandbox is the default. Production
 * requires both an explicit enable flag and a dedicated production token; the
 * sandbox fallback token is never used for production.
 */
export function resolveFbrConfig(
  env: EnvRecord = process.env
): FbrConfigResult {
  const environment = getFbrEnvironment(env);
  const endpoints = FBR_ENDPOINTS[environment];
  const accessKeyRequired = isAccessKeyRequired(env);

  const relayConfig = resolveRelayConfig(env);
  if (!relayConfig.ok) {
    return { ok: false, code: "FBR_CONFIG_ERROR", error: relayConfig.error };
  }
  const connection = relayConfig.relay ? "relay" : "direct";

  if (environment === "sandbox") {
    const configuredToken = env.FBR_SANDBOX_TOKEN?.trim();
    return {
      ok: true,
      config: {
        environment,
        endpoints,
        token: configuredToken || FALLBACK_SANDBOX_TOKEN,
        tokenSource: configuredToken
          ? "FBR_SANDBOX_TOKEN"
          : "built-in sandbox token",
        accessKeyRequired,
        connection,
      },
    };
  }

  if (env.FBR_PRODUCTION_ENABLED !== "true") {
    return {
      ok: false,
      code: "FBR_CONFIG_ERROR",
      error:
        "FBR production mode is not enabled. Set FBR_PRODUCTION_ENABLED=true and provide a separate FBR_PRODUCTION_TOKEN.",
    };
  }

  const productionToken = env.FBR_PRODUCTION_TOKEN?.trim();
  if (!productionToken) {
    return {
      ok: false,
      code: "FBR_CONFIG_ERROR",
      error:
        "FBR_PRODUCTION_TOKEN is required for production mode. The sandbox token is never used for production requests.",
    };
  }

  if (productionToken === FALLBACK_SANDBOX_TOKEN) {
    return {
      ok: false,
      code: "FBR_CONFIG_ERROR",
      error:
        "FBR_PRODUCTION_TOKEN matches the built-in sandbox token. Provide a separate production token.",
    };
  }

  return {
    ok: true,
    config: {
      environment,
      endpoints,
      token: productionToken,
      tokenSource: "FBR_PRODUCTION_TOKEN",
      accessKeyRequired,
      connection,
    },
  };
}

export type PublicFbrConfig = {
  environment: FbrEnvironment;
  endpoints: Record<FbrMode, string>;
  accessKeyRequired: boolean;
  tokenConfigured: boolean;
  tokenSource: FbrTokenSource | null;
  connection: FbrConnection | null;
  configurationError: string | null;
};

/** Safe configuration details for the UI and GET /fbr-test/api. */
export function getPublicFbrConfig(env: EnvRecord = process.env): PublicFbrConfig {
  const resolved = resolveFbrConfig(env);
  const environment = getFbrEnvironment(env);

  if (!resolved.ok) {
    return {
      environment,
      endpoints: FBR_ENDPOINTS[environment],
      accessKeyRequired: isAccessKeyRequired(env),
      tokenConfigured: false,
      tokenSource: null,
      connection: null,
      configurationError: resolved.error,
    };
  }

  return {
    environment: resolved.config.environment,
    endpoints: resolved.config.endpoints,
    accessKeyRequired: resolved.config.accessKeyRequired,
    tokenConfigured: true,
    tokenSource: resolved.config.tokenSource,
    connection: resolved.config.connection,
    configurationError: null,
  };
}
