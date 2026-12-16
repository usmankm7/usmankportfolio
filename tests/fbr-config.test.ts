import assert from "node:assert/strict";
import { test } from "node:test";

import {
  FALLBACK_SANDBOX_TOKEN,
  getFbrEnvironment,
  getPublicFbrConfig,
  resolveFbrConfig,
} from "../src/lib/fbr/config";

test("sandbox is the default and uses the built-in sandbox token", () => {
  const result = resolveFbrConfig({});
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.config.environment, "sandbox");
  assert.equal(result.config.token, FALLBACK_SANDBOX_TOKEN);
  assert.equal(result.config.tokenSource, "built-in sandbox token");
  assert.equal(
    result.config.endpoints.validate,
    "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata_sb"
  );
  assert.equal(
    result.config.endpoints.submit,
    "https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata_sb"
  );
});

test("FBR_SANDBOX_TOKEN overrides the sandbox token and unknown environments default to sandbox", () => {
  const result = resolveFbrConfig({
    FBR_ENVIRONMENT: "staging",
    FBR_SANDBOX_TOKEN: "custom-sandbox-token",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.config.environment, "sandbox");
  assert.equal(result.config.token, "custom-sandbox-token");
  assert.equal(result.config.tokenSource, "FBR_SANDBOX_TOKEN");
  assert.equal(getFbrEnvironment({ FBR_ENVIRONMENT: "staging" }), "sandbox");
  assert.equal(getFbrEnvironment({ FBR_ENVIRONMENT: "PRODUCTION" }), "production");
});

test("production requires the explicit enable flag", () => {
  const result = resolveFbrConfig({
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_TOKEN: "prod-token",
  });

  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, "FBR_CONFIG_ERROR");
  assert.match(result.error, /FBR_PRODUCTION_ENABLED/);
});

test("production requires a dedicated FBR_PRODUCTION_TOKEN", () => {
  const missing = resolveFbrConfig({
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_ENABLED: "true",
  });
  assert.equal(missing.ok, false);
  if (!missing.ok) {
    assert.match(missing.error, /FBR_PRODUCTION_TOKEN is required/);
  }

  const sandboxTokenReuse = resolveFbrConfig({
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_ENABLED: "true",
    FBR_PRODUCTION_TOKEN: FALLBACK_SANDBOX_TOKEN,
  });
  assert.equal(sandboxTokenReuse.ok, false);
  if (!sandboxTokenReuse.ok) {
    assert.match(sandboxTokenReuse.error, /matches the built-in sandbox token/);
  }
});

test("production resolves only when enabled with a separate token", () => {
  const result = resolveFbrConfig({
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_ENABLED: "true",
    FBR_PRODUCTION_TOKEN: "prod-token-value",
  });

  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.equal(result.config.environment, "production");
  assert.equal(result.config.token, "prod-token-value");
  assert.equal(result.config.tokenSource, "FBR_PRODUCTION_TOKEN");
  assert.equal(
    result.config.endpoints.submit,
    "https://gw.fbr.gov.pk/di_data/v1/di/postinvoicedata"
  );
  assert.equal(
    result.config.endpoints.validate,
    "https://gw.fbr.gov.pk/di_data/v1/di/validateinvoicedata"
  );
});

test("public config never exposes the token value", () => {
  const publicConfig = getPublicFbrConfig({
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_ENABLED: "true",
    FBR_PRODUCTION_TOKEN: "super-secret-prod-token",
    FBR_TEST_ACCESS_KEY: "access-secret",
  });

  assert.equal(publicConfig.environment, "production");
  assert.equal(publicConfig.tokenConfigured, true);
  assert.equal(publicConfig.tokenSource, "FBR_PRODUCTION_TOKEN");
  assert.equal(publicConfig.accessKeyRequired, true);
  assert.equal(publicConfig.configurationError, null);
  assert.equal(
    JSON.stringify(publicConfig).includes("super-secret-prod-token"),
    false
  );
  assert.equal(JSON.stringify(publicConfig).includes("access-secret"), false);

  const misconfigured = getPublicFbrConfig({
    FBR_ENVIRONMENT: "production",
    FBR_PRODUCTION_TOKEN: "prod-token-without-enable",
  });
  assert.equal(misconfigured.environment, "production");
  assert.equal(misconfigured.tokenConfigured, false);
  assert.match(misconfigured.configurationError ?? "", /FBR_PRODUCTION_ENABLED/);
});
