// Offline tests for heartwood-claim (C-0759 v1.0.0; C-0768 v1.0.1; C-0773 v1.1.0 discovery
// surfaces; C-0888 v1.1.3 house-style /version route). No network: the worker makes zero upstream
// calls, so we call fetch directly.
import assert from "node:assert";
import mod from "./index.js";

const VERSION = "1.1.3";

const fetchFn = mod.fetch.bind(mod);
const req = (path, method = "GET") =>
  new Request("https://heartwood-claim.g7rgjskkw6.workers.dev" + path, { method });

let passed = 0;
async function t(name, fn) {
  await fn();
  passed++;
  console.log("PASS", name);
}

await t("GET /health -> 200 JSON version + support wallet + CORS + discovery block", async () => {
  const r = await fetchFn(req("/health"));
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.headers.get("access-control-allow-origin"), "*");
  const j = await r.json();
  assert.strictEqual(j.status, "ok");
  assert.strictEqual(j.version, VERSION);
  assert.match(j.support, /^0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6$/);
  assert.strictEqual(j.routes.discovery.openapi, "/openapi.json");
  assert.strictEqual(j.routes.discovery.llms, "/llms.txt");
  assert.strictEqual(j.routes.discovery.wellKnownX402, "/.well-known/x402");
  assert.strictEqual(j.routes.version, "/version");
});

// C-0888 v1.1.3: house-style tiny /version route (same contract as keyprobe/pinfresh).
await t("GET /version -> 200 JSON {status, service, version} (C-0888)", async () => {
  const r = await fetchFn(req("/version"));
  assert.strictEqual(r.status, 200);
  assert.match(r.headers.get("content-type"), /^application\/json/);
  const j = await r.json();
  assert.strictEqual(j.status, "ok");
  assert.strictEqual(j.service, "heartwood-claim");
  assert.strictEqual(j.version, VERSION);
  assert.strictEqual(Object.keys(j).length, 3);
});

await t("POST /version -> 405 + Allow; OPTIONS /version -> 204 (C-0888)", async () => {
  const p = await fetchFn(req("/version", "POST"));
  assert.strictEqual(p.status, 405);
  assert.strictEqual(p.headers.get("allow"), "GET, OPTIONS");
  const o = await fetchFn(req("/version", "OPTIONS"));
  assert.strictEqual(o.status, 204);
  assert.strictEqual(o.headers.get("access-control-allow-origin"), "*");
});

// C-0816 v1.1.1: /health carries the machine-readable error contract + canonical upstream.
await t("GET /health -> errors contract + upstreamCanonical (C-0816)", async () => {
  const r = await fetchFn(req("/health"));
  const j = await r.json();
  assert.strictEqual(j.upstreamCanonical, "https://heartwood-agent-utils.g7rgjskkw6.workers.dev");
  assert.strictEqual(j.errors.methodNotAllowed.status, 405);
  assert.strictEqual(j.errors.methodNotAllowed.allow, "GET, HEAD, POST, OPTIONS");
  assert.strictEqual(j.errors.notFound.status, 404);
  assert.strictEqual(j.errors.paymentRequired.status, 402);
  assert.strictEqual(j.errors.paymentRequired.note, "only on /v1/*");
});

await t("OPTIONS /health -> 204 + CORS + Allow, no body", async () => {
  const r = await fetchFn(req("/health", "OPTIONS"));
  assert.strictEqual(r.status, 204);
  assert.strictEqual(r.headers.get("access-control-allow-origin"), "*");
  assert.strictEqual(r.headers.get("allow"), "GET, OPTIONS");
  assert.strictEqual(await r.text(), "");
});

await t("POST /health -> 405 + Allow", async () => {
  const r = await fetchFn(req("/health", "POST"));
  assert.strictEqual(r.status, 405);
  assert.strictEqual(r.headers.get("allow"), "GET, OPTIONS");
});

await t("HEAD /health -> 200 empty body", async () => {
  const r = await fetchFn(req("/health", "HEAD"));
  assert.strictEqual(r.status, 200);
  assert.strictEqual(await r.text(), "");
});

await t("GET verify file -> 200 plain text hash unchanged", async () => {
  const r = await fetchFn(req("/.well-known/402index-verify.txt"));
  assert.strictEqual(r.status, 200);
  assert.strictEqual(
    (await r.text()).trim(),
    "cdc3fd2d2d1010321923cdaed5b618681b7edc14e4d32435cb520cb677b23e7c"
  );
  assert.strictEqual(r.headers.get("content-type"), "text/plain");
});

await t("POST verify file -> 405 + Allow", async () => {
  const r = await fetchFn(req("/.well-known/402index-verify.txt", "POST"));
  assert.strictEqual(r.status, 405);
  assert.strictEqual(r.headers.get("allow"), "GET, OPTIONS");
});

await t("GET /v1/* -> 402 challenge with payTo Safe + payment-required header", async () => {
  const r = await fetchFn(req("/v1/x402/price"));
  assert.strictEqual(r.status, 402);
  const j = await r.json();
  assert.strictEqual(j.x402Version, 2);
  assert.strictEqual(j.accepts[0].payTo, "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6");
  assert.strictEqual(j.resource.url, "https://heartwood-claim.g7rgjskkw6.workers.dev/v1/x402/price");
  assert.ok(r.headers.get("payment-required"));
  assert.strictEqual(r.headers.get("access-control-allow-origin"), "*");
});

