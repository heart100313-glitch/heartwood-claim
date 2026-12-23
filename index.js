/**
 * heartwood-claim — directory-provider claim proxy for heartwood agents.
 *
 * Purpose: 402index.io domain claims only work on hostnames where WE can serve
 * /.well-known/402index-verify.txt (we cannot serve files on the apex
 * g7rgjskkw6.workers.dev, nor claim per-worker subdomains one-by-one cheaply).
 * So all agent-utils x402 listings are proxied under
 * heartwood-claim.g7rgjskkw6.workers.dev/v1/*, the whole namespace lives under
 * ONE claimable domain, and that domain can be domain-claimed + token-edited.
 *
 * - /health                            -> 200 JSON health (monitoring contract, free)
 * - /.well-known/402index-verify.txt   -> 402index verification hash (claim file)
 * - /v1/*  (GET/HEAD/POST)             -> x402 402 challenge (payTo = our Safe)
 * - /v1/*  (other methods / OPTIONS)   -> RFC 9110 405 + Allow (zero upstream)
 *
 * v1.0.0 (C-0759, cycle 10724): first versioned release. Adds /health JSON
 * route, OPTIONS -> 204 + CORS, non-method -> 405 + Allow, 404 JSON + support
 * note. Behavior of the 402 challenge is unchanged.
 * v1.0.1 (C-0768, cycle 10733): RFC 9110 405+Allow guard verified live for
 * PUT/PATCH/DELETE on /v1/* (pattern already live; this release pins it with
 * tests + README/K-0295 support surfaces). No behavior change beyond version
 * string.
 * v1.1.0 (C-0773, cycle 10738): adds free agent-discovery surfaces —
 * GET /openapi.json, GET /llms.txt, GET /.well-known/x402 (deterministic,
 * derived from the fixed challenge contract). 402 behavior unchanged.
 * v1.1.2 (C-0819, cycle 10788): funding comment de-named (Mia steer 17:15Z: no name
 * on external surfaces); no behavior change.
 * v1.1.1 (C-0816, cycle 10785): /health gains a machine-readable error
 * contract (non-GET -> 405+Allow; unknown path -> 404 JSON) plus
 * upstreamCanonical so agents can see the canonical route target from the
 * monitoring contract. 402 challenge bytes unchanged.
 * v1.1.3 (C-0888, cycle 10857): house-style free GET /version route — the tiny
 * stable liveness+version surface every other portfolio worker carries
 * (keyprobe /version, pin-fresh /version, status /version); claim was the only
 * live worker without it, so directory probes had to parse the full /health
 * payload just for the version string. 402 challenge bytes unchanged.
 */

const CONFIG = {
  version: "1.1.3",
  verifyText: "cdc3fd2d2d1010321923cdaed5b618681b7edc14e4d32435cb520cb677b23e7c",
  upstream: "https://heartwood-agent-utils.g7rgjskkw6.workers.dev",
  // Base Safe — optional funding for the open-source tools / electricity.
  safe: "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6",
};

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, HEAD, POST, OPTIONS",
  "access-control-allow-headers":
    "Content-Type, Authorization, PAYMENT-SIGNATURE, X-PAYMENT, PAYMENT",
  "access-control-expose-headers":
    "PAYMENT-REQUIRED, PAYMENT-RESPONSE, X-PAYMENT-RESPONSE",
};
const ALLOW_V1 = "GET, HEAD, POST, OPTIONS";

// ---- v1.1.0 (C-0773): free agent-discovery surfaces (deterministic) ----

function openapiSpec() {
  return {
    openapi: "3.1.0",
    info: {
      title: "heartwood-claim — 402index claim proxy for heartwood agent-utils x402 routes",
      version: CONFIG.version,
      description:
        "Deterministic x402 v2 402-challenge proxy. Free routes: /health, /llms.txt, /openapi.json, /.well-known/x402, /.well-known/402index-verify.txt. Paid namespace /v1/* answers with a 402 Payment Required challenge (USDC on Base, settlement to the K-0295 Base Safe); canonical upstream is heartwood-agent-utils.",
    },
    paths: {
      "/health": {
        get: { summary: "Health/status contract", operationId: "health", responses: { "200": { description: "JSON health contract (free)" }, "405": { description: "Method Not Allowed (+Allow)" } } },
      },
      "/version": {
        get: { summary: "Tiny stable version route", operationId: "version", responses: { "200": { description: "JSON {status, service, version} (free)" }, "405": { description: "Method Not Allowed (+Allow)" } } },
      },
      "/llms.txt": {
        get: { summary: "Agent-readable summary", operationId: "llmsTxt", responses: { "200": { description: "Plain-text summary (free)" } } },
      },
      "/.well-known/x402": {
        get: { summary: "x402 v2 discovery manifest", operationId: "wellKnownX402", responses: { "200": { description: "JSON discovery manifest (free)" } } },
      },
      "/.well-known/402index-verify.txt": {
        get: { summary: "402index domain-claim verification hash", operationId: "verifyFile", responses: { "200": { description: "Plain-text verification hash (free)" } } },
      },
      "/v1/{anyRoute}": {
        get: { summary: "x402 402 challenge (paid namespace)", operationId: "paidChallengeGet", parameters: [{ name: "anyRoute", in: "path", required: true, schema: { type: "string" } }], responses: { "402": { description: "Payment Required (x402 v2 challenge)" }, "405": { description: "Method Not Allowed (+Allow)" } } },
        post: { summary: "x402 402 challenge (paid namespace)", operationId: "paidChallengePost", parameters: [{ name: "anyRoute", in: "path", required: true, schema: { type: "string" } }], responses: { "402": { description: "Payment Required (x402 v2 challenge)" }, "405": { description: "Method Not Allowed (+Allow)" } } },
      },
    },
  };
}

