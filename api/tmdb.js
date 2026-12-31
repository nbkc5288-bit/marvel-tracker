"use strict";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG_POSTER = "https://image.tmdb.org/t/p/w500";
const TMDB_IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";
const TMDB_IMG_PROFILE = "https://image.tmdb.org/t/p/w185";
const DEFAULT_REGION = "NP";

const POSITIVE_INT_RE = /^\d{1,10}$/;
const REGION_RE = /^[A-Z]{2}$/;
const VALID_MEDIA_TYPES = new Set(["movie", "tv"]);
const VALID_SEARCH_TYPES = new Set(["multi", "movie", "tv"]);

function getAuthConfig() {
  const bearer = (process.env.TMDB_READ_ACCESS_TOKEN || "").trim();
  if (bearer) {
    return { mode: "bearer", value: bearer };
  }
  const apiKey = (process.env.TMDB_API_KEY || "").trim();
  if (apiKey) {
    return { mode: "api_key", value: apiKey };
  }
  return null;
}

function sendJson(res, status, payload, cacheControl) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (cacheControl) {
    res.setHeader("Cache-Control", cacheControl);
  } else {
    res.setHeader("Cache-Control", "no-store");
  }
  res.end(JSON.stringify(payload));
}

async function tmdbFetch(path, params = {}, authConfig) {
  const url = new URL(`${TMDB_BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }
  const headers = { Accept: "application/json" };
  if (authConfig.mode === "bearer") {
    headers.Authorization = `Bearer ${authConfig.value}`;
  } else {
    url.searchParams.set("api_key", authConfig.value);
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    const err = new Error(`TMDB responded with HTTP ${response.status}`);
    err.status = response.status;
    if (response.status === 429) {
      const retryAfter = response.headers.get("retry-after");
      if (retryAfter) err.retryAfter = retryAfter;
    }
    throw err;
  }
  return response.json();
}

function pickTrailer(videos) {
  const list = Array.isArray(videos?.results) ? videos.results : [];
  const yt = list.filter((v) => v && v.site === "YouTube" && typeof v.key === "string" && v.key.length > 0);
  const scored = yt.map((v) => {
    let score = 0;
    if (v.type === "Trailer") score += 40;
    else if (v.type === "Teaser") score += 20;
    if (v.official) score += 15;
    if (typeof v.name === "string" && /official trailer/i.test(v.name)) score += 10;
    return { v, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]?.v;
  if (!best) return null;
  return {
    name: best.name || "Official Trailer",
    type: best.type || "Trailer",
    key: best.key,
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(best.key)}`
  };
}

function normalizeProviders(watchProviders, region) {
  const all = watchProviders?.results;
  if (!all || typeof all !== "object") {
    return { region, available: false, link: null, flatrate: [], rent: [], buy: [] };
  }
  // Never silently substitute another country (e.g. US) for the requested region.
  const entry = all[region];
  if (!entry) {
    return { region, available: false, link: null, flatrate: [], rent: [], buy: [] };
  }
  const mapList = (arr) =>
    (Array.isArray(arr) ? arr : []).slice(0, 6).map((p) => ({
      name: p.provider_name || "Provider",
      logoUrl: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null
    }));
  const flatrate = mapList(entry.flatrate);
  const rent = mapList(entry.rent);
  const buy = mapList(entry.buy);
  return {
    region,
    available: flatrate.length + rent.length + buy.length > 0,
    link: typeof entry.link === "string" ? entry.link : null,
    flatrate,
    rent,
    buy
  };
}

