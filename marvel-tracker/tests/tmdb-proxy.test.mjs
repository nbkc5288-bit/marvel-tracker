import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const handler = require("../../api/tmdb.js");
const { normalizeProviders, pickTrailer, normalizeDetails } = handler._internal;

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(str) {
      this.body = str;
    },
    json() {
      return JSON.parse(this.body);
    }
  };
}

test("proxy rejects non-GET methods with 405", async () => {
  const res = mockRes();
  await handler({ method: "POST", query: {} }, res);
  assert.equal(res.statusCode, 405);
});

test("proxy returns 503 without leaking secrets when no credential is set", async () => {
  const prevTok = process.env.TMDB_READ_ACCESS_TOKEN;
  const prevKey = process.env.TMDB_API_KEY;
  delete process.env.TMDB_READ_ACCESS_TOKEN;
  delete process.env.TMDB_API_KEY;
  try {
    const res = mockRes();
    await handler({ method: "GET", query: { action: "details", type: "movie", id: "1726" } }, res);
    assert.equal(res.statusCode, 503);
    assert.match(res.json().error, /not configured/i);
  } finally {
    if (prevTok !== undefined) process.env.TMDB_READ_ACCESS_TOKEN = prevTok;
    if (prevKey !== undefined) process.env.TMDB_API_KEY = prevKey;
  }
});

test("proxy validates action, media type, and numeric TMDB id", async () => {
  const prevTok = process.env.TMDB_READ_ACCESS_TOKEN;
  process.env.TMDB_READ_ACCESS_TOKEN = "fake-unit-test-token";
  try {
    const badAction = mockRes();
    await handler({ method: "GET", query: { action: "nope" } }, badAction);
    assert.equal(badAction.statusCode, 400);

    const badType = mockRes();
    await handler({ method: "GET", query: { action: "details", type: "anime", id: "1726" } }, badType);
    assert.equal(badType.statusCode, 400);

    const badId = mockRes();
    await handler({ method: "GET", query: { action: "details", type: "movie", id: "../secret" } }, badId);
    assert.equal(badId.statusCode, 400);

    const badQuery = mockRes();
    await handler({ method: "GET", query: { action: "search", q: "" } }, badQuery);
    assert.equal(badQuery.statusCode, 400);
  } finally {
    if (prevTok === undefined) delete process.env.TMDB_READ_ACCESS_TOKEN;
    else process.env.TMDB_READ_ACCESS_TOKEN = prevTok;
  }
});

test("normalizeProviders never silently substitutes US when NP is absent", () => {
  const result = normalizeProviders(
    {
      results: {
        US: {
          link: "https://example.com/us",
          flatrate: [{ provider_name: "Disney Plus", logo_path: "/d.jpg" }]
        }
      }
    },
    "NP"
  );
  assert.equal(result.region, "NP");
  assert.equal(result.available, false);
  assert.equal(result.flatrate.length, 0);
  assert.equal(result.link, null);
});

test("pickTrailer prefers official YouTube trailer over teasers", () => {
  const trailer = pickTrailer({
    results: [
      { site: "YouTube", type: "Teaser", official: true, key: "teaserKey", name: "Official Teaser" },
      { site: "YouTube", type: "Trailer", official: true, key: "mainKey", name: "Official Trailer" },
      { site: "Vimeo", type: "Trailer", official: true, key: "vimeoKey", name: "Official Trailer" }
    ]
  });
  assert.equal(trailer.key, "mainKey");
  assert.equal(trailer.url, "https://www.youtube.com/watch?v=mainKey");
});

test("normalizeDetails extracts movie metadata, cast, crew, trailer, and NP providers", () => {
  const payload = normalizeDetails(
    {
      id: 1726,
      title: "Iron Man",
      tagline: "Heroes aren't born.",
      overview: "Tony builds a suit.",
      poster_path: "/p.jpg",
      backdrop_path: "/b.jpg",
      vote_average: 7.64,
      vote_count: 25000,
      release_date: "2008-04-30",
      runtime: 126,
      genres: [{ name: "Action" }, { name: "Science Fiction" }],
      credits: {
        crew: [{ job: "Director", name: "Jon Favreau" }],
        cast: [{ name: "Robert Downey Jr.", character: "Tony Stark", profile_path: "/rdj.jpg" }]
      },
      videos: {
        results: [{ site: "YouTube", type: "Trailer", official: true, key: "8ugaeA-nMTc", name: "Official Trailer" }]
      },
      "watch/providers": {
        results: {
          NP: { link: "https://example.com/np", flatrate: [{ provider_name: "Disney+", logo_path: "/dp.jpg" }] }
        }
      }
    },
    "movie",
    "NP"
  );
  assert.equal(payload.rating, 7.6);
  assert.equal(payload.directors[0], "Jon Favreau");
  assert.equal(payload.cast[0].name, "Robert Downey Jr.");
  assert.equal(payload.watchProviders.region, "NP");
  assert.equal(payload.watchProviders.available, true);
});

