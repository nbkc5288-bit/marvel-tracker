/* =====================================================================
   MARVEL TRACKER — SECURITY, REGION, IMPORT & CACHE HARDENING HELPERS
   Pure zero-dependency helpers shared by the browser app and unit tests.
   ===================================================================== */

(function (root) {
  "use strict";

  const SUPPORTED_REGIONS = {
    NP: { code: "NP", label: "Nepal", justwatch: null },
    IN: { code: "IN", label: "India", justwatch: "in" },
    US: { code: "US", label: "United States", justwatch: "us" },
    GB: { code: "GB", label: "United Kingdom", justwatch: "uk" },
    CA: { code: "CA", label: "Canada", justwatch: "ca" },
    AU: { code: "AU", label: "Australia", justwatch: "au" }
  };

  const ALLOWED_TYPES = new Set(["movie", "series", "special"]);
  const ALLOWED_MOTIFS = new Set([
    "reactor", "shield", "mjolnir", "avengers", "cosmos", "web",
    "mystic", "infinity", "quantum", "gamma", "panther", "star", "claws", "four"
  ]);
  const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
  const SAFE_ID_RE = /^[a-z0-9_-]{1,64}$/i;
  const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/g;

  function normalizeRegion(code) {
    const upper = String(code || "").trim().toUpperCase();
    return Object.prototype.hasOwnProperty.call(SUPPORTED_REGIONS, upper) ? upper : "NP";
  }

  function getRegionLabel(code) {
    const r = normalizeRegion(code);
    return SUPPORTED_REGIONS[r].label;
  }

  function buildWatchSearchUrl(title, year, region) {
    const r = normalizeRegion(region);
    const info = SUPPORTED_REGIONS[r];
    const cleanTitle = String(title || "").replace(CONTROL_CHARS_RE, " ").trim();
    if (info.justwatch) {
      return `https://www.justwatch.com/${info.justwatch}/search?q=${encodeURIComponent(cleanTitle)}`;
    }
    const q = `where to watch ${cleanTitle} ${year || ""} ${info.label}`.trim();
    return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }

  function isSafeHttpsUrl(value) {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (!trimmed) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "https:" && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }

  function cleanText(val, maxLen, fallback = "") {
    if (typeof val !== "string") return fallback;
    const stripped = val.replace(CONTROL_CHARS_RE, " ").trim();
    return stripped ? stripped.slice(0, maxLen) : fallback;
  }

  function clampInt(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    const intVal = Math.round(num);
    if (intVal < min || intVal > max) return fallback;
    return intVal;
  }

  /**
   * Validates and sanitizes an imported or user-created custom entry.
   * Returns null (rejecting the entry) if required fields or security-critical
   * fields (type, colors, posterUrl, id) contain invalid/unsafe payloads.
   */
  function sanitizeCustomEntry(raw, fallbackIndex = 0) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;

    const title = cleanText(raw.title, 140, "");
    if (!title) return null;

    // Validate ID strictly (prevent DOM selector / attribute injection)
    let id;
    if (raw.id === undefined || raw.id === null || raw.id === "") {
      id = `custom-${Date.now()}-${fallbackIndex}`;
    } else if (typeof raw.id === "string" && SAFE_ID_RE.test(raw.id.trim())) {
      id = raw.id.trim();
    } else {
      return null;
    }

    // Strict allowlist for media type (reject HTML/attribute injection payloads)
    const rawType = raw.type === undefined ? "movie" : String(raw.type).trim().toLowerCase();
    if (!ALLOWED_TYPES.has(rawType)) return null;

    // Strict 6-digit hex colors (reject CSS injection payloads like url(...) or ;)
    let colorA = "#ED1D24";
    if (raw.colorA !== undefined && raw.colorA !== null && raw.colorA !== "") {
      if (typeof raw.colorA !== "string" || !HEX_COLOR_RE.test(raw.colorA.trim())) return null;
      colorA = raw.colorA.trim();
    }
    let colorB = "#F0B429";
    if (raw.colorB !== undefined && raw.colorB !== null && raw.colorB !== "") {
      if (typeof raw.colorB !== "string" || !HEX_COLOR_RE.test(raw.colorB.trim())) return null;
      colorB = raw.colorB.trim();
    }

    // Validate optional posterUrl strictly to https:// only (reject javascript:, data:, http:)
    let posterUrl = null;
    if (raw.posterUrl !== undefined && raw.posterUrl !== null && raw.posterUrl !== "") {
      if (!isSafeHttpsUrl(raw.posterUrl)) return null;
      posterUrl = raw.posterUrl.trim();
    }

    const phase = clampInt(raw.phase, 1, 6, 6);
    const year = clampInt(raw.year, 1980, 2040, 2026);
    const runtime = clampInt(raw.runtime, 1, 3000, 120);
    const postCredits = clampInt(raw.postCredits, 0, 10, 1);
    const releaseOrder = Number.isFinite(Number(raw.releaseOrder)) ? Number(raw.releaseOrder) : 100 + fallbackIndex;
    const timelineOrder = Number.isFinite(Number(raw.timelineOrder)) ? Number(raw.timelineOrder) : releaseOrder;
    const saga = phase <= 3 ? "infinity" : "multiverse";
    const motif = typeof raw.motif === "string" && ALLOWED_MOTIFS.has(raw.motif) ? raw.motif : "star";

    const clean = {
      id,
      title,
      year,
      phase,
      saga,
      type: rawType,
      runtime,
      releaseOrder,
      timelineOrder,
      postCredits,
      score: cleanText(raw.score === undefined ? "NEW" : String(raw.score), 12, "NEW"),
      director: cleanText(raw.director, 100, "Custom Entry"),
      heroes: cleanText(raw.heroes, 240, "Marvel Heroes"),
      tagline: cleanText(raw.tagline, 180, "CUSTOM MULTIVERSE ARCHIVE ENTRY."),
      synopsis: cleanText(raw.synopsis, 1200, "Added by a true believer."),
      colorA,
      colorB,
      motif,
      posterUrl
    };

    if (Number.isInteger(raw.tmdbId) && raw.tmdbId > 0 && (raw.mediaType === "movie" || raw.mediaType === "tv")) {
      clean.tmdbId = raw.tmdbId;
      clean.mediaType = raw.mediaType;
    }

    return clean;
  }

  /**
   * Computes full-restore legacy progress & Firestore sync delta for a legacy
   * JSON import. Any omitted previously-true ID is explicitly cleared to false
   * while preserving explicit false values in the imported payload.
   */
  function resolveLegacyImportChanges(validImported, previousLegacy, allLegacyIds) {
    const allowedSet = new Set(allLegacyIds);
    const fullProgress = {};
    const changes = {};

    for (const id of allowedSet) {
      if (Object.prototype.hasOwnProperty.call(validImported, id) && typeof validImported[id] === "boolean") {
        fullProgress[id] = validImported[id];
        changes[id] = validImported[id];
      } else if (previousLegacy && previousLegacy[id] === true) {
        fullProgress[id] = false;
        changes[id] = false;
      }
    }

    return { fullProgress, changes };
  }

  /**
   * Removes expired or malformed entries from a timestamped cache object.
   * Returns { cache, removedCount }.
   */
  function pruneExpiredCache(cacheObj, ttlMs, now = Date.now()) {
    if (!cacheObj || typeof cacheObj !== "object" || Array.isArray(cacheObj)) {
      return { cache: {}, removedCount: 0 };
    }
    const next = {};
    let removedCount = 0;
    for (const [key, entry] of Object.entries(cacheObj)) {
      if (
        entry &&
        typeof entry === "object" &&
        typeof entry.ts === "number" &&
        Number.isFinite(entry.ts) &&
        now - entry.ts <= ttlMs &&
        now - entry.ts >= -60000
      ) {
        next[key] = entry;
      } else {
        removedCount++;
      }
    }
    return { cache: next, removedCount };
  }

  const api = {
    SUPPORTED_REGIONS,
    normalizeRegion,
    getRegionLabel,
    buildWatchSearchUrl,
    isSafeHttpsUrl,
    sanitizeCustomEntry,
    resolveLegacyImportChanges,
    pruneExpiredCache
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.MarvelHardening = api;
  }
})(typeof window !== "undefined" ? window : null);
