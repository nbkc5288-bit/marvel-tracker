import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const H = require("../hardening.js");

const ALL_LEGACY_IDS = [
  ...Array.from({ length: 39 }, (_, i) => `m${i}`),
  ...Array.from({ length: 15 }, (_, i) => `s${i}`)
];

/* ==================== 1. Sparse Legacy Imports & Explicit False ==================== */
test("resolveLegacyImportChanges clears omitted previously-true IDs to false (full restore)", () => {
  const previousLegacy = { m0: true, m1: true, m13: true, m38: true, s2: true };
  const sparseImport = { m0: true }; // m1, m13, m38, s2 omitted

  const { fullProgress, changes } = H.resolveLegacyImportChanges(
    sparseImport,
    previousLegacy,
    ALL_LEGACY_IDS
  );

  assert.equal(fullProgress.m0, true);
  assert.equal(fullProgress.m1, false);
  assert.equal(fullProgress.m13, false);
  assert.equal(fullProgress.m38, false);
  assert.equal(fullProgress.s2, false);

  assert.deepEqual(changes, {
    m0: true,
    m1: false,
    m13: false,
    m38: false,
    s2: false
  });
});

test("resolveLegacyImportChanges preserves explicit false values and ignores unknown keys", () => {
  const previousLegacy = { m0: true };
  const imported = {
    m0: false,
    m13: false,
    m38: true,
    "secret-wars": true,
    evil: true,
    m2: "true"
  };

  const { fullProgress, changes } = H.resolveLegacyImportChanges(
    imported,
    previousLegacy,
    ALL_LEGACY_IDS
  );

  assert.deepEqual(fullProgress, { m0: false, m13: false, m38: true });
  assert.deepEqual(changes, { m0: false, m13: false, m38: true });
  assert.equal("secret-wars" in changes, false);
  assert.equal("evil" in changes, false);
});

/* ==================== 2. Custom-Entry Sanitization (HTML/CSS/URLs) ==================== */
test("sanitizeCustomEntry accepts a valid custom entry and normalizes safe fields", () => {
  const entry = H.sanitizeCustomEntry({
    id: "custom-spiderverse-2",
    title: "Spider-Man: Across the Spider-Verse",
    year: "2023",
    phase: "5",
    type: "movie",
    runtime: "140",
    colorA: "#ED1D24",
    colorB: "#2563EB",
    posterUrl: "https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg",
    tmdbId: 569094,
    mediaType: "movie"
  });

  assert.ok(entry);
  assert.equal(entry.id, "custom-spiderverse-2");
  assert.equal(entry.type, "movie");
  assert.equal(entry.phase, 5);
  assert.equal(entry.year, 2023);
  assert.equal(entry.colorA, "#ED1D24");
  assert.equal(entry.posterUrl, "https://image.tmdb.org/t/p/w500/8Vt6mWEReuy4Of61Lnj5Xj704m8.jpg");
  assert.equal(entry.tmdbId, 569094);
  assert.equal(entry.mediaType, "movie");
});

test("sanitizeCustomEntry rejects malicious HTML, attribute, CSS, and ID payloads", () => {
  // HTML/attribute injection via type
  assert.equal(
    H.sanitizeCustomEntry({ title: "Test", type: 'movie" onclick="alert(1)' }),
    null
  );
  assert.equal(
    H.sanitizeCustomEntry({ title: "Test", type: "<script>alert(1)</script>" }),
    null
  );

  // CSS injection via colorA / colorB
  assert.equal(
    H.sanitizeCustomEntry({ title: "Test", colorA: "red; background-image: url(https://evil.example/x)" }),
    null
  );
  assert.equal(
    H.sanitizeCustomEntry({ title: "Test", colorB: "expression(alert(1))" }),
    null
  );
  assert.equal(
    H.sanitizeCustomEntry({ title: "Test", colorA: "#fff" }), // must be 6-digit hex
    null
  );

  // Unsafe ID payloads
  assert.equal(
    H.sanitizeCustomEntry({ id: 'x" onmouseover="alert(1)', title: "Test" }),
    null
  );

  // Missing title / invalid object shapes
  assert.equal(H.sanitizeCustomEntry(null), null);
  assert.equal(H.sanitizeCustomEntry([]), null);
  assert.equal(H.sanitizeCustomEntry({ title: "   " }), null);
});

test("sanitizeCustomEntry rejects unsafe poster URL schemes", () => {
  const badUrls = [
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "data:image/svg+xml,<svg onload=alert(1)>",
    "http://insecure.example.com/poster.jpg",
    "file:///C:/Windows/win.ini",
    "vbscript:msgbox(1)",
    "not-a-url"
  ];
  for (const posterUrl of badUrls) {
    assert.equal(
      H.sanitizeCustomEntry({ title: "Poster Test", posterUrl }),
      null,
      `Should reject unsafe posterUrl: ${posterUrl}`
    );
  }
});

/* ==================== 3. Streaming Regions (All 6 Supported) ==================== */
test("all six streaming regions normalize accurately and generate region-appropriate URLs", () => {
  const expected = [
    { code: "NP", label: "Nepal", host: "www.google.com" },
    { code: "IN", label: "India", host: "www.justwatch.com", path: "/in/search" },
    { code: "US", label: "United States", host: "www.justwatch.com", path: "/us/search" },
    { code: "GB", label: "United Kingdom", host: "www.justwatch.com", path: "/uk/search" },
    { code: "CA", label: "Canada", host: "www.justwatch.com", path: "/ca/search" },
    { code: "AU", label: "Australia", host: "www.justwatch.com", path: "/au/search" }
  ];

  for (const r of expected) {
    assert.equal(H.normalizeRegion(r.code), r.code);
    assert.equal(H.normalizeRegion(r.code.toLowerCase()), r.code);
    assert.equal(H.getRegionLabel(r.code), r.label);

    const url = new URL(H.buildWatchSearchUrl("Avengers: Endgame", 2019, r.code));
    assert.equal(url.hostname, r.host);
    if (r.path) {
      assert.equal(url.pathname, r.path);
    } else {
      assert.match(url.searchParams.get("q") || "", /Nepal/);
    }
  }

  // Unsupported or blank region defaults safely to Nepal (NP)
  assert.equal(H.normalizeRegion("XX"), "NP");
  assert.equal(H.normalizeRegion(""), "NP");
});

/* ==================== 4. Cache Expiry & Valid Entry Preservation ==================== */
test("pruneExpiredCache removes expired/malformed entries and preserves valid entries", () => {
  const ttl = 7 * 24 * 60 * 60 * 1000;
  const now = 1_800_000_000_000;
  const rawCache = {
    "movie:1726:NP": { ts: now - 1000, data: { title: "Iron Man" } },            // valid
    "movie:24428:NP": { ts: now - ttl, data: { title: "The Avengers" } },       // exactly at TTL (valid)
    "movie:99861:NP": { ts: now - ttl - 1, data: { title: "Age of Ultron" } },  // expired
    "tv:84958:NP": { ts: "not-a-timestamp", data: { title: "Loki" } },          // malformed
    "movie:bad": null,                                                          // malformed
    "movie:future": { ts: now + 3_600_000, data: { title: "Future Skew" } }     // future clock skew
  };

  const { cache, removedCount } = H.pruneExpiredCache(rawCache, ttl, now);

  assert.equal(removedCount, 4);
  assert.deepEqual(Object.keys(cache).sort(), ["movie:1726:NP", "movie:24428:NP"]);
  assert.equal(cache["movie:1726:NP"].data.title, "Iron Man");
  assert.equal(cache["movie:24428:NP"].data.title, "The Avengers");
});
