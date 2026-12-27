# Security & Limitations

## Security Guarantees

- **Synthetic Data Only:** Never pass real user passwords, production session cookies, or PII.
- **Redacted Reports:** `redactSecret()` uses a one-way 8-character SHA-256 prefix (`[REDACTED:len=...,sha256=...]`) exposing **zero** characters of the original secret.
- **Sanitized Routes & Errors:** Query strings and fragments are stripped from `route` fields in reports (`sanitizeRouteForReport()`), and raw canary/header values are scrubbed from error messages.

## Limitations (Read Carefully)

1. **Not a Complete Security Proof:** Passing isolation tests verifies only the tested routes, concurrency settings, HTTP headers, and synthetic canary markers.
2. **Developer-Supplied Canaries Required:** The toolkit cannot automatically infer whether an unmarked `TransferState` key or HTML string is public or private.
3. **No Internal Cache-Key Collision Proof:** `validateCacheHeaders()` inspects HTTP `Cache-Control` and `Vary` headers and anonymous follow-up responses; it does not instrument or prove internal cache-key hashing.
4. **Environment Scope:** Verified on Node.js `v22.22.3` (Windows) and Angular `22.3.x`. Node.js 20.19+ and Angular 17–21 are not yet verified.