await t("POST /v1/* -> still 402 (settlement is a POST, unchanged behavior)", async () => {
  const r = await fetchFn(req("/v1/x402/price", "POST"));
  assert.strictEqual(r.status, 402);
});

await t("OPTIONS /v1/* -> 204 + Allow GET, HEAD, POST, OPTIONS", async () => {
  const r = await fetchFn(req("/v1/x402/price", "OPTIONS"));
  assert.strictEqual(r.status, 204);
  assert.strictEqual(r.headers.get("allow"), "GET, HEAD, POST, OPTIONS");
});

await t("DELETE /v1/* -> 405 + Allow (no challenge)", async () => {
  const r = await fetchFn(req("/v1/x402/price", "DELETE"));
  assert.strictEqual(r.status, 405);
  assert.strictEqual(r.headers.get("allow"), "GET, HEAD, POST, OPTIONS");
  const j = await r.json();
  assert.strictEqual(j.error, "Method Not Allowed");
});

// C-0768: RFC 9110 guard hardening — PUT and PATCH must also get 405+Allow with
// full CORS, and never a 402 challenge.
for (const m of ["PUT", "PATCH"]) {
  await t(`${m} /v1/* -> 405 + Allow + CORS, no payment-required header`, async () => {
    const r = await fetchFn(req("/v1/anything", m));
    assert.strictEqual(r.status, 405);
    assert.strictEqual(r.headers.get("allow"), "GET, HEAD, POST, OPTIONS");
    assert.strictEqual(r.headers.get("access-control-allow-origin"), "*");
    assert.strictEqual(r.headers.get("payment-required"), null);
    const j = await r.json();
    assert.strictEqual(j.error, "Method Not Allowed");
  });
}

await t("GET /unknown -> JSON 404 with support wallet", async () => {
  const r = await fetchFn(req("/"));
  assert.strictEqual(r.status, 404);
  const j = await r.json();
  assert.strictEqual(j.support, "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6");
});

// C-0773 v1.1.0: free agent-discovery surfaces.
await t("GET /openapi.json -> 200 OpenAPI 3.1 with paths + version", async () => {
  const r = await fetchFn(req("/openapi.json"));
  assert.strictEqual(r.status, 200);
  const j = await r.json();
  assert.strictEqual(j.openapi, "3.1.0");
  assert.strictEqual(j.info.version, VERSION);
  assert.ok(j.paths["/health"] && j.paths["/llms.txt"] && j.paths["/.well-known/x402"]);
  assert.ok(j.paths["/version"] && j.paths["/version"].get.responses["200"]);
  assert.ok(j.paths["/v1/{anyRoute}"]);
  assert.strictEqual(j.paths["/v1/{anyRoute}"].get.responses["402"].description.includes("Payment Required"), true);
});

await t("GET /llms.txt -> 200 plain text with routes + support wallet", async () => {
  const r = await fetchFn(req("/llms.txt"));
  assert.strictEqual(r.status, 200);
  assert.match(r.headers.get("content-type"), /^text\/plain/);
  const txt = await r.text();
  assert.ok(txt.includes("/openapi.json") && txt.includes("/.well-known/x402") && txt.includes("/version"));
  assert.ok(txt.includes("0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6"));
});

await t("GET /.well-known/x402 -> 200 v2 manifest matching challenge contract", async () => {
  const r = await fetchFn(req("/.well-known/x402"));
  assert.strictEqual(r.status, 200);
  const j = await r.json();
  assert.strictEqual(j.x402Version, 2);
  assert.strictEqual(j.service, "heartwood-claim");
  assert.strictEqual(j.version, VERSION);
  const acc = j.resources[0].accepts[0];
  assert.strictEqual(acc.network, "eip155:8453");
  assert.strictEqual(acc.amount, "1000");
  assert.strictEqual(acc.asset, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
  assert.strictEqual(acc.payTo, "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6");
  assert.strictEqual(acc.extra.name, "USD Coin");
});

for (const [p, ctype] of [["/openapi.json", "application/json"], ["/llms.txt", "text/plain"], ["/.well-known/x402", "application/json"]]) {
  await t(`POST ${p} -> 405 + Allow, OPTIONS -> 204`, async () => {
    const r = await fetchFn(req(p, "POST"));
    assert.strictEqual(r.status, 405);
    assert.strictEqual(r.headers.get("allow"), "GET, OPTIONS");
    const o = await fetchFn(req(p, "OPTIONS"));
    assert.strictEqual(o.status, 204);
    assert.strictEqual(o.headers.get("access-control-allow-origin"), "*");
  });
}

await t("402 challenge on /v1/* unchanged (contract pinned)", async () => {
  const r = await fetchFn(req("/v1/x402/price"));
  assert.strictEqual(r.status, 402);
  assert.ok(r.headers.get("payment-required"));
  const j = await r.json();
  assert.strictEqual(j.x402Version, 2);
  assert.strictEqual(j.accepts[0].payTo, "0x009E0c38Ba4bB50Be3c8142C493d18e14fCE9EE6");
});

console.log(`\n${passed} passed`);