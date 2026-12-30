# FBR relay

FBR only accepts production calls from approved IP addresses, and Vercel's
outgoing addresses change. This script runs on the cPanel server and forwards
the website's FBR calls, so they always leave from that server's address.

```
Website (Vercel) -> fbr-relay.php (cPanel) -> gw.fbr.gov.pk
```

## Set up

1. Generate a key: `openssl rand -hex 32`
2. Copy `fbr-relay-config.example.php` to the server as `fbr-relay-config.php`,
   **one folder above `public_html`**, and put the key in it. Set its
   permissions to `0600`.
3. Upload `fbr-relay.php` to `public_html`. It looks for the config exactly one
   folder above its own, so do not put it in a subfolder.
4. In Vercel, add these variables and redeploy:

   | Variable | Value |
   | --- | --- |
   | `FBR_RELAY_URL` | `https://<your domain>/fbr-relay.php` |
   | `FBR_RELAY_KEY` | the key from step 1 |

5. Open `/fbr-test/api` on the website. It should show `"connection": "relay"`.
   Then validate a sandbox invoice from `/fbr-test`.

Remove both variables to go back to calling FBR directly. If only one is set,
or the values are invalid, the website refuses to call FBR.

## Companies

Each company has its own page and settings. The relay is shared, so every
company must whitelist the relay server's IP address in its own IRIS account.

| | Company 1 | Company 2 |
| --- | --- | --- |
| Page | `/fbr-test` | `/fbr-test-2` |
| Sandbox token | `FBR_SANDBOX_TOKEN` | `FBR2_SANDBOX_TOKEN` |
| Seller details | in the code | `FBR2_SELLER_NTN`, `FBR2_SELLER_NAME`, `FBR2_SELLER_PROVINCE`, `FBR2_SELLER_ADDRESS` |
| Page password | `FBR_TEST_ACCESS_KEY` | `FBR2_TEST_ACCESS_KEY`, or the shared one when not set |
| Production | `FBR_ENVIRONMENT=production`, `FBR_PRODUCTION_ENABLED=true`, `FBR_PRODUCTION_TOKEN` | the same names starting with `FBR2_` |

Company 2's page refuses to send anything until its sandbox token, seller
details and a page password are set. Never commit those values.

## Going live

Production invoice addresses are blocked until `allow_production` is `true` in
the config file. Change it only after FBR has approved the server's IP address.
This opens the relay for every company, but each company still stays in sandbox
until its own production settings are added in Vercel.

## Security

- Anyone with the key can use the relay, but still needs an FBR token. If the
  key leaks, replace it in the config file and in Vercel.
- The FBR token and invoices pass through this server. The script does not log
  or store them, but the server's owner could.
- The script only forwards to the FBR addresses listed in it.

## When something fails

| `relayError` | Meaning |
| --- | --- |
| `RELAY_NOT_CONFIGURED` | Config file missing, in the wrong folder, or key under 32 characters |
| `RELAY_KEY_INVALID` | Keys in the config file and Vercel differ |
| `RELAY_PRODUCTION_BLOCKED` | `allow_production` is not `true` |
| `RELAY_FBR_TIMEOUT`, `RELAY_FBR_UNREACHABLE` | FBR did not answer. A submitted invoice may still be recorded, so check IRIS before sending it again |
| `RELAY_UNEXPECTED_RESPONSE` | The hosting server answered instead of the relay, for example with its own error page. Check IRIS here too |

## Tests

`npm test` covers the website side. It also runs `fbr-relay.php` itself when PHP
is installed, and skips that part when it is not.