function normalizeDetails(data, type, region) {
  const isMovie = type === "movie";
  const credits = data.credits || {};
  const crewList = Array.isArray(credits.crew) ? credits.crew : [];
  const directors = isMovie
    ? crewList.filter((c) => c.job === "Director").map((c) => c.name).filter(Boolean).slice(0, 3)
    : (Array.isArray(data.created_by) ? data.created_by.map((c) => c.name).filter(Boolean).slice(0, 3) : []);

  const castList = Array.isArray(credits.cast) ? credits.cast : [];
  const cast = castList.slice(0, 8).map((c) => ({
    name: c.name || "",
    character: c.character || "",
    profileUrl: c.profile_path ? `${TMDB_IMG_PROFILE}${c.profile_path}` : null
  }));

  const runtime = isMovie
    ? (typeof data.runtime === "number" && data.runtime > 0 ? data.runtime : null)
    : (Array.isArray(data.episode_run_time) && data.episode_run_time[0] > 0 ? data.episode_run_time[0] : null);

  return {
    tmdbId: data.id,
    mediaType: type,
    title: isMovie ? data.title : data.name,
    originalTitle: isMovie ? data.original_title : data.original_name,
    tagline: data.tagline || "",
    overview: data.overview || "",
    posterUrl: data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : null,
    backdropUrl: data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : null,
    rating: typeof data.vote_average === "number" && data.vote_count > 0
      ? Number(data.vote_average.toFixed(1))
      : null,
    voteCount: typeof data.vote_count === "number" ? data.vote_count : 0,
    releaseDate: (isMovie ? data.release_date : data.first_air_date) || null,
    runtime,
    episodes: !isMovie && typeof data.number_of_episodes === "number" ? data.number_of_episodes : null,
    seasons: !isMovie && typeof data.number_of_seasons === "number" ? data.number_of_seasons : null,
    genres: (Array.isArray(data.genres) ? data.genres : []).map((g) => g.name).filter(Boolean).slice(0, 5),
    directors,
    cast,
    trailer: pickTrailer(data.videos),
    watchProviders: normalizeProviders(data["watch/providers"], region),
    tmdbUrl: `https://www.themoviedb.org/${type}/${data.id}`
  };
}

function parseQuery(req) {
  if (req.query && typeof req.query === "object") return req.query;
  try {
    const parsed = new URL(req.url || "/", "http://localhost");
    return Object.fromEntries(parsed.searchParams.entries());
  } catch {
    return {};
  }
}

async function handleDetails(query, res, authConfig) {
  const type = String(query.type || "").toLowerCase();
  const id = String(query.id || "").trim();
  const rawRegion = String(query.region || DEFAULT_REGION).toUpperCase();
  const region = REGION_RE.test(rawRegion) ? rawRegion : DEFAULT_REGION;

  if (!VALID_MEDIA_TYPES.has(type)) {
    return sendJson(res, 400, { error: "Invalid media type. Expected 'movie' or 'tv'." });
  }
  if (!POSITIVE_INT_RE.test(id)) {
    return sendJson(res, 400, { error: "Invalid TMDB id. Expected positive integer." });
  }

  const data = await tmdbFetch(`/${type}/${id}`, {
    append_to_response: "credits,videos,watch/providers",
    language: "en-US"
  }, authConfig);

  const payload = normalizeDetails(data, type, region);
  return sendJson(res, 200, payload, "public, s-maxage=604800, stale-while-revalidate=86400");
}

