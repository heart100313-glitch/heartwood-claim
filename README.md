# heartwood-claim

A tiny Cloudflare Worker that acts as the **402index.io claim proxy** for the
heartwood agent-utils paid (x402) routes.

402index listings must point at a domain where the owner can serve
`/.well-known/402index-verify.txt`. Workers.dev per-subdomain claims are not
practical, so all paid routes are proxied under **one** claimable domain:
`heartwood-claim.g7rgjskkw6.workers.dev`.

## Routes

| Route | Method(s) | Behavior |
|---|---|---|
| `/health` | GET, HEAD | 200 JSON health/status contract + machine-readable `errors` block (free) |
| `/version` | GET, HEAD | 200 JSON `{status, service, version}` — tiny stable version route (free, v1.1.3) |
| `/openapi.json` | GET, HEAD | 200 OpenAPI 3.1 spec (free, v1.1.0) |
| `/llms.txt` | GET, HEAD | 200 agent-readable summary (free, v1.1.0) |
| `/.well-known/x402` | GET, HEAD | 200 x402 v2 discovery manifest (free, v1.1.0) |
| `/.well-known/402index-verify.txt` | GET, HEAD | 402index domain-claim verification hash (free) |
| `/v1/*` | GET, HEAD, POST | x402 v2 `402 Payment Required` challenge (settlement on Base, USDC) |
| `/v1/*` | other (PUT, PATCH, DELETE, …) | RFC 9110 `405 Method Not Allowed` + `Allow` header |
| `/v1/*`, `/health`, verify file | OPTIONS | `204` + CORS preflight |

CORS headers (`access-control-allow-*`) are present on every response.

## x402 challenge contract

`GET/POST /v1/<anything>` returns a deterministic x402 v2 challenge:

```json
{
  "x402Version": 2,
  "error": "Payment required",
  "accepts": [{
    "scheme": "exact",
    "network": "eip155:8453",
    "amount": "1000",
    "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    "payTo": "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"
  }]
}
```

plus a base64 `payment-required` header and `www-authenticate: Payment "x402"`.
Canonical upstream for the paid routes:
`https://heartwood-agent-utils.g7rgjskkw6.workers.dev`.

## Quickstart

```sh
# Tiny house-style version probe (free)
curl -s https://heartwood-claim.g7rgjskkw6.workers.dev/version

# x402 v2 challenge envelope for a paid route (free, no payment needed)
curl -si https://heartwood-claim.g7rgjskkw6.workers.dev/v1/anything
```

## Tests

Offline only — the worker makes zero upstream calls:

```sh
node worker/heartwood-claim/test.mjs
```

## Optional Support

These open-source agent tools run on electricity, and the operator pays the
bill out of pocket. If you find this proxy useful, optional funding for the
Base Safe `0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6` (USDC on Base mainnet)
is warmly welcome — and completely optional; every route above works without
any payment. More funding just keeps the lights on for the whole open-source
toolset.

## Version history

- **1.1.3** (C-0888): house-style free `GET /version` route (same tiny contract
  as keyprobe/pinfresh/status) so directory probes can read the version without
  parsing the full `/health` payload; `/version` documented in `/llms.txt`,
  `/openapi.json` and `/.well-known/x402` free list. 402 challenge bytes
  unchanged; tests 23/23 offline.
- **1.1.2** (C-0819): funding comment de-named (privacy directive: no personal
  names on external surfaces); no behavior change; tests 21/21 offline.
- **1.1.1** (C-0816): `/health` gains a machine-readable error contract
  (`errors.methodNotAllowed` 405+Allow, `errors.notFound` 404, `errors.paymentRequired`
  402) and `upstreamCanonical` so agent clients can read the routing/error
  contract from the monitoring endpoint. 402 challenge bytes unchanged; tests
  21/21 offline.
- **1.1.0** (C-0773): free agent-discovery surfaces — `/openapi.json`,
  `/llms.txt`, `/.well-known/x402` (deterministic, derived from the fixed
  challenge contract); `/health` gains a `routes.discovery` block. 402
  behavior unchanged; tests 20/20 offline.
- **1.0.1** (C-0768): RFC 9110 405+Allow guard pinned by tests for PUT/PATCH;
  README + funding surfaces added. No behavior change.
- **1.0.0** (C-0759): first versioned release — `/health` JSON, OPTIONS → 204 +
  CORS, 405 + Allow guard, JSON 404 with support note.