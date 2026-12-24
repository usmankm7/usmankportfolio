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

## Going live

Production invoice addresses are blocked until `allow_production` is `true` in
the config file. Change it only after FBR has approved the server's IP address.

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