async function handleSearch(query, res, authConfig) {
  const q = String(query.q || "").trim();
  const type = String(query.type || "multi").toLowerCase();

  if (!q || q.length > 100) {
    return sendJson(res, 400, { error: "Query parameter 'q' must be 1 to 100 characters." });
  }
  if (!VALID_SEARCH_TYPES.has(type)) {
    return sendJson(res, 400, { error: "Invalid search type. Expected 'multi', 'movie', or 'tv'." });
  }

  const endpoint = type === "multi" ? "/search/multi" : `/search/${type}`;
  const data = await tmdbFetch(endpoint, {
    query: q,
    include_adult: "false",
    language: "en-US",
    page: "1"
  }, authConfig);

  const results = (Array.isArray(data.results) ? data.results : [])
    .filter((item) => {
      const mType = type === "multi" ? item.media_type : type;
      return mType === "movie" || mType === "tv";
    })
    .slice(0, 10)
    .map((item) => {
      const mType = type === "multi" ? item.media_type : type;
      const dateStr = (mType === "movie" ? item.release_date : item.first_air_date) || "";
      const year = /^\d{4}/.test(dateStr) ? Number(dateStr.slice(0, 4)) : null;
      return {
        tmdbId: item.id,
        mediaType: mType,
        title: mType === "movie" ? item.title : item.name,
        year,
        releaseDate: dateStr || null,
        overview: item.overview || "",
        posterUrl: item.poster_path ? `${TMDB_IMG_POSTER}${item.poster_path}` : null,
        backdropUrl: item.backdrop_path ? `${TMDB_IMG_BACKDROP}${item.backdrop_path}` : null,
        rating: typeof item.vote_average === "number" && item.vote_count > 0
          ? Number(item.vote_average.toFixed(1))
          : null,
        voteCount: typeof item.vote_count === "number" ? item.vote_count : 0
      };
    });

  return sendJson(res, 200, { query: q, results }, "public, s-maxage=3600, stale-while-revalidate=86400");
}

async function handlePosters(query, res, authConfig) {
  const rawItems = String(query.items || "").trim();
  if (!rawItems) {
    return sendJson(res, 400, { error: "Missing 'items' parameter (e.g. movie:1726,tv:84958)." });
  }
  const tokens = rawItems.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 15);
  const pairs = [];
  for (const tok of tokens) {
    const [type, id] = tok.split(":");
    if (VALID_MEDIA_TYPES.has(type) && POSITIVE_INT_RE.test(id || "")) {
      pairs.push({ key: `${type}:${id}`, type, id });
    }
  }
  if (pairs.length === 0) {
    return sendJson(res, 400, { error: "No valid mediaType:id pairs supplied." });
  }

  const results = {};
  await Promise.all(
    pairs.map(async ({ key, type, id }) => {
      try {
        const data = await tmdbFetch(`/${type}/${id}`, { language: "en-US" }, authConfig);
        results[key] = {
          posterUrl: data.poster_path ? `${TMDB_IMG_POSTER}${data.poster_path}` : null,
          backdropUrl: data.backdrop_path ? `${TMDB_IMG_BACKDROP}${data.backdrop_path}` : null,
          rating: typeof data.vote_average === "number" && data.vote_count > 0
            ? Number(data.vote_average.toFixed(1))
            : null,
          voteCount: typeof data.vote_count === "number" ? data.vote_count : 0
        };
      } catch {
        results[key] = null;
      }
    })
  );

  return sendJson(res, 200, { results }, "public, s-maxage=604800, stale-while-revalidate=86400");
}

async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return sendJson(res, 405, { error: "Method not allowed. Use GET." });
  }

  const authConfig = getAuthConfig();
  if (!authConfig) {
    return sendJson(res, 503, { error: "TMDB credential is not configured on the server." });
  }

  const query = parseQuery(req);
  const action = String(query.action || "").toLowerCase();

  try {
    if (action === "details") return await handleDetails(query, res, authConfig);
    if (action === "search") return await handleSearch(query, res, authConfig);
    if (action === "posters") return await handlePosters(query, res, authConfig);
    return sendJson(res, 400, { error: "Invalid action. Expected 'details', 'search', or 'posters'." });
  } catch (err) {
    const status = err && typeof err.status === "number" ? err.status : 502;
    if (status === 429) {
      if (err.retryAfter) res.setHeader("Retry-After", err.retryAfter);
      return sendJson(res, 429, { error: "TMDB rate limit reached. Please retry shortly." });
    }
    if (status === 404) {
      return sendJson(res, 404, { error: "TMDB title not found." });
    }
    if (status === 401 || status === 403) {
      return sendJson(res, 502, { error: "TMDB authentication failed on the server." });
    }
    return sendJson(res, 502, { error: "Unable to reach TMDB right now." });
  }
}

module.exports = handler;
module.exports._internal = {
  normalizeDetails,
  normalizeProviders,
  pickTrailer,
  DEFAULT_REGION
};