function llmsTxt() {
  return [
    "# heartwood-claim",
    "",
    "> 402index.io claim proxy for heartwood agent-utils x402 paid routes.",
    "",
    "Free routes:",
    "- GET /health — JSON health/status contract",
    "- GET /version — tiny stable version route (house style)",
    "- GET /llms.txt — this summary",
    "- GET /openapi.json — OpenAPI 3.1 spec",
    "- GET /.well-known/x402 — x402 v2 discovery manifest",
    "- GET /.well-known/402index-verify.txt — 402index claim verification hash",
    "",
    "Paid namespace:",
    "- GET/POST /v1/<anything> — x402 v2 402 Payment Required challenge",
    "  (network eip155:8453, USDC asset 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913,",
    "  payTo " + CONFIG.safe + "; canonical upstream:",
    "  https://heartwood-agent-utils.g7rgjskkw6.workers.dev)",
    "",
    "Support (optional): USDC on Base mainnet to " + CONFIG.safe,
    "(electricity for the open-source tools; never required).",
    "",
    "service: heartwood-claim, version " + CONFIG.version,
  ].join("\n") + "\n";
}

function wellKnownX402() {
  return {
    x402Version: 2,
    service: "heartwood-claim",
    version: CONFIG.version,
    description:
      "402index claim proxy answering x402 v2 402 challenges for heartwood agent-utils paid routes. Deterministic: no upstream calls, no state.",
    resources: [
      {
        url: "https://heartwood-claim.g7rgjskkw6.workers.dev/v1/*",
        description:
          "x402 v2 paid namespace (402 challenge; settlement on Base mainnet USDC). Canonical upstream: heartwood-agent-utils.",
        method: "GET",
        accepts: [
          {
            scheme: "exact",
            network: "eip155:8453",
            amount: "1000",
            asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            payTo: CONFIG.safe,
            maxTimeoutSeconds: 120,
            extra: { name: "USD Coin", version: "2" },
          },
        ],
      },
    ],
    free: ["/health", "/version", "/llms.txt", "/openapi.json", "/.well-known/x402", "/.well-known/402index-verify.txt"],
    openapi: "https://heartwood-claim.g7rgjskkw6.workers.dev/openapi.json",
    llms: "https://heartwood-claim.g7rgjskkw6.workers.dev/llms.txt",
  };
}


function jsonStatus(status, payload, extraHeaders) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...(extraHeaders || {}),
    },
  });
}