test("proxy handles 429 rate limits and never leaks Bearer token", async () => {
  const prevTok = process.env.TMDB_READ_ACCESS_TOKEN;
  const prevFetch = global.fetch;
  process.env.TMDB_READ_ACCESS_TOKEN = "super-secret-bearer-token-value";
  global.fetch = async (url, opts) => {
    assert.equal(opts.headers.Authorization, "Bearer super-secret-bearer-token-value");
    return new Response("Too Many Requests", { status: 429, headers: { "retry-after": "10" } });
  };
  try {
    const res = mockRes();
    await handler({ method: "GET", query: { action: "details", type: "movie", id: "1726" } }, res);
    assert.equal(res.statusCode, 429);
    assert.equal(res.headers["retry-after"], "10");
    assert.equal(res.body.includes("super-secret-bearer-token-value"), false);
  } finally {
    global.fetch = prevFetch;
    if (prevTok === undefined) delete process.env.TMDB_READ_ACCESS_TOKEN;
    else process.env.TMDB_READ_ACCESS_TOKEN = prevTok;
  }
});

test("tmdb-map.js maps all 55 catalog entries with valid media types and no unintended duplicates", () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../data.js", import.meta.url), "utf8"), ctx);
  vm.runInNewContext(fs.readFileSync(new URL("../tmdb-map.js", import.meta.url), "utf8"), ctx);

  const catalog = ctx.window.MCU_CATALOG;
  const map = ctx.window.MCU_TMDB_MAP;
  assert.equal(catalog.length, 55);
  assert.equal(Object.keys(map).length, 55);

  const seen = new Map();
  for (const item of catalog) {
    const entry = map[item.id];
    assert.ok(entry, `Missing TMDB mapping for ${item.id}`);
    assert.ok(Number.isInteger(entry.tmdbId) && entry.tmdbId > 0, `Invalid tmdbId for ${item.id}`);
    assert.ok(entry.mediaType === "movie" || entry.mediaType === "tv", `Invalid mediaType for ${item.id}`);
    if (item.type === "movie") assert.equal(entry.mediaType, "movie", `${item.id} should be movie`);
    if (item.type === "series") assert.equal(entry.mediaType, "tv", `${item.id} should be tv`);

    const pairKey = `${entry.mediaType}:${entry.tmdbId}`;
    if (seen.has(pairKey)) {
      // Loki S1 and S2 intentionally share TMDB TV series 84958
      assert.equal(pairKey, "tv:84958", `Unexpected duplicate TMDB mapping ${pairKey} (${seen.get(pairKey)} & ${item.id})`);
    }
    seen.set(pairKey, item.id);
  }
});

test("Spider-Man: Far From Home and Captain Marvel have verified non-swapped TMDB IDs", () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL("../tmdb-map.js", import.meta.url), "utf8"), ctx);
  const map = ctx.window.MCU_TMDB_MAP;
  assert.equal(map["far-from-home"].tmdbId, 429617);
  assert.equal(map["far-from-home"].mediaType, "movie");
  assert.equal(map["captain-marvel"].tmdbId, 299537);
  assert.equal(map["captain-marvel"].mediaType, "movie");
});

test("poster CSS keeps loaded posters above fallback motif and hides fallback when loaded", () => {
  const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8");
  const imgBlock = css.match(/^\.card-poster-img\s*\{([^}]+)\}/m);
  const motifBlock = css.match(/^\.card-motif\s*\{([^}]+)\}/m);
  const hasPosterBlock = css.match(/^\.card-poster\.has-poster\s+\.card-motif\s*\{([^}]+)\}/m);
  assert.ok(imgBlock, "Missing .card-poster-img rule");
  assert.ok(motifBlock, "Missing .card-motif rule");
  assert.ok(hasPosterBlock, "Missing .card-poster.has-poster .card-motif rule");

  const imgZ = Number((imgBlock[1].match(/z-index:\s*(\d+)/) || [])[1]);
  const motifZ = Number((motifBlock[1].match(/z-index:\s*(\d+)/) || [])[1]);
  assert.ok(imgZ > motifZ, `.card-poster-img z-index (${imgZ}) must be greater than .card-motif z-index (${motifZ})`);
  assert.match(hasPosterBlock[1], /display:\s*none/, "Fallback motif must hide via display: none once poster loads");
});

test("poster rendering uses clean load/error wiring without fragile inline onload attributes", () => {
  const appJs = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  assert.equal(appJs.includes('onload="this.classList.add'), false, "Inline onload attribute should be replaced by wirePosterImage()");
  assert.ok(appJs.includes("function wirePosterImage("), "Missing wirePosterImage helper");
  assert.ok(appJs.includes("img.complete && img.naturalWidth > 0"), "Must handle already-decoded cached images");
  assert.ok(appJs.includes("bindPosterImages(container)"), "renderWatchlist must bind poster images after innerHTML");
});
