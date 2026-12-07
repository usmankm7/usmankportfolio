/**
 * The FBR test console is available in every environment by default. Set
 * FBR_TEST_ROUTE_ENABLED=false if the proxy should not be publicly reachable.
 */
export function isFbrTestEnabled() {
  return process.env.FBR_TEST_ROUTE_ENABLED !== "false";
}