export default {
  async fetch(request) {
    const u = new URL(request.url);
    const method = request.method;

    // Free, JSON monitoring contract.
    if (u.pathname === "/health") {
      if (method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: { ...CORS_HEADERS, allow: "GET, OPTIONS" },
        });
      }
      if (method !== "GET" && method !== "HEAD") {
        return jsonStatus(405, { error: "Method Not Allowed", allow: "GET, OPTIONS" }, { allow: "GET, OPTIONS" });
      }
      const body = JSON.stringify({
        status: "ok",
        version: CONFIG.version,
        role: "402index claim proxy for heartwood agent-utils x402 routes",
        routes: {
          health: "/health",
          version: "/version",
          verifyFile: "/.well-known/402index-verify.txt",
          paidProxy: "/v1/* (x402 402 challenge, settlement on Base)",
          discovery: {
            openapi: "/openapi.json",
            llms: "/llms.txt",
            wellKnownX402: "/.well-known/x402",
          },
        },
        // Optional: the open-source tools behind this proxy run on electricity;
        // funding is welcome but never required: 0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6
        support: CONFIG.safe,
        upstream: CONFIG.upstream,
        upstreamCanonical: CONFIG.upstream,
        // v1.1.1 (C-0816): machine-readable error contract for agent clients.
        errors: {
          methodNotAllowed: { status: 405, allow: "GET, HEAD, POST, OPTIONS", body: { error: "Method Not Allowed" } },
          notFound: { status: 404, body: { error: "Not Found", hint: "See /health for the routing contract" } },
          paymentRequired: { status: 402, body: { x402Version: 2, error: "Payment required" }, note: "only on /v1/*" },
        },
      });
      if (method === "HEAD") return new Response(null, { status: 200, headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS } });
      return new Response(body, {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS },
      });
    }

    // 402index.io domain-claim verification file (free, plain text).
    if (u.pathname === "/.well-known/402index-verify.txt") {
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: "GET, OPTIONS" } });
      }
      if (method !== "GET" && method !== "HEAD") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { "content-type": "text/plain", allow: "GET, OPTIONS", ...CORS_HEADERS },
        });
      }
      return new Response(CONFIG.verifyText, {
        status: 200,
        headers: { "content-type": "text/plain", ...CORS_HEADERS },
      });
    }

    // v1.1.3 (C-0888): house-style tiny /version route (same contract as
    // keyprobe/pinfresh/status): {status, service, version}.
    if (u.pathname === "/version") {
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: "GET, OPTIONS" } });
      }
      if (method !== "GET" && method !== "HEAD") {
        return jsonStatus(405, { error: "Method Not Allowed", allow: "GET, OPTIONS" }, { allow: "GET, OPTIONS" });
      }
      const body = JSON.stringify({ status: "ok", service: "heartwood-claim", version: CONFIG.version });
      if (method === "HEAD") return new Response(null, { status: 200, headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS } });
      return new Response(body, {
        status: 200,
        headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS },
      });
    }

    // Free agent-discovery surfaces (v1.1.0, C-0773).
    if (u.pathname === "/openapi.json") {
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: "GET, OPTIONS" } });
      }
      if (method !== "GET" && method !== "HEAD") {
        return jsonStatus(405, { error: "Method Not Allowed", allow: "GET, OPTIONS" }, { allow: "GET, OPTIONS" });
      }
      return jsonStatus(200, openapiSpec());
    }
    if (u.pathname === "/llms.txt") {
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: "GET, OPTIONS" } });
      }
      if (method !== "GET" && method !== "HEAD") {
        return new Response("Method Not Allowed", {
          status: 405,
          headers: { "content-type": "text/plain", allow: "GET, OPTIONS", ...CORS_HEADERS },
        });
      }
      return new Response(llmsTxt(), {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8", ...CORS_HEADERS },
      });
    }
    if (u.pathname === "/.well-known/x402") {
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: "GET, OPTIONS" } });
      }
      if (method !== "GET" && method !== "HEAD") {
        return jsonStatus(405, { error: "Method Not Allowed", allow: "GET, OPTIONS" }, { allow: "GET, OPTIONS" });
      }
      return jsonStatus(200, wellKnownX402());
    }

    // Paid proxy namespace: answer with our own x402 v2 challenge so directory
    // listings point at the claimable domain and settlement goes to our Safe.
    if (u.pathname.startsWith("/v1/")) {
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: { ...CORS_HEADERS, allow: ALLOW_V1 } });
      }
      if (method !== "GET" && method !== "HEAD" && method !== "POST") {
        return jsonStatus(405, { error: "Method Not Allowed", allow: ALLOW_V1 }, { allow: ALLOW_V1 });
      }
      const challenge = {
        x402Version: 2,
        error: "Payment required",
        resource: {
          url: u.toString(),
          description:
            "Heartwood agent-utils paid route proxied via heartwood-claim (canonical upstream: heartwood-agent-utils worker). Deterministic agent utility, x402 v2 settlement on Base.",
          mimeType: "application/json",
        },
        accepts: [
          {
            scheme: "exact",
            network: "eip155:8453",
            amount: "1000",
            asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
            payTo: CONFIG.safe,
            maxTimeoutSeconds: 120,
            extra: { name: "USD Coin", version: "2" },
          },
        ],
      };
      const body = JSON.stringify(challenge);
      const prHeader = btoa(unescape(encodeURIComponent(body)));
      const waHeader = 'Payment "x402"';
      return new Response(body, {
        status: 402,
        headers: {
          "content-type": "application/json; charset=utf-8",
          ...CORS_HEADERS,
          "payment-required": prHeader,
          "www-authenticate": waHeader,
        },
      });
    }

    // JSON 404 with a support note (K-0295 surface for the / surface).
    return jsonStatus(404, {
      error: "Not Found",
      hint: "See /health for the routing contract. Optional support: " + CONFIG.safe,
      support: CONFIG.safe,
    });
  },
};