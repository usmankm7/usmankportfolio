<?php
/**
 * FBR relay: forwards Digital Invoicing calls from the website to FBR, so they
 * leave from this server's fixed IP address. See README.md for setup.
 *
 * - Callers must send the shared key from fbr-relay-config.php, which lives one
 *   folder above the web root so it can never be downloaded.
 * - Only the FBR host and the exact paths below can be reached.
 * - Production invoice paths stay blocked until the config file allows them.
 * - Tokens and invoices are never logged or stored.
 *
 * Every FBR answer is returned as HTTP 200 with FBR's real status in the
 * X-Fbr-Upstream-Status header. A reply without that header did not come from
 * FBR. Must keep working on PHP 7.4.
 */

const FBR_HOST = 'https://gw.fbr.gov.pk';
const MIN_KEY_LENGTH = 32;
const MAX_BODY_BYTES = 256000;
const CONNECT_TIMEOUT_SECONDS = 8;
// Shorter than the website's 30 second limit, so it receives our error message.
const TOTAL_TIMEOUT_SECONDS = 25;

const SANDBOX_PATHS = [
    '/di_data/v1/di/postinvoicedata_sb' => 'POST',
    '/di_data/v1/di/validateinvoicedata_sb' => 'POST',
];

const PRODUCTION_PATHS = [
    '/di_data/v1/di/postinvoicedata' => 'POST',
    '/di_data/v1/di/validateinvoicedata' => 'POST',
];

const LOOKUP_PATHS = [
    '/pdi/v1/provinces' => 'GET',
    '/pdi/v1/doctypecode' => 'GET',
    '/pdi/v1/itemdesccode' => 'GET',
    '/pdi/v1/sroitemcode' => 'GET',
    '/pdi/v1/transtypecode' => 'GET',
    '/pdi/v1/uom' => 'GET',
    '/pdi/v1/SroSchedule' => 'GET',
    '/pdi/v2/SaleTypeToRate' => 'GET',
    '/pdi/v2/HS_UOM' => 'GET',
    '/pdi/v2/SROItem' => 'GET',
    '/dist/v1/statl' => 'POST',
    '/dist/v1/Get_Reg_Type' => 'POST',
];

function fail(int $status, string $code, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode(['relayError' => $code, 'message' => $message]);
    exit;
}

function requestHeader(string $name): string
{
    $value = $_SERVER['HTTP_' . strtoupper(str_replace('-', '_', $name))] ?? '';
    return is_string($value) ? trim($value) : '';
}

ini_set('display_errors', '0');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$configFile = dirname(__DIR__) . '/fbr-relay-config.php';
$config = is_file($configFile) ? include $configFile : null;
$expectedKey = is_array($config) && is_string($config['key'] ?? null) ? trim($config['key']) : '';

if (strlen($expectedKey) < MIN_KEY_LENGTH) {
    fail(503, 'RELAY_NOT_CONFIGURED', 'The relay config file is missing or its key is too short.');
}

if (!hash_equals($expectedKey, requestHeader('X-Relay-Key'))) {
    fail(401, 'RELAY_KEY_INVALID', 'The relay key is missing or wrong.');
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    fail(405, 'RELAY_METHOD_NOT_ALLOWED', 'The relay only accepts POST requests.');
}

$target = requestHeader('X-Relay-Target');
if (!preg_match('~\A(/[A-Za-z0-9_/]+)(\?[A-Za-z0-9%._\~+=&-]*)?\z~', $target, $parts)) {
    fail(403, 'RELAY_TARGET_NOT_ALLOWED', 'The relay does not forward to this address.');
}
$path = $parts[1];

$allowed = SANDBOX_PATHS + LOOKUP_PATHS;
if (($config['allow_production'] ?? false) === true) {
    $allowed += PRODUCTION_PATHS;
} elseif (isset(PRODUCTION_PATHS[$path])) {
    fail(403, 'RELAY_PRODUCTION_BLOCKED', 'Production invoices are turned off in the relay config file.');
}
if (!isset($allowed[$path])) {
    fail(403, 'RELAY_TARGET_NOT_ALLOWED', 'The relay does not forward to this address.');
}

$authorization = requestHeader('X-Relay-Authorization');
if (!preg_match('~\ABearer [A-Za-z0-9._\~+/=-]+\z~', $authorization)) {
    fail(400, 'RELAY_TOKEN_MISSING', 'The FBR token is missing or badly formed.');
}

$method = $allowed[$path];
$headers = ['Authorization: ' . $authorization, 'Accept: application/json'];
$options = [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_CONNECTTIMEOUT => CONNECT_TIMEOUT_SECONDS,
    CURLOPT_TIMEOUT => TOTAL_TIMEOUT_SECONDS,
];

if ($method === 'POST') {
    $body = file_get_contents('php://input', false, null, 0, MAX_BODY_BYTES + 1);
    if ($body === false || $body === '') {
        fail(400, 'RELAY_BODY_MISSING', 'The request body is empty.');
    }
    if (strlen($body) > MAX_BODY_BYTES) {
        fail(413, 'RELAY_BODY_TOO_LARGE', 'The request body is too large.');
    }
    $headers[] = 'Content-Type: application/json';
    // Stops curl waiting for a "100 Continue" reply on larger invoices.
    $headers[] = 'Expect:';
    $options[CURLOPT_POST] = true;
    $options[CURLOPT_POSTFIELDS] = $body;
}

$options[CURLOPT_HTTPHEADER] = $headers;

$curl = curl_init(FBR_HOST . $target);
curl_setopt_array($curl, $options);
$response = curl_exec($curl);

if ($response === false) {
    if (curl_errno($curl) === CURLE_OPERATION_TIMEDOUT) {
        fail(504, 'RELAY_FBR_TIMEOUT', 'FBR did not answer the relay in time.');
    }
    fail(502, 'RELAY_FBR_UNREACHABLE', 'The relay could not complete the call to FBR: ' . curl_error($curl));
}

$contentType = curl_getinfo($curl, CURLINFO_CONTENT_TYPE);
header('X-Fbr-Upstream-Status: ' . curl_getinfo($curl, CURLINFO_RESPONSE_CODE));
header('Content-Type: ' . (is_string($contentType) && $contentType !== '' ? $contentType : 'application/octet-stream'));
echo $response;
