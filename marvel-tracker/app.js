/* =====================================================================
   MARVEL WATCHLIST — INTERACTIVE ENGINE
   Handles: Flip-book intro, ember canvas, Web Audio SFX, filtering,
   sorting (Release / Timeline / Phase), Arc Reactor HUD, Infinity Stones,
   Dossier modal, ratings/notes, custom entries, export/import, localStorage.
   ===================================================================== */

(() => {
  "use strict";

  const STORAGE_KEY = "marvel_watchlist_state_v1";
  const CUSTOM_KEY = "marvel_watchlist_custom_v1";
  const POSTER_CACHE_KEY = "marvel_poster_cache_v1";
  const LEGACY_PROGRESS_KEY = "marvel-tracker-progress-v1";
  const REACTOR_CIRCUMFERENCE = 2 * Math.PI * 82; // ~515.22
  const LEGACY_TITLES = [
    "Iron Man",
    "The Incredible Hulk",
    "Iron Man 2",
    "Thor",
    "Captain America: The First Avenger",
    "The Avengers",
    "Iron Man 3",
    "Thor: The Dark World",
    "Captain America: The Winter Soldier",
    "Guardians of the Galaxy",
    "Avengers: Age of Ultron",
    "Ant-Man",
    "Captain America: Civil War",
    "Doctor Strange",
    "Guardians of the Galaxy Vol. 2",
    "Spider-Man: Homecoming",
    "Thor: Ragnarok",
    "Black Panther",
    "Avengers: Infinity War",
    "Ant-Man and the Wasp",
    "Captain Marvel",
    "Avengers: Endgame",
    "Spider-Man: Far From Home",
    "Black Widow",
    "Shang-Chi and the Legend of the Ten Rings",
    "Eternals",
    "Spider-Man: No Way Home",
    "Doctor Strange in the Multiverse of Madness",
    "Thor: Love and Thunder",
    "Black Panther: Wakanda Forever",
    "Ant-Man and the Wasp: Quantumania",
    "Guardians of the Galaxy Vol. 3",
    "The Marvels",
    "Deadpool & Wolverine",
    "Captain America: Brave New World",
    "Thunderbolts*",
    "The Fantastic Four: First Steps",
    "Spider-Man: Brand New Day",
    "Avengers: Doomsday",
    "WandaVision",
    "The Falcon and the Winter Soldier",
    "Loki — Season 1",
    "What If...? (Season 1)",
    "Hawkeye",
    "Moon Knight",
    "Ms. Marvel",
    "She-Hulk: Attorney at Law",
    "Secret Invasion",
    "Loki — Season 2",
    "Echo",
    "Agatha All Along",
    "Your Friendly Neighborhood Spider-Man",
    "Daredevil: Born Again",
    "The Guardians of the Galaxy Holiday Special"
  ];
  const LEGACY_ID_TO_ITEM_ID = new Map(
    LEGACY_TITLES.map((title, index) => {
      const legacyId = index < 39 ? `m${index}` : `s${index - 39}`;
      const normalizedTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "");
      const item = window.MCU_CATALOG.find(
        (entry) => entry.title.toLowerCase().replace(/[^a-z0-9]/g, "") === normalizedTitle
      );
      if (!item) console.error(`Unable to map existing watch progress for "${title}".`);
      return [legacyId, item?.id];
    }).filter(([, itemId]) => itemId)
  );
  const ITEM_ID_TO_LEGACY_ID = new Map(
    [...LEGACY_ID_TO_ITEM_ID].map(([legacyId, itemId]) => [itemId, legacyId])
  );

  /* -------------------- Bespoke SVG Motifs -------------------- */
  const MOTIFS = {
    reactor: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3"><circle cx="50" cy="50" r="40"/><circle cx="50" cy="50" r="26" stroke-dasharray="10 6"/><polygon points="50,24 72,64 28,64" stroke-width="4"/><circle cx="50" cy="51" r="7" fill="currentColor"/></svg>`,
    shield: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4"><circle cx="50" cy="50" r="42"/><circle cx="50" cy="50" r="30"/><circle cx="50" cy="50" r="18"/><polygon points="50,33 54,46 68,46 57,54 61,67 50,59 39,67 43,54 32,46 46,46" fill="currentColor"/></svg>`,
    mjolnir: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4"><rect x="18" y="18" width="64" height="34" rx="4"/><line x1="50" y1="52" x2="50" y2="88" stroke-width="8"/><path d="M22 30 L12 42 L26 42 L18 56" stroke-width="2.5"/></svg>`,
    avengers: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="38"/><path d="M30 82 L54 14 L68 14 L68 78 M36 58 L78 58"/><polygon points="78,58 64,49 64,67" fill="currentColor"/></svg>`,
    cosmos: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="50" cy="50" r="14" fill="currentColor"/><ellipse cx="50" cy="50" rx="44" ry="15" transform="rotate(-24 50 50)"/><ellipse cx="50" cy="50" rx="44" ry="15" transform="rotate(24 50 50)"/><circle cx="20" cy="30" r="3" fill="currentColor"/><circle cx="82" cy="68" r="3" fill="currentColor"/></svg>`,
    web: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2"><line x1="50" y1="0" x2="50" y2="100"/><line x1="0" y1="50" x2="100" y2="50"/><line x1="12" y1="12" x2="88" y2="88"/><line x1="88" y1="12" x2="12" y2="88"/><circle cx="50" cy="50" r="14"/><circle cx="50" cy="50" r="28"/><circle cx="50" cy="50" r="42"/></svg>`,
    mystic: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="50" cy="50" r="42"/><rect x="24" y="24" width="52" height="52"/><rect x="24" y="24" width="52" height="52" transform="rotate(45 50 50)"/><circle cx="50" cy="50" r="14"/></svg>`,
    infinity: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4"><path d="M50 10 L82 50 L50 90 L18 50 Z"/><circle cx="50" cy="34" r="5" fill="currentColor"/><circle cx="50" cy="66" r="5" fill="currentColor"/><circle cx="34" cy="50" r="5" fill="currentColor"/><circle cx="66" cy="50" r="5" fill="currentColor"/><circle cx="50" cy="50" r="6" fill="currentColor"/></svg>`,
    quantum: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="50,8 88,30 88,70 50,92 12,70 12,30"/><polygon points="50,24 72,37 72,63 50,76 28,63 28,37"/><circle cx="50" cy="50" r="8" fill="currentColor"/></svg>`,
    gamma: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="40"/><path d="M50 50 L26 20 A40 40 0 0 1 74 20 Z" fill="currentColor" opacity="0.6"/><path d="M50 50 L88 56 A40 40 0 0 1 56 88 Z" fill="currentColor" opacity="0.6"/><circle cx="50" cy="50" r="11" fill="#090a10"/></svg>`,
    panther: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="4"><polygon points="50,10 80,35 72,82 50,94 28,82 20,35"/><path d="M28 52 L42 62 M72 52 L58 62 M34 70 L50 78 L66 70" stroke-width="3.5"/></svg>`,
    star: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3.5"><polygon points="50,8 61,38 92,38 66,57 76,88 50,69 24,88 34,57 8,38 39,38" fill="currentColor" opacity="0.35"/><polygon points="50,16 59,40 84,40 63,55 71,80 50,65 29,80 37,55 16,40 41,40"/></svg>`,
    claws: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"><line x1="28" y1="16" x2="18" y2="86"/><line x1="50" y1="10" x2="46" y2="90"/><line x1="72" y1="16" x2="78" y2="86"/></svg>`,
    four: `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="5"><circle cx="50" cy="50" r="40"/><path d="M58 76 L58 26 L30 58 L68 58" stroke-width="8" stroke-linejoin="round"/></svg>`
  };

  /* -------------------- State -------------------- */
  let userState = loadJSON(STORAGE_KEY, {});
  let customEntries = loadJSON(CUSTOM_KEY, []);
  let posterCache = loadJSON(POSTER_CACHE_KEY, {});
  let legacyProgress = loadJSON(LEGACY_PROGRESS_KEY, {});
  let viewOrder = "release"; // release | timeline | phase
  let filters = { search: "", saga: "all", phase: "all", type: "all", status: "all" };
  let currentDossierId = null;
  let visibleListIds = [];
  let activeStoneKey = "space";
  let lastProgressPct = 0;
  let sfxEnabled = false;
  let audioCtx = null;
  let introTimerHandles = [];

  const H = window.MarvelHardening;
  const REGION_KEY = "marvel-tracker-region-v1";
  const TMDB_CACHE_KEY = "marvel_tmdb_cache_v1";
  const TMDB_POSTER_META_KEY = "marvel_tmdb_poster_meta_v1";
  const TMDB_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
  let selectedRegion = H.normalizeRegion(localStorage.getItem(REGION_KEY) || "NP");

  // Prune expired or malformed TMDB cache entries on initialization
  const prunedDetails = H.pruneExpiredCache(loadJSON(TMDB_CACHE_KEY, {}), TMDB_CACHE_TTL_MS);
  let tmdbDetailsCache = prunedDetails.cache;
  if (prunedDetails.removedCount > 0) {
    try { localStorage.setItem(TMDB_CACHE_KEY, JSON.stringify(tmdbDetailsCache)); } catch {}
  }

  const prunedMeta = H.pruneExpiredCache(loadJSON(TMDB_POSTER_META_KEY, {}), TMDB_CACHE_TTL_MS);
  let tmdbPosterMeta = prunedMeta.cache;
  if (prunedMeta.removedCount > 0) {
    try { localStorage.setItem(TMDB_POSTER_META_KEY, JSON.stringify(tmdbPosterMeta)); } catch {}
  }

  // Sanitize any previously stored custom entries on load as defense-in-depth
  customEntries = Array.isArray(customEntries)
    ? customEntries.map((raw, idx) => H.sanitizeCustomEntry(raw, idx)).filter(Boolean)
    : [];

  const tmdbInFlight = new Map();
  let tmdbProxyAvailable = window.location.protocol !== "file:";
  let pendingCustomTmdb = null;

  function getTmdbMapping(item) {
    if (!item) return null;
    if (item.tmdbId && (item.mediaType === "movie" || item.mediaType === "tv")) {
      return { tmdbId: item.tmdbId, mediaType: item.mediaType };
    }
    const map = window.MCU_TMDB_MAP || {};
    return map[item.id] || null;
  }

  function getCachedTmdbDetails(mapping, region = selectedRegion) {
    if (!mapping) return null;
    const r = H.normalizeRegion(region);
    const key = `${mapping.mediaType}:${mapping.tmdbId}:${r}`;
    const entry = tmdbDetailsCache[key];
    if (!entry || !entry.data || !entry.ts) return null;
    if (Date.now() - entry.ts > TMDB_CACHE_TTL_MS) {
      delete tmdbDetailsCache[key];
      return null;
    }
    return entry.data;
  }

  function saveTmdbDetails(mapping, data, region = selectedRegion) {
    const r = H.normalizeRegion(region);
    const key = `${mapping.mediaType}:${mapping.tmdbId}:${r}`;
    tmdbDetailsCache[key] = { ts: Date.now(), data };
    try {
      localStorage.setItem(TMDB_CACHE_KEY, JSON.stringify(tmdbDetailsCache));
    } catch {
      /* ignore storage quota */
    }
  }

  async function fetchTmdbDetails(item, region = selectedRegion) {
    const r = H.normalizeRegion(region);
    const mapping = getTmdbMapping(item);
    if (!mapping || !tmdbProxyAvailable) return null;
    const cached = getCachedTmdbDetails(mapping, r);
    if (cached) return cached;
    const key = `${mapping.mediaType}:${mapping.tmdbId}:${r}`;
    if (tmdbInFlight.has(key)) return tmdbInFlight.get(key);

    const promise = (async () => {
      try {
        const url = `/api/tmdb?action=details&type=${encodeURIComponent(mapping.mediaType)}&id=${encodeURIComponent(mapping.tmdbId)}&region=${encodeURIComponent(r)}`;
        const res = await fetch(url);
        if (res.status === 503) {
          tmdbProxyAvailable = false;
          return null;
        }
        if (!res.ok) return null;
        const data = await res.json();
        saveTmdbDetails(mapping, data, r);
        if (data.posterUrl && H.isSafeHttpsUrl(data.posterUrl)) {
          posterCache[item.id] = data.posterUrl;
          localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache));
        }
        if (data.rating !== null) {
          tmdbPosterMeta[item.id] = { rating: data.rating, voteCount: data.voteCount || 0, ts: Date.now() };
          localStorage.setItem(TMDB_POSTER_META_KEY, JSON.stringify(tmdbPosterMeta));
        }
        return data;
      } catch {
        return null;
      } finally {
        tmdbInFlight.delete(key);
      }
    })();

    tmdbInFlight.set(key, promise);
    return promise;
  }

  function formatVotes(n) {
    if (!n || n <= 0) return "";
    if (n >= 1000) return `${(n / 1000).toFixed(1)}k votes`;
    return `${n} votes`;
  }

  function getPosterUrl(id) {
    const custom = customEntries.find((c) => c.id === id);
    if (custom && custom.posterUrl && H.isSafeHttpsUrl(custom.posterUrl)) return custom.posterUrl;
    const cached = posterCache[id];
    if (cached && H.isSafeHttpsUrl(cached)) return cached;
    const direct = window.MCU_DIRECT_POSTERS && window.MCU_DIRECT_POSTERS[id];
    return direct && H.isSafeHttpsUrl(direct) ? direct : null;
  }

  const TMDB_NEG_CACHE_KEY = "marvel_tmdb_neg_cache_v1";
  const TMDB_NEG_TTL_MS = 60 * 60 * 1000; // 1 hour negative lookup cache
  const prunedNeg = H.pruneExpiredCache(loadJSON(TMDB_NEG_CACHE_KEY, {}), TMDB_NEG_TTL_MS);
  let tmdbNegCache = prunedNeg.cache;
  let negChanged = prunedNeg.removedCount > 0;

  // Targeted invalidation for the previously invalid Far From Home ID (429619) only
  if (tmdbNegCache["movie:429619"]) {
    delete tmdbNegCache["movie:429619"];
    negChanged = true;
  }
  if (negChanged) {
    try { localStorage.setItem(TMDB_NEG_CACHE_KEY, JSON.stringify(tmdbNegCache)); } catch {}
  }

  // If Captain Marvel previously cached Far From Home's poster (due to swapped 429617), refresh only those two titles
  if (typeof posterCache["captain-marvel"] === "string" && posterCache["captain-marvel"].includes("4q2NNj4S5dG2RLF9CpXsej7yXl")) {
    delete posterCache["captain-marvel"];
    delete tmdbPosterMeta["captain-marvel"];
    delete posterCache["far-from-home"];
    delete tmdbPosterMeta["far-from-home"];
    try {
      localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache));
      localStorage.setItem(TMDB_POSTER_META_KEY, JSON.stringify(tmdbPosterMeta));
    } catch {}
  }

  /* Batch TMDB posters via controlled parallel requests (concurrency=2), persist once */
  async function fetchTmdbPostersBatch() {
    if (!tmdbProxyAvailable) return;
    const now = Date.now();
    const candidates = getCatalog().filter((item) => {
      const mapping = getTmdbMapping(item);
      if (!mapping) return false;
      const meta = tmdbPosterMeta[item.id];
      const fresh = meta && now - meta.ts < TMDB_CACHE_TTL_MS && Boolean(posterCache[item.id]);
      if (fresh) return false;
      const negKey = `${mapping.mediaType}:${mapping.tmdbId}`;
      const neg = tmdbNegCache[negKey];
      if (neg && now - neg.ts < TMDB_NEG_TTL_MS) return false;
      return true;
    });
    if (candidates.length === 0) return;

    const batchSize = 15;
    const batches = [];
    for (let i = 0; i < candidates.length; i += batchSize) {
      const batch = candidates.slice(i, i + batchSize);
      const tokenToIds = new Map();
      const itemsParam = batch
        .map((item) => {
          const m = getTmdbMapping(item);
          const tok = `${m.mediaType}:${m.tmdbId}`;
          if (!tokenToIds.has(tok)) tokenToIds.set(tok, []);
          tokenToIds.get(tok).push(item.id);
          return tok;
        })
        .filter((tok, idx, arr) => arr.indexOf(tok) === idx)
        .join(",");
      batches.push({ tokenToIds, itemsParam });
    }

    let updatedPoster = false;
    let updatedMeta = false;
    let updatedNeg = false;

    const concurrency = 2;
    let nextIdx = 0;

    async function runWorker() {
      while (nextIdx < batches.length && tmdbProxyAvailable) {
        const current = batches[nextIdx++];
        try {
          const res = await fetch(`/api/tmdb?action=posters&items=${encodeURIComponent(current.itemsParam)}`);
          if (res.status === 503) {
            tmdbProxyAvailable = false;
            return;
          }
          if (!res.ok) continue;
          const payload = await res.json();
          const results = payload?.results || {};
          for (const [tok, info] of Object.entries(results)) {
            if (!info) {
              tmdbNegCache[tok] = { ts: now };
              updatedNeg = true;
              continue;
            }
            const ids = current.tokenToIds.get(tok) || [];
            for (const id of ids) {
              if (info.posterUrl && H.isSafeHttpsUrl(info.posterUrl)) {
                posterCache[id] = info.posterUrl;
                applyPosterToDOM(id, info.posterUrl);
                updatedPoster = true;
              }
              if (info.rating !== null) {
                tmdbPosterMeta[id] = { rating: info.rating, voteCount: info.voteCount || 0, ts: now };
                updatedMeta = true;
              }
            }
          }
        } catch {
          return;
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(concurrency, batches.length) }, () => runWorker())
    );

    // Persist caches once after all parallel batches settle
    try {
      if (updatedPoster) localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache));
      if (updatedMeta) localStorage.setItem(TMDB_POSTER_META_KEY, JSON.stringify(tmdbPosterMeta));
      if (updatedNeg) localStorage.setItem(TMDB_NEG_CACHE_KEY, JSON.stringify(tmdbNegCache));
    } catch {
      /* ignore storage quota */
    }
  }

  /* Batched Wikipedia pageimages API poster loader (CORS-friendly fallback) */
  async function fetchMissingPosters() {
    await fetchTmdbPostersBatch();
    const wikiMap = window.MCU_WIKI_TITLES || {};
    const missing = getCatalog().filter((item) => !getPosterUrl(item.id) && (wikiMap[item.id] || item.title));
    if (missing.length === 0) return;

    const batchSize = 20;
    for (let i = 0; i < missing.length; i += batchSize) {
      const batch = missing.slice(i, i + batchSize);
      const titleToIds = new Map();
      const titlesParam = batch
        .map((item) => {
          const wt = wikiMap[item.id] || item.title;
          if (!titleToIds.has(wt)) titleToIds.set(wt, []);
          titleToIds.get(wt).push(item.id);
          return wt;
        })
        .join("|");

      try {
        const url =
          `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(titlesParam)}` +
          `&prop=pageimages&pithumbsize=500&format=json&origin=*&redirects=1`;
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const pages = data?.query?.pages || {};
        const normalized = data?.query?.normalized || [];
        const redirects = data?.query?.redirects || [];

        const resolveOriginal = (pageTitle) => {
          let t = pageTitle;
          const revRedir = redirects.find((r) => r.to === t);
          if (revRedir) t = revRedir.from;
          const revNorm = normalized.find((n) => n.to === t);
          if (revNorm) t = revNorm.from;
          return t;
        };

        let updated = false;
        for (const page of Object.values(pages)) {
          const thumb = page?.thumbnail?.source;
          if (!thumb) continue;
          const directIds = titleToIds.get(page.title) || [];
          const origIds = titleToIds.get(resolveOriginal(page.title)) || [];
          const ids = [...new Set([...directIds, ...origIds])];
          for (const id of ids) {
            if (!posterCache[id]) {
              posterCache[id] = thumb;
              applyPosterToDOM(id, thumb);
              updated = true;
            }
          }
        }
        if (updated) {
          localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache));
        }
      } catch {
        /* Stay gracefully on steelbook fallback when offline */
      }
    }
  }

  function wirePosterImage(img, posterEl) {
    if (!img || !posterEl || img.dataset.wired === "1") return;
    img.dataset.wired = "1";
    const markLoaded = () => {
      img.classList.add("loaded");
      posterEl.classList.add("has-poster");
    };
    const markFailed = () => {
      posterEl.classList.remove("has-poster");
      img.remove();
    };
    img.addEventListener("load", markLoaded);
    img.addEventListener("error", markFailed);
    // Immediately reveal cached/already-decoded images that won't re-fire load
    if (img.complete && img.naturalWidth > 0) {
      markLoaded();
    }
  }

  function bindPosterImages(root) {
    if (!root || typeof root.querySelectorAll !== "function") return;
    root.querySelectorAll(".card-poster-img").forEach((img) => {
      wirePosterImage(img, img.parentElement);
    });
  }

  function applyPosterToDOM(id, url) {
    if (!url || !H.isSafeHttpsUrl(url)) return;
    document.querySelectorAll(`.mcu-card[data-id="${CSS.escape(id)}"] .card-poster`).forEach((posterEl) => {
      let img = posterEl.querySelector(".card-poster-img");
      if (!img) {
        img = document.createElement("img");
        img.className = "card-poster-img";
        img.loading = "lazy";
        img.alt = "";
        wirePosterImage(img, posterEl);
        posterEl.insertBefore(img, posterEl.firstChild);
      } else {
        wirePosterImage(img, posterEl);
      }
      if (img.getAttribute("src") !== url) {
        img.src = url;
      } else if (img.complete && img.naturalWidth > 0) {
        img.classList.add("loaded");
        posterEl.classList.add("has-poster");
      }
    });
    if (currentDossierId === id) {
      const wrap = document.getElementById("dossierPosterWrap");
      const dImg = document.getElementById("dossierPosterImg");
      if (wrap && dImg) {
        dImg.onerror = () => { wrap.hidden = true; };
        dImg.src = url;
        wrap.hidden = false;
      }
    }
  }

  /* -------------------- Helpers -------------------- */
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
  }

  function applyLegacyProgress(progress, replace = false) {
    const validProgress = Object.fromEntries(
      Object.entries(progress && typeof progress === "object" ? progress : {}).filter(
        ([id, watched]) => LEGACY_ID_TO_ITEM_ID.has(id) && typeof watched === "boolean"
      )
    );
    if (replace) {
      for (const itemId of LEGACY_ID_TO_ITEM_ID.values()) {
        getEntryState(itemId).watched = false;
      }
    }
    for (const [legacyId, watched] of Object.entries(validProgress)) {
      getEntryState(LEGACY_ID_TO_ITEM_ID.get(legacyId)).watched = watched;
    }
    legacyProgress = validProgress;
    localStorage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify(legacyProgress));
    saveState();
  }

  function saveCustom() {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(customEntries));
  }

  function getCatalog() {
    return [...window.MCU_CATALOG, ...customEntries];
  }

  function getEntryState(id) {
    if (!userState[id]) {
      userState[id] = { watched: false, priority: false, rating: 0, notes: "" };
    }
    return userState[id];
  }

  function formatRuntime(mins) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* -------------------- Optional Web Audio SFX -------------------- */
  function playSfx(type = "tick") {
    if (!sfxEnabled) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === "watch") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (type === "portal") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.45);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.start(now);
        osc.stop(now + 0.5);
      } else {
        osc.type = "sine";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(340, now + 0.05);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } catch {
      /* ignore audio errors */
    }
  }

  /* -------------------- Toast Notifications -------------------- */
  function showToast(kicker, msg, tone = "red") {
    const stack = document.getElementById("toastStack");
    const el = document.createElement("div");
    el.className = `toast ${tone}`;
    el.innerHTML = `<div class="toast-kicker">${escapeHtml(kicker)}</div><div class="toast-msg">${escapeHtml(msg)}</div>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.transition = "opacity 0.25s ease, transform 0.25s ease";
      el.style.opacity = "0";
      el.style.transform = "translateX(24px)";
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  /* =====================================================================
     CINEMATIC MARVEL FLIP-BOOK INTRO
     ===================================================================== */
  const introOverlay = document.getElementById("introOverlay");
  const introWords = Array.from(document.querySelectorAll(".intro-word"));
  const introFlashBg = document.getElementById("introFlashBg");
  const introLogoStage = document.getElementById("introLogoStage");

  function clearIntroTimers() {
    introTimerHandles.forEach((t) => clearTimeout(t));
    introTimerHandles = [];
  }

  function finishIntro() {
    clearIntroTimers();
    introOverlay.classList.add("hidden");
    document.body.classList.remove("no-scroll");
  }

  function playIntro() {
    clearIntroTimers();
    introOverlay.classList.remove("hidden");
    introLogoStage.classList.remove("show");
    introWords.forEach((w) => w.classList.remove("active"));
    document.body.classList.add("no-scroll");

    const stepMs = 220;
    introWords.forEach((word, idx) => {
      const t = setTimeout(() => {
        introWords.forEach((w) => w.classList.remove("active"));
        word.classList.add("active");
        const color = word.dataset.color || "#ED1D24";
        introFlashBg.style.background = `radial-gradient(circle at center, ${color}55, #050508 68%)`;
      }, idx * stepMs);
      introTimerHandles.push(t);
    });

    const revealAt = introWords.length * stepMs + 60;
    introTimerHandles.push(setTimeout(() => {
      introWords.forEach((w) => w.classList.remove("active"));
      introFlashBg.style.background = "radial-gradient(circle at center, rgba(237,29,36,0.52), #040406 66%)";
      introLogoStage.classList.add("show");
    }, revealAt));

    introTimerHandles.push(setTimeout(finishIntro, revealAt + 1650));
  }

  document.getElementById("skipIntroBtn").addEventListener("click", finishIntro);
  document.getElementById("replayIntroBtn").addEventListener("click", () => {
    playSfx("portal");
    playIntro();
  });

  let activePage = "home";
  let trackerInitialized = false;
  let emberCtrl = null;
  let supernovaCtrl = null;

  /* =====================================================================
     AMBIENT EMBER PARTICLE CANVAS (FPS-capped: 30 desktop / 24 mobile)
     ===================================================================== */
  function initEmberCanvas() {
    const canvas = document.getElementById("emberCanvas");
    if (!canvas) return { pause() {}, resume() {} };
    const ctx = canvas.getContext("2d", { alpha: true });
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    const count = isMobile ? 16 : 40;
    const frameIntervalMs = isMobile ? 1000 / 24 : 1000 / 30;
    let w, h, particles;
    let rafId = null;
    let paused = false;
    let lastDrawTime = 0;
    let resizeTimer = null;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function spawn() {
      const colors = ["rgba(237,29,36,", "rgba(240,180,41,", "rgba(255,107,53,", "rgba(255,255,255,"];
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 2 + 0.5,
        vy: -(Math.random() * 0.45 + 0.14),
        vx: (Math.random() - 0.5) * 0.25,
        alpha: Math.random() * 0.6 + 0.15,
        color: colors[Math.floor(Math.random() * colors.length)]
      };
    }

    resize();
    particles = Array.from({ length: count }, spawn);
    window.addEventListener("resize", () => {
      if (paused) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    }, { passive: true });

    function tick(now) {
      if (paused || document.hidden) {
        rafId = null;
        return;
      }
      if (now - lastDrawTime >= frameIntervalMs) {
        const dtScale = lastDrawTime ? Math.min(2.5, (now - lastDrawTime) / 16.67) : 1;
        lastDrawTime = now;
        ctx.clearRect(0, 0, w, h);
        for (const p of particles) {
          p.x += p.vx * dtScale;
          p.y += p.vy * dtScale;
          if (p.y < -10) {
            p.y = h + 10;
            p.x = Math.random() * w;
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `${p.color}${p.alpha})`;
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(tick);
    }

    function pause() {
      paused = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function resume() {
      paused = false;
      resize();
      if (!document.hidden && rafId === null) {
        lastDrawTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !paused && rafId === null) {
        lastDrawTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    });

    rafId = requestAnimationFrame(tick);
    return { pause, resume };
  }

  /* =====================================================================
     HUD STATS, ARC REACTOR & INFINITY STONES
     ===================================================================== */
  function updateDashboard() {
    const catalog = getCatalog();
    const total = catalog.length;
    let watchedCount = 0;
    let priorityCount = 0;
    let loggedRuntime = 0;
    let moviesTotal = 0, moviesWatched = 0;
    let seriesTotal = 0, seriesWatched = 0;

    for (const item of catalog) {
      const st = getEntryState(item.id);
      if (item.type === "series" || item.type === "special") {
        seriesTotal++;
        if (st.watched) seriesWatched++;
      } else {
        moviesTotal++;
        if (st.watched) moviesWatched++;
      }
      if (st.watched) {
        watchedCount++;
        loggedRuntime += Number(item.runtime) || 0;
      }
      if (st.priority && !st.watched) priorityCount++;
    }

    const pct = total > 0 ? Math.round((watchedCount / total) * 100) : 0;
    lastProgressPct = pct;

    // Arc Reactor ring
    const ring = document.getElementById("reactorProgressCircle");
    const offset = REACTOR_CIRCUMFERENCE * (1 - pct / 100);
    ring.style.strokeDashoffset = String(offset);

    document.getElementById("heroPercent").textContent = `${pct}%`;
    document.getElementById("heroCount").textContent = `${watchedCount} / ${total} LOGGED`;
    document.getElementById("statRuntime").textContent = formatRuntime(loggedRuntime);
    document.getElementById("statPriority").textContent = String(priorityCount);
    document.getElementById("statMovies").textContent = `${moviesWatched}/${moviesTotal}`;
    document.getElementById("statSeries").textContent = `${seriesWatched}/${seriesTotal}`;

    // Infinity Stones (both Hero mini-row AND Dedicated Gauntlet Showcase)
    let unlocked = 0;
    document.querySelectorAll(".stone-pip").forEach((pip) => {
      const thresh = Number(pip.dataset.threshold);
      const isUnlocked = pct >= thresh;
      pip.classList.toggle("unlocked", isUnlocked);
      if (isUnlocked) unlocked++;
    });
    document.getElementById("stonesUnlockedCount").textContent = `${unlocked} / 6`;

    const chargeEl = document.getElementById("gauntletChargeText");
    if (chargeEl) chargeEl.textContent = `${unlocked} / 6 STONES`;

    const stonesData = window.INFINITY_STONES || {};
    document.querySelectorAll(".gauntlet-stone-btn").forEach((btn) => {
      const key = btn.dataset.stone;
      const info = stonesData[key];
      const isUnlocked = info ? pct >= info.threshold : false;
      btn.classList.toggle("unlocked", isUnlocked);
      const badge = btn.querySelector(`[data-state-for="${key}"]`);
      if (badge) badge.textContent = isUnlocked ? "CONTAINED" : "DORMANT";
    });
    selectGauntletStone(activeStoneKey, false);

    // Next Up Mission (respects Release or Timeline order)
    const sorted = [...catalog].sort((a, b) =>
      viewOrder === "timeline"
        ? a.timelineOrder - b.timelineOrder
        : a.releaseOrder - b.releaseOrder
    );
    const nextItem = sorted.find((i) => !getEntryState(i.id).watched);
    const nextTitleEl = document.getElementById("nextUpTitle");
    const nextMetaEl = document.getElementById("nextUpMeta");
    const nextStrip = document.getElementById("nextUpCard");

    if (nextItem) {
      nextTitleEl.textContent = nextItem.title;
      nextMetaEl.textContent = `Phase ${nextItem.phase} · ${nextItem.year} · ${formatRuntime(nextItem.runtime)}`;
      nextStrip.dataset.targetId = nextItem.id;
    } else {
      nextTitleEl.textContent = "ALL MISSIONS COMPLETE!";
      nextMetaEl.textContent = "You saved the entire multiverse. Excelsior!";
      nextStrip.dataset.targetId = sorted[0]?.id || "";
    }
  }

  /* =====================================================================
     FILTER, SORT & RENDER CARDS
     ===================================================================== */
  function getFilteredAndSorted() {
    const q = filters.search.trim().toLowerCase();
    let list = getCatalog().filter((item) => {
      const st = getEntryState(item.id);
      if (filters.saga !== "all" && item.saga !== filters.saga) return false;
      if (filters.phase !== "all" && String(item.phase) !== filters.phase) return false;
      if (filters.type === "series") {
        if (item.type !== "series" && item.type !== "special") return false;
      } else if (filters.type !== "all" && item.type !== filters.type) {
        return false;
      }
      if (filters.status === "watched" && !st.watched) return false;
      if (filters.status === "unwatched" && st.watched) return false;
      if (filters.status === "priority" && !st.priority) return false;
      if (q) {
        const hay = `${item.title} ${item.heroes} ${item.director} ${item.year} phase ${item.phase} ${item.tagline}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (viewOrder === "timeline") {
      list.sort((a, b) => a.timelineOrder - b.timelineOrder);
    } else if (viewOrder === "phase") {
      list.sort((a, b) => a.phase - b.phase || a.releaseOrder - b.releaseOrder);
    } else {
      list.sort((a, b) => a.releaseOrder - b.releaseOrder);
    }
    return list;
  }

  function getEpisodeInfo(item) {
    return (window.MCU_EPISODES && window.MCU_EPISODES[item.id]) || (item.episodes ? { episodes: item.episodes, epRuntime: item.epRuntime } : null);
  }

  function getWhyWatch(item) {
    return item.whyWatch || (window.MCU_WHY_WATCH && window.MCU_WHY_WATCH[item.id]) || "";
  }

  function createCardHTML(item, idx) {
    const st = getEntryState(item.id);
    const motif = MOTIFS[item.motif] || MOTIFS.avengers;
    const posterUrl = getPosterUrl(item.id);
    const epInfo = getEpisodeInfo(item);
    const whyWatch = getWhyWatch(item);
    const typeLabel = item.type === "special" ? "SPECIAL" : item.type === "series" ? "SERIES" : "MOVIE";
    const metaDuration = epInfo
      ? `${epInfo.episodes} EP${epInfo.episodes > 1 ? "S" : ""} · ~${epInfo.epRuntime}m`
      : formatRuntime(item.runtime);
    const orderLabel =
      viewOrder === "timeline"
        ? `T#${Math.floor(item.timelineOrder)}`
        : `#${String(Math.floor(item.releaseOrder)).padStart(2, "0")}`;

    return `
      <article
        class="mcu-card ${st.watched ? "watched" : ""} ${st.priority && !st.watched ? "priority" : ""}"
        data-id="${escapeHtml(item.id)}"
        style="--card-a:${escapeHtml(item.colorA)}; --card-b:${escapeHtml(item.colorB)}; --card-accent:${escapeHtml(item.colorA)}; --i:${idx % 12}"
        tabindex="0"
        role="button"
        aria-label="${escapeHtml(item.title)} dossier"
      >
        <div class="card-poster">
          ${
            posterUrl
              ? `<img class="card-poster-img" src="${escapeHtml(posterUrl)}" alt="${escapeHtml(item.title)} poster" loading="lazy" />`
              : ""
          }
          <div class="card-poster-scrim"></div>
          <div class="card-motif">${motif}</div>
          <div class="poster-top">
            <span class="order-tag">${orderLabel}</span>
            <span class="type-pill ${escapeHtml(item.type)}">${typeLabel}</span>
          </div>
          <div class="poster-bottom">
            <span class="phase-chip">PHASE ${escapeHtml(item.phase)} · ${escapeHtml(item.year)}</span>
            ${st.watched ? `<span class="watched-stamp">WATCHED</span>` : ""}
          </div>
        </div>

        <div class="card-body">
          <h3 class="card-title">${escapeHtml(item.title)}</h3>
          <div class="card-meta">
            <span>${metaDuration}</span>
            <span class="meta-dot">•</span>
            <span class="meta-score">★ ${st.rating > 0 ? `${st.rating}/5 YOU` : (tmdbPosterMeta[item.id]?.rating ? escapeHtml(tmdbPosterMeta[item.id].rating) : escapeHtml(item.score || "TBD"))}</span>
          </div>
          ${
            whyWatch
              ? `<p class="why-watch-badge">${escapeHtml(whyWatch)}</p>`
              : `<p class="card-tagline">${escapeHtml(item.tagline || item.synopsis)}</p>`
          }

          <div class="card-actions">
            <button
              class="card-btn-watch ${st.watched ? "is-watched" : ""}"
              data-action="toggle-watch"
              data-id="${escapeHtml(item.id)}"
              type="button"
            >
              ${st.watched ? "✓ LOGGED" : "+ MARK WATCHED"}
            </button>
            <button
              class="card-btn-star ${st.priority ? "is-priority" : ""}"
              data-action="toggle-priority"
              data-id="${escapeHtml(item.id)}"
              type="button"
              title="${st.priority ? "Remove from Up Next" : "Add to Up Next"}"
              aria-label="Toggle priority"
            >
              ${st.priority ? "★" : "☆"}
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderWatchlist(animate = false) {
    const container = document.getElementById("watchlistContainer");
    const emptyState = document.getElementById("emptyState");
    const resultsCount = document.getElementById("resultsCount");
    const resetBtn = document.getElementById("resetFiltersBtn");

    const list = getFilteredAndSorted();
    visibleListIds = list.map((i) => i.id);

    const hasFilters =
      filters.search !== "" ||
      filters.saga !== "all" ||
      filters.phase !== "all" ||
      filters.type !== "all" ||
      filters.status !== "all";

    resetBtn.hidden = !hasFilters;
    resultsCount.textContent = `Showing ${list.length} of ${getCatalog().length} entries (${viewOrder.toUpperCase()} ORDER)`;

    if (list.length === 0) {
      container.innerHTML = "";
      emptyState.hidden = false;
      updateDashboard();
      return;
    }

    emptyState.hidden = true;
    const gridClass = animate ? "cards-grid" : "cards-grid no-card-anim";

    if (viewOrder === "phase") {
      const grouped = new Map();
      for (const item of list) {
        if (!grouped.has(item.phase)) grouped.set(item.phase, []);
        grouped.get(item.phase).push(item);
      }
      let html = "";
      for (const [phase, items] of grouped.entries()) {
        const info = window.PHASE_INFO[phase] || { name: `PHASE ${phase}`, subtitle: "CANON", color: "#ED1D24" };
        const done = items.filter((i) => getEntryState(i.id).watched).length;
        html += `
          <div class="phase-group" data-phase="${escapeHtml(phase)}">
            <div class="phase-banner" style="--phase-color:${info.color}">
              <div class="phase-banner-left">
                <span class="phase-banner-num">${info.name}</span>
                <span class="phase-banner-sub">${info.subtitle}</span>
              </div>
              <span class="phase-banner-progress" data-phase-progress="${escapeHtml(phase)}">${done} / ${items.length} COMPLETED</span>
            </div>
            <div class="${gridClass}">
              ${items.map((it, idx) => createCardHTML(it, idx)).join("")}
            </div>
          </div>
        `;
      }
      container.innerHTML = html;
    } else {
      container.innerHTML = `<div class="${gridClass}">${list.map((it, idx) => createCardHTML(it, idx)).join("")}</div>`;
    }

    bindPosterImages(container);
    updateDashboard();
  }

  /* Targeted single-card DOM update (avoids rebuilding all 55 cards on toggle) */
  function updateCardDOM(id) {
    const card = document.querySelector(`.mcu-card[data-id="${CSS.escape(id)}"]`);
    if (!card) return false;
    const st = getEntryState(id);
    card.classList.toggle("watched", Boolean(st.watched));
    card.classList.toggle("priority", Boolean(st.priority && !st.watched));

    const posterBottom = card.querySelector(".poster-bottom");
    if (posterBottom) {
      let stamp = posterBottom.querySelector(".watched-stamp");
      if (st.watched && !stamp) {
        stamp = document.createElement("span");
        stamp.className = "watched-stamp";
        stamp.textContent = "WATCHED";
        posterBottom.appendChild(stamp);
      } else if (!st.watched && stamp) {
        stamp.remove();
      }
    }

    const watchBtn = card.querySelector(".card-btn-watch");
    if (watchBtn) {
      watchBtn.classList.toggle("is-watched", Boolean(st.watched));
      watchBtn.textContent = st.watched ? "✓ LOGGED" : "+ MARK WATCHED";
    }

    const starBtn = card.querySelector(".card-btn-star");
    if (starBtn) {
      starBtn.classList.toggle("is-priority", Boolean(st.priority));
      starBtn.textContent = st.priority ? "★" : "☆";
      starBtn.title = st.priority ? "Remove from Up Next" : "Add to Up Next";
    }

    // Update phase banner counter if in phase view
    if (viewOrder === "phase") {
      const item = getCatalog().find((i) => i.id === id);
      if (item) {
        const badge = document.querySelector(`[data-phase-progress="${CSS.escape(String(item.phase))}"]`);
        if (badge) {
          const list = getFilteredAndSorted().filter((i) => i.phase === item.phase);
          const done = list.filter((i) => getEntryState(i.id).watched).length;
          badge.textContent = `${done} / ${list.length} COMPLETED`;
        }
      }
    }

    updateDashboard();
    return true;
  }

  /* -------------------- Actions -------------------- */
  function toggleWatched(id, cardEl = null) {
    const st = getEntryState(id);
    const item = getCatalog().find((i) => i.id === id);
    st.watched = !st.watched;
    saveState();
    const legacyId = ITEM_ID_TO_LEGACY_ID.get(id);
    if (legacyId) {
      legacyProgress[legacyId] = st.watched;
      localStorage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify(legacyProgress));
      window.dispatchEvent(new CustomEvent("marvel-watchlist-progress-change", {
        detail: { id: legacyId, value: st.watched }
      }));
    }
    playSfx("watch");

    if (cardEl) {
      cardEl.classList.add("snap-pulse");
      setTimeout(() => cardEl.classList.remove("snap-pulse"), 460);
    }

    // Fast targeted update when card remains visible under active status filter
    const needsRefilter = filters.status === "watched" || filters.status === "unwatched" || filters.status === "priority";
    if (needsRefilter || !updateCardDOM(id)) {
      renderWatchlist(false);
    }
    if (currentDossierId === id) refreshDossierControls(id);

    if (item) {
      showToast(
        st.watched ? "MISSION LOGGED" : "STATUS UPDATED",
        st.watched
          ? `${item.title} archived to S.H.I.E.L.D. records.`
          : `${item.title} returned to active queue.`,
        st.watched ? "green" : "red"
      );
    }
  }

  function togglePriority(id) {
    const st = getEntryState(id);
    const item = getCatalog().find((i) => i.id === id);
    st.priority = !st.priority;
    saveState();
    playSfx("tick");
    if (filters.status === "priority" || !updateCardDOM(id)) {
      renderWatchlist(false);
    }
    if (currentDossierId === id) refreshDossierControls(id);
    if (item) {
      showToast(
        st.priority ? "PRIORITY QUEUED" : "QUEUE UPDATED",
        st.priority ? `${item.title} added to Up Next.` : `${item.title} removed from Up Next.`,
        "gold"
      );
    }
  }

  /* =====================================================================
     DOSSIER MODAL (TITLE DETAIL)
     ===================================================================== */
  const dossierModal = document.getElementById("dossierModal");

  function openDossier(id) {
    const item = getCatalog().find((i) => i.id === id);
    if (!item) return;
    currentDossierId = id;
    playSfx("tick");

    document.getElementById("dossierArt").style.background =
      `radial-gradient(circle at 82% 24%, ${item.colorB}, transparent 58%), linear-gradient(135deg, ${item.colorA} 0%, #090a10 90%)`;
    const posterWrap = document.getElementById("dossierPosterWrap");
    const posterImg = document.getElementById("dossierPosterImg");
    const pUrl = getPosterUrl(id);
    if (pUrl) {
      posterImg.src = pUrl;
      posterImg.alt = `${item.title} poster`;
      posterWrap.hidden = false;
    } else {
      posterWrap.hidden = true;
    }
    document.getElementById("dossierPhase").textContent = `PHASE ${item.phase} · ${item.saga.toUpperCase()} SAGA`;
    document.getElementById("dossierType").textContent = item.type.toUpperCase();
    document.getElementById("dossierCredits").textContent =
      item.postCredits === 0
        ? "NO POST-CREDITS"
        : `${item.postCredits} POST-CREDIT${item.postCredits > 1 ? "S" : ""}`;
    document.getElementById("dossierTagline").textContent = item.tagline || "EARTH-616 RECORD";
    document.getElementById("dossierTitle").textContent = item.title;
    const epInfo = getEpisodeInfo(item);
    const metaDur = epInfo
      ? `${epInfo.episodes} EPISODE${epInfo.episodes > 1 ? "S" : ""} (~${epInfo.epRuntime} min each)`
      : formatRuntime(item.runtime);
    document.getElementById("dossierMeta").innerHTML = `
      <span>${item.year}</span>
      <span>•</span>
      <span>${metaDur}</span>
      <span>•</span>
      <span style="color:var(--infinity-gold)">★ ${escapeHtml(item.score || "TBD")}</span>
    `;
    document.getElementById("dossierSynopsis").textContent = item.synopsis || "No briefing available.";

    const whyWatch = getWhyWatch(item);
    const whyBox = document.getElementById("dossierWhyBox");
    if (whyWatch) {
      document.getElementById("dossierWhyText").textContent = whyWatch;
      whyBox.hidden = false;
    } else {
      whyBox.hidden = true;
    }

    const whereLink = document.getElementById("dossierWhereLink");
    if (whereLink) {
      whereLink.href = H.buildWatchSearchUrl(item.title, item.year, selectedRegion);
      whereLink.textContent = `▶ FIND WHERE TO WATCH (${selectedRegion})`;
    }
    const regionLabel = H.getRegionLabel(selectedRegion);
    const providersLabelEl = document.getElementById("dossierProvidersLabel");
    if (providersLabelEl) {
      providersLabelEl.textContent = `STREAMING AVAILABILITY · ${regionLabel.toUpperCase()} (${selectedRegion})`;
    }
    const dossierRegionSelect = document.getElementById("dossierRegionSelect");
    if (dossierRegionSelect) dossierRegionSelect.value = selectedRegion;
    document.getElementById("dossierDirector").textContent = item.director || "Marvel Studios";
    document.getElementById("dossierHeroes").textContent = item.heroes || "Various Heroes";
    document.getElementById("dossierReleaseNum").textContent = `#${item.releaseOrder}`;
    document.getElementById("dossierTimelineNum").textContent = `#${item.timelineOrder}`;

    refreshDossierControls(id);
    dossierModal.hidden = false;
    document.body.classList.add("no-scroll");

    // Reset TMDB live sections cleanly before fetching/applying cache
    const backdropImg = document.getElementById("dossierBackdropImg");
    const genresEl = document.getElementById("dossierGenres");
    const castSection = document.getElementById("dossierCastSection");
    const castStrip = document.getElementById("dossierCastStrip");
    const providersBox = document.getElementById("dossierProvidersBox");
    const providersList = document.getElementById("dossierProvidersList");
    const trailerBtn = document.getElementById("dossierTrailerBtn");

    if (backdropImg) {
      backdropImg.classList.remove("loaded");
      backdropImg.hidden = true;
      backdropImg.removeAttribute("src");
    }
    if (genresEl) { genresEl.innerHTML = ""; genresEl.hidden = true; }
    if (castSection) { castSection.hidden = true; if (castStrip) castStrip.innerHTML = ""; }
    if (providersBox) { providersBox.hidden = true; if (providersList) providersList.innerHTML = ""; }
    if (trailerBtn) { trailerBtn.hidden = true; trailerBtn.href = "#"; }

    const applyTmdbToDossier = (tmdb) => {
      if (!tmdb || currentDossierId !== id) return;
      if (tmdb.backdropUrl && backdropImg) {
        backdropImg.onload = () => backdropImg.classList.add("loaded");
        backdropImg.src = tmdb.backdropUrl;
        backdropImg.hidden = false;
      }
      if (tmdb.posterUrl && posterImg && posterWrap) {
        posterImg.src = tmdb.posterUrl;
        posterImg.alt = `${item.title} poster`;
        posterWrap.hidden = false;
      }
      if (tmdb.overview) {
        document.getElementById("dossierSynopsis").textContent = tmdb.overview;
      }
      if (tmdb.tagline) {
        document.getElementById("dossierTagline").textContent = tmdb.tagline.toUpperCase();
      }
      if (Array.isArray(tmdb.directors) && tmdb.directors.length > 0) {
        document.getElementById("dossierDirector").textContent = tmdb.directors.join(", ");
      }
      if (tmdb.rating !== null) {
        const votesLabel = tmdb.voteCount ? ` (${formatVotes(tmdb.voteCount)})` : "";
        const dateLabel = tmdb.releaseDate || item.year;
        const durLabel = item.type === "series" && tmdb.episodes
          ? `${tmdb.episodes} EPISODES${tmdb.runtime ? ` (~${tmdb.runtime} min each)` : ""}`
          : (tmdb.runtime ? formatRuntime(tmdb.runtime) : metaDur);
        document.getElementById("dossierMeta").innerHTML = `
          <span>${escapeHtml(dateLabel)}</span>
          <span>•</span>
          <span>${escapeHtml(durLabel)}</span>
          <span>•</span>
          <span style="color:var(--infinity-gold)">★ ${escapeHtml(tmdb.rating)}${escapeHtml(votesLabel)}</span>
        `;
      }
      if (Array.isArray(tmdb.genres) && tmdb.genres.length > 0 && genresEl) {
        genresEl.innerHTML = tmdb.genres.map((g) => `<span class="genre-chip">${escapeHtml(g)}</span>`).join("");
        genresEl.hidden = false;
      }
      if (Array.isArray(tmdb.cast) && tmdb.cast.length > 0 && castSection && castStrip) {
        castStrip.innerHTML = tmdb.cast.map((person) => {
          const initials = (person.name || "?").split(/\s+/).slice(0, 2).map((p) => p[0] || "").join("").toUpperCase();
          return `
            <div class="cast-card">
              ${
                person.profileUrl
                  ? `<img class="cast-avatar" src="${escapeHtml(person.profileUrl)}" alt="${escapeHtml(person.name)}" loading="lazy" />`
                  : `<div class="cast-avatar-fallback">${escapeHtml(initials)}</div>`
              }
              <span class="cast-name">${escapeHtml(person.name)}</span>
              <span class="cast-role">${escapeHtml(person.character)}</span>
            </div>
          `;
        }).join("");
        castSection.hidden = false;
      }
      if (tmdb.trailer && tmdb.trailer.url && trailerBtn) {
        trailerBtn.href = tmdb.trailer.url;
        trailerBtn.hidden = false;
      }
      if (tmdb.watchProviders && providersBox && providersList) {
        const wp = tmdb.watchProviders;
        const wpRegion = H.normalizeRegion(wp.region || selectedRegion);
        const wpLabel = H.getRegionLabel(wpRegion);
        if (providersLabelEl) {
          providersLabelEl.textContent = `STREAMING AVAILABILITY · ${wpLabel.toUpperCase()} (${wpRegion})`;
        }
        const chips = [
          ...(wp.flatrate || []).map((p) => ({ ...p, tag: "STREAM" })),
          ...(wp.rent || []).map((p) => ({ ...p, tag: "RENT" })),
          ...(wp.buy || []).map((p) => ({ ...p, tag: "BUY" }))
        ].slice(0, 6);
        if (chips.length > 0 && wpRegion === selectedRegion) {
          providersList.innerHTML = chips.map((p) => `
            <span class="provider-chip">
              ${p.logoUrl && H.isSafeHttpsUrl(p.logoUrl) ? `<img src="${escapeHtml(p.logoUrl)}" alt="" loading="lazy" />` : ""}
              ${escapeHtml(p.name)}
              <span class="provider-tag">${escapeHtml(p.tag)}</span>
            </span>
          `).join("");
        } else {
          providersList.innerHTML = `<span>No streaming provider data listed for ${escapeHtml(wpLabel)} (${escapeHtml(wpRegion)}) on TMDB yet.</span>`;
        }
        providersBox.hidden = false;
      }
    };

    const mapping = getTmdbMapping(item);
    if (mapping) {
      const cached = getCachedTmdbDetails(mapping, selectedRegion);
      if (cached) {
        applyTmdbToDossier(cached);
      } else {
        void fetchTmdbDetails(item, selectedRegion).then((tmdb) => {
          if (tmdb) applyTmdbToDossier(tmdb);
        });
      }
    }
  }

  function refreshDossierControls(id) {
    const st = getEntryState(id);
    const watchBtn = document.getElementById("dossierWatchBtnText");
    watchBtn.textContent = st.watched ? "✓ LOGGED (CLICK TO UNDO)" : "MARK AS WATCHED";

    const priBtn = document.getElementById("dossierPriorityBtnText");
    priBtn.textContent = st.priority ? "★ IN UP NEXT QUEUE" : "☆ ADD TO UP NEXT";

    document.getElementById("dossierNotes").value = st.notes || "";

    document.querySelectorAll(".star-btn").forEach((btn) => {
      const r = Number(btn.dataset.rating);
      btn.classList.toggle("lit", r <= (st.rating || 0));
    });
    document.getElementById("ratingReadout").textContent =
      st.rating > 0 ? `${st.rating} / 5 STARS` : "UNRATED";
  }

  function closeDossier() {
    dossierModal.hidden = true;
    currentDossierId = null;
    document.body.classList.remove("no-scroll");
  }

  document.getElementById("closeDossierBtn").addEventListener("click", closeDossier);
  dossierModal.addEventListener("click", (e) => {
    if (e.target === dossierModal) closeDossier();
  });

  document.getElementById("dossierWatchBtn").addEventListener("click", () => {
    if (currentDossierId) toggleWatched(currentDossierId);
  });

  document.getElementById("dossierPriorityBtn").addEventListener("click", () => {
    if (currentDossierId) togglePriority(currentDossierId);
  });

  document.getElementById("dossierNotes").addEventListener("input", (e) => {
    if (!currentDossierId) return;
    getEntryState(currentDossierId).notes = e.target.value;
    saveState();
  });

  document.querySelectorAll(".star-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!currentDossierId) return;
      const rating = Number(btn.dataset.rating);
      const st = getEntryState(currentDossierId);
      st.rating = st.rating === rating ? 0 : rating;
      saveState();
      playSfx("tick");
      refreshDossierControls(currentDossierId);
      renderWatchlist();
    });
  });

  function stepDossier(delta) {
    if (!currentDossierId) return;
    if (visibleListIds.length === 0) {
      visibleListIds = getFilteredAndSorted().map((i) => i.id);
    }
    if (visibleListIds.length === 0) return;
    const idx = visibleListIds.indexOf(currentDossierId);
    const nextIdx = (idx + delta + visibleListIds.length) % visibleListIds.length;
    openDossier(visibleListIds[nextIdx]);
  }

  document.getElementById("dossierPrevBtn").addEventListener("click", () => stepDossier(-1));
  document.getElementById("dossierNextBtn").addEventListener("click", () => stepDossier(1));

  /* =====================================================================
     ADD CUSTOM ENTRY MODAL
     ===================================================================== */
  const addModal = document.getElementById("addModal");
  const openAddModal = () => {
    addModal.hidden = false;
    document.body.classList.add("no-scroll");
  };
  const closeAddModal = () => {
    addModal.hidden = true;
    document.body.classList.remove("no-scroll");
  };

  document.getElementById("openAddModalBtn").addEventListener("click", openAddModal);
  document.getElementById("closeAddBtn").addEventListener("click", closeAddModal);
  document.getElementById("cancelAddBtn").addEventListener("click", closeAddModal);
  addModal.addEventListener("click", (e) => {
    if (e.target === addModal) closeAddModal();
  });

  document.getElementById("addEntryForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("newTitle").value.trim();
    if (!title) return;
    const phase = Number(document.getElementById("newPhase").value);
    const maxOrder = Math.max(...getCatalog().map((i) => i.releaseOrder), 0);
    const maxTime = Math.max(...getCatalog().map((i) => i.timelineOrder), 0);

    const newItem = {
      id: `custom-${Date.now()}`,
      title,
      year: Number(document.getElementById("newYear").value) || 2026,
      phase,
      saga: phase <= 3 ? "infinity" : "multiverse",
      type: document.getElementById("newType").value,
      runtime: Number(document.getElementById("newRuntime").value) || 120,
      releaseOrder: maxOrder + 1,
      timelineOrder: maxTime + 1,
      postCredits: 1,
      score: "NEW",
      director: "Custom Entry",
      heroes: document.getElementById("newHeroes").value.trim() || "Marvel Heroes",
      tagline: "CUSTOM MULTIVERSE ARCHIVE ENTRY.",
      synopsis: document.getElementById("newSynopsis").value.trim() || "Added by a true believer.",
      colorA: document.getElementById("newColor").value || "#ED1D24",
      colorB: "#F0B429",
      motif: "star",
      ...(pendingCustomTmdb ? {
        tmdbId: pendingCustomTmdb.tmdbId,
        mediaType: pendingCustomTmdb.mediaType,
        posterUrl: pendingCustomTmdb.posterUrl || null,
        score: pendingCustomTmdb.rating !== null ? String(pendingCustomTmdb.rating) : "NEW"
      } : {})
    };

    customEntries.push(newItem);
    saveCustom();
    pendingCustomTmdb = null;
    const tmdbResults = document.getElementById("tmdbSearchResults");
    const tmdbStatus = document.getElementById("tmdbSearchStatus");
    if (tmdbResults) { tmdbResults.innerHTML = ""; tmdbResults.hidden = true; }
    if (tmdbStatus) tmdbStatus.textContent = "";
    e.target.reset();
    closeAddModal();
    renderWatchlist();
    playSfx("watch");
    showToast("MULTIVERSE EXPANDED", `${newItem.title} deployed to Phase ${phase}.`, "gold");
  });

  /* -------------------- Custom Entry TMDB Search -------------------- */
  async function runCustomTmdbSearch() {
    const input = document.getElementById("tmdbSearchInput");
    const status = document.getElementById("tmdbSearchStatus");
    const resultsEl = document.getElementById("tmdbSearchResults");
    const q = input?.value.trim() || "";
    if (!q) return;

    status.textContent = "Searching TMDB...";
    resultsEl.innerHTML = "";
    resultsEl.hidden = true;

    if (!tmdbProxyAvailable) {
      status.textContent = "TMDB proxy unavailable offline or on file:// — fill fields manually.";
      return;
    }

    try {
      const res = await fetch(`/api/tmdb?action=search&q=${encodeURIComponent(q)}&type=multi`);
      if (res.status === 503) {
        tmdbProxyAvailable = false;
        status.textContent = "TMDB token not configured on server — fill fields manually.";
        return;
      }
      if (!res.ok) {
        status.textContent = `TMDB search failed (HTTP ${res.status}).`;
        return;
      }
      const data = await res.json();
      const results = Array.isArray(data.results) ? data.results : [];
      if (results.length === 0) {
        status.textContent = "No TMDB matches found.";
        return;
      }
      status.textContent = `Found ${results.length} matches — click to auto-fill.`;
      resultsEl.innerHTML = results.map((r, idx) => `
        <button type="button" class="tmdb-result-item" data-tmdb-idx="${idx}">
          ${r.posterUrl ? `<img class="tmdb-result-thumb" src="${escapeHtml(r.posterUrl)}" alt="" loading="lazy" />` : `<div class="tmdb-result-thumb"></div>`}
          <div class="tmdb-result-meta">
            <div class="tmdb-result-title">${escapeHtml(r.title)}</div>
            <div class="tmdb-result-sub">${r.mediaType === "tv" ? "TV SERIES" : "MOVIE"} · ${r.year || "TBA"}${r.rating !== null ? ` · ★ ${r.rating}` : ""}</div>
          </div>
        </button>
      `).join("");
      resultsEl.hidden = false;

      resultsEl.querySelectorAll(".tmdb-result-item").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const picked = results[Number(btn.dataset.tmdbIdx)];
          if (!picked) return;
          pendingCustomTmdb = picked;
          document.getElementById("newTitle").value = picked.title || "";
          if (picked.year) document.getElementById("newYear").value = String(picked.year);
          document.getElementById("newType").value = picked.mediaType === "tv" ? "series" : "movie";
          if (picked.overview) document.getElementById("newSynopsis").value = picked.overview;
          status.textContent = `Selected: ${picked.title} (TMDB #${picked.tmdbId})`;
          resultsEl.hidden = true;
          playSfx("tick");
        });
      });
    } catch {
      status.textContent = "Unable to reach TMDB proxy right now.";
    }
  }

  document.getElementById("tmdbSearchBtn")?.addEventListener("click", runCustomTmdbSearch);
  document.getElementById("tmdbSearchInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void runCustomTmdbSearch();
    }
  });

  /* =====================================================================
     EVENT LISTENERS — CONTROLS, ROULETTE, NAV, EXPORT/IMPORT
     ===================================================================== */
  // Card grid delegation
  document.getElementById("watchlistContainer").addEventListener("click", (e) => {
    const watchBtn = e.target.closest("[data-action='toggle-watch']");
    if (watchBtn) {
      e.stopPropagation();
      toggleWatched(watchBtn.dataset.id, watchBtn.closest(".mcu-card"));
      return;
    }
    const priBtn = e.target.closest("[data-action='toggle-priority']");
    if (priBtn) {
      e.stopPropagation();
      togglePriority(priBtn.dataset.id);
      return;
    }
    const card = e.target.closest(".mcu-card");
    if (card) openDossier(card.dataset.id);
  });

  // Order switcher
  document.querySelectorAll(".order-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".order-btn").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      viewOrder = btn.dataset.order;
      playSfx("tick");
      renderWatchlist();
      showToast("TIMELINE SYNCED", `Viewing in ${viewOrder.toUpperCase()} ORDER.`, "gold");
    });
  });

  // Search (debounced by 120ms for smooth typing)
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  let searchDebounceTimer = null;
  searchInput.addEventListener("input", () => {
    const value = searchInput.value;
    clearSearchBtn.hidden = !value;
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      filters.search = value;
      renderWatchlist(false);
    }, 120);
  });
  clearSearchBtn.addEventListener("click", () => {
    clearTimeout(searchDebounceTimer);
    searchInput.value = "";
    filters.search = "";
    clearSearchBtn.hidden = true;
    renderWatchlist(false);
  });

  // Saga pills
  document.querySelectorAll("#sagaFilters .pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("#sagaFilters .pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      filters.saga = pill.dataset.saga;
      playSfx("tick");
      renderWatchlist();
    });
  });

  // Selects
  document.getElementById("phaseFilter").addEventListener("change", (e) => {
    filters.phase = e.target.value;
    renderWatchlist();
  });
  document.getElementById("typeFilter").addEventListener("change", (e) => {
    filters.type = e.target.value;
    renderWatchlist();
  });
  document.getElementById("statusFilter").addEventListener("change", (e) => {
    filters.status = e.target.value;
    renderWatchlist();
  });

  function resetAllFilters() {
    filters = { search: "", saga: "all", phase: "all", type: "all", status: "all" };
    searchInput.value = "";
    clearSearchBtn.hidden = true;
    document.getElementById("phaseFilter").value = "all";
    document.getElementById("typeFilter").value = "all";
    document.getElementById("statusFilter").value = "all";
    document.querySelectorAll("#sagaFilters .pill").forEach((p) => p.classList.toggle("active", p.dataset.saga === "all"));
    renderWatchlist();
  }
  document.getElementById("resetFiltersBtn").addEventListener("click", resetAllFilters);
  document.getElementById("emptyResetBtn").addEventListener("click", resetAllFilters);

  // Resume Mission & Next Up card
  function openNextMission() {
    const id = document.getElementById("nextUpCard").dataset.targetId;
    if (id) openDossier(id);
  }
  document.getElementById("resumeMissionBtn").addEventListener("click", openNextMission);
  document.getElementById("nextUpCard").addEventListener("click", openNextMission);

  // Multiverse Roulette
  document.getElementById("randomizeBtn").addEventListener("click", () => {
    const pool = getCatalog().filter((i) => !getEntryState(i.id).watched);
    const list = pool.length > 0 ? pool : getCatalog();
    const pick = list[Math.floor(Math.random() * list.length)];
    const portal = document.getElementById("portalOverlay");
    portal.hidden = false;
    playSfx("portal");
    setTimeout(() => {
      portal.hidden = true;
      openDossier(pick.id);
      showToast("PORTAL LOCKED", `Destination: ${pick.title}`, "gold");
    }, 850);
  });

  // Sound toggle
  document.getElementById("soundToggleBtn").addEventListener("click", () => {
    sfxEnabled = !sfxEnabled;
    document.getElementById("soundToggleBtn").classList.toggle("active", sfxEnabled);
    document.getElementById("soundLabel").textContent = sfxEnabled ? "SFX ON" : "SFX OFF";
    document.getElementById("soundMuteLine").style.display = sfxEnabled ? "none" : "block";
    document.getElementById("soundWave1").setAttribute("opacity", sfxEnabled ? "1" : "0.25");
    document.getElementById("soundWave2").setAttribute("opacity", sfxEnabled ? "1" : "0.25");
    if (sfxEnabled) playSfx("watch");
  });

  // Export JSON
  document.getElementById("exportDataBtn").addEventListener("click", () => {
    const payload = JSON.stringify({ userState, customEntries }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "marvel-watchlist-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("ARCHIVE EXPORTED", "Backup saved as JSON.", "green");
  });

  const regionFilter = document.getElementById("regionFilter");
  const dossierRegionSelect = document.getElementById("dossierRegionSelect");
  function setStreamingRegion(nextRegion) {
    selectedRegion = H.normalizeRegion(nextRegion);
    localStorage.setItem(REGION_KEY, selectedRegion);
    if (regionFilter) regionFilter.value = selectedRegion;
    if (dossierRegionSelect) dossierRegionSelect.value = selectedRegion;
    if (currentDossierId) {
      openDossier(currentDossierId);
    }
    showToast("REGION UPDATED", `Streaming lookups set to ${H.getRegionLabel(selectedRegion)} (${selectedRegion}).`, "gold");
  }
  if (regionFilter) {
    regionFilter.value = selectedRegion;
    regionFilter.addEventListener("change", (e) => setStreamingRegion(e.target.value));
  }
  if (dossierRegionSelect) {
    dossierRegionSelect.value = selectedRegion;
    dossierRegionSelect.addEventListener("change", (e) => setStreamingRegion(e.target.value));
  }

  // Import JSON (full restore for both Antigravity { userState, customEntries } and legacy { progress } backups)
  document.getElementById("importDataInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("Invalid backup object");
        }

        const previousLegacy = { ...legacyProgress };
        let changes = {};
        let rejectedCustomCount = 0;

        if (Array.isArray(data.customEntries)) {
          const sanitized = [];
          data.customEntries.forEach((raw, idx) => {
            const clean = H.sanitizeCustomEntry(raw, idx);
            if (clean) sanitized.push(clean);
            else rejectedCustomCount++;
          });
          customEntries = sanitized;
        }

        if (data.userState && typeof data.userState === "object" && !Array.isArray(data.userState)) {
          userState = data.userState;
          const nextLegacy = {};
          for (const [legacyId, itemId] of LEGACY_ID_TO_ITEM_ID.entries()) {
            const entry = userState[itemId];
            if (entry && typeof entry.watched === "boolean") {
              nextLegacy[legacyId] = entry.watched;
              changes[legacyId] = entry.watched;
            } else if (previousLegacy[legacyId] === true) {
              // Ensure removed/omitted titles overwrite stale cloud true values
              nextLegacy[legacyId] = false;
              changes[legacyId] = false;
            }
          }
          legacyProgress = nextLegacy;
          localStorage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify(legacyProgress));
        } else {
          const importedLegacy = data.progress && typeof data.progress === "object" && !Array.isArray(data.progress)
            ? data.progress
            : data;
          const validImported = Object.fromEntries(
            Object.entries(importedLegacy).filter(
              ([id, watched]) => LEGACY_ID_TO_ITEM_ID.has(id) && typeof watched === "boolean"
            )
          );
          if (!Object.keys(validImported).length && !Array.isArray(data.customEntries)) {
            throw new Error("No valid entries found in JSON backup");
          }
          // Full restore: omitted previously-watched IDs explicitly clear to false
          const resolved = H.resolveLegacyImportChanges(
            validImported,
            previousLegacy,
            [...LEGACY_ID_TO_ITEM_ID.keys()]
          );
          changes = resolved.changes;
          applyLegacyProgress(resolved.fullProgress, true);
        }

        saveState();
        saveCustom();
        if (Object.keys(changes).length > 0) {
          window.dispatchEvent(new CustomEvent("marvel-watchlist-progress-batch", {
            detail: { changes }
          }));
        }
        renderWatchlist();
        const rejectMsg = rejectedCustomCount > 0
          ? ` (${rejectedCustomCount} invalid custom entr${rejectedCustomCount > 1 ? "ies" : "y"} rejected)`
          : "";
        showToast("ARCHIVE RESTORED", `Watchlist logs synchronized${rejectMsg}.`, "green");
      } catch {
        showToast("IMPORT FAILED", "Invalid JSON backup file.", "red");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  // Reset Progress (writes explicit false for all 54 legacy IDs so stale cloud snapshots cannot restore them)
  document.getElementById("resetProgressBtn").addEventListener("click", () => {
    if (!confirm("Reset all watched statuses, ratings, and notes? Custom entries will stay.")) return;
    const resetChanges = {};
    for (const legacyId of LEGACY_ID_TO_ITEM_ID.keys()) {
      resetChanges[legacyId] = false;
    }
    userState = {};
    legacyProgress = { ...resetChanges };
    localStorage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify(legacyProgress));
    saveState();
    window.dispatchEvent(new CustomEvent("marvel-watchlist-progress-batch", {
      detail: { changes: resetChanges }
    }));
    renderWatchlist();
    showToast("TIMELINE PRUNED", "All watch logs cleared and queued for sync.", "red");
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!introOverlay.classList.contains("hidden")) finishIntro();
      if (!dossierModal.hidden) closeDossier();
      if (!addModal.hidden) closeAddModal();
    } else if (!dossierModal.hidden && document.activeElement.tagName !== "TEXTAREA") {
      if (e.key === "ArrowRight") stepDossier(1);
      if (e.key === "ArrowLeft") stepDossier(-1);
    }
  });

  // Navbar scroll effect
  const topNav = document.getElementById("topNav");
  window.addEventListener("scroll", () => {
    topNav.classList.toggle("scrolled", window.scrollY > 40);
  }, { passive: true });

  // Scroll reveal observer
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("in-view");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll(".reveal-up").forEach((el) => revealObserver.observe(el));

  /* =====================================================================
     INFINITY GAUNTLET SHOWCASE CONTROLLER
     ===================================================================== */
  function selectGauntletStone(key, withSfx = true) {
    const info = (window.INFINITY_STONES || {})[key];
    const section = document.getElementById("gauntlet");
    if (!info || !section) return;

    activeStoneKey = key;
    section.style.setProperty("--active-stone", info.color);

    document.querySelectorAll(".gauntlet-stone-btn").forEach((btn) => {
      const isActive = btn.dataset.stone === key;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    const isUnlocked = lastProgressPct >= info.threshold;
    document.getElementById("loreKicker").textContent = info.kicker;
    document.getElementById("loreTitle").textContent = info.name;
    document.getElementById("loreDesc").textContent = info.desc;
    document.getElementById("loreVessel").textContent = info.vessel;
    document.getElementById("loreOrigin").textContent = info.origin;
    document.getElementById("loreThreshold").textContent = `${info.threshold}% Archive Logged`;
    document.getElementById("loreFilmName").textContent = info.filmLabel;

    const statusBadge = document.getElementById("loreStatusBadge");
    statusBadge.textContent = isUnlocked ? "CONTAINED" : "DORMANT";
    statusBadge.classList.toggle("unlocked", isUnlocked);

    const jumpBtn = document.getElementById("loreJumpBtn");
    jumpBtn.dataset.filmId = info.filmId;

    if (withSfx) playSfx("tick");
  }

  document.querySelectorAll(".gauntlet-stone-btn").forEach((btn) => {
    btn.addEventListener("click", () => selectGauntletStone(btn.dataset.stone, true));
  });

  document.getElementById("loreJumpBtn")?.addEventListener("click", (e) => {
    const filmId = e.currentTarget.dataset.filmId;
    if (filmId) openDossier(filmId);
  });

  document.getElementById("snapBtn")?.addEventListener("click", () => {
    const flash = document.getElementById("snapFlash");
    flash.classList.remove("fire");
    void flash.offsetWidth; // restart animation
    flash.classList.add("fire");

    document.body.classList.remove("snap-shake");
    void document.body.offsetWidth;
    document.body.classList.add("snap-shake");
    setTimeout(() => document.body.classList.remove("snap-shake"), 520);

    playSfx("portal");

    const unlockedCount = document.querySelectorAll(".gauntlet-stone-btn.unlocked").length;
    showToast(
      unlockedCount === 6 ? "AND I AM... IRON MAN" : "INFINITY SNAP INITIATED",
      unlockedCount === 6
        ? "All 6 Infinity Stones united. Reality reshaped!"
        : `${unlockedCount}/6 Stones charged. Keep watching to unleash full power!`,
      "gold"
    );
  });

  /* =====================================================================
     ALWAYS-ANIMATED SUPERNOVA ENGINE (INITIATIVE PROGRESS BACKGROUND)
     ===================================================================== */
  function initSupernovaCanvas() {
    const canvas = document.getElementById("supernovaCanvas");
    const panel = document.getElementById("reactorPanel");
    if (!canvas || !panel) return;
    const ctx = canvas.getContext("2d");

    let w = 0;
    let h = 0;
    let dpr = 1;
    let time = 0;
    let shockwaves = [];
    let nextWaveAt = 0.8;

    const palette = [
      "255, 232, 163", // starlight white-gold
      "240, 180, 41",  // infinity gold
      "237, 29, 36",   // marvel crimson
      "255, 106, 43",  // solar orange
      "6, 182, 212",   // quantum cyan
      "168, 85, 247"   // cosmic violet
    ];

    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    function resize() {
      const rect = panel.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      // Desktop uses DPR 1 to cut high-DPI canvas fill-rate overhead; mobile stays untouched (cap 1.5).
      dpr = isMobile ? Math.min(window.devicePixelRatio || 1, 1.5) : 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function createSpark(randomAge = false) {
      const angle = Math.random() * Math.PI * 2;
      const dist = randomAge ? Math.random() * Math.max(w, h) * 0.55 : Math.random() * 26;
      const speed = 0.25 + Math.random() * 0.95;
      const swirl = (Math.random() - 0.5) * 0.018;
      return {
        angle,
        dist,
        speed,
        swirl,
        size: 0.7 + Math.random() * 2.1,
        alpha: 0.3 + Math.random() * 0.7,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: randomAge ? Math.random() : 0
      };
    }

    resize();
    const sparks = Array.from({ length: isMobile ? 38 : 64 }, () => createSpark(true));
    let inView = true;
    let paused = false;
    let rafId = null;
    let resizeTimer = null;

    // Pre-rendered offscreen static supernova core (eliminates per-frame gradient allocations)
    const coreSize = 320;
    const coreCanvas = document.createElement("canvas");
    coreCanvas.width = coreSize;
    coreCanvas.height = coreSize;
    const coreCtx = coreCanvas.getContext("2d");
    (function buildCoreSprite() {
      const c = coreSize / 2;
      const gOuter = coreCtx.createRadialGradient(c, c, 18, c, c, c - 4);
      gOuter.addColorStop(0, "rgba(255, 232, 163, 0.16)");
      gOuter.addColorStop(0.28, "rgba(240, 180, 41, 0.22)");
      gOuter.addColorStop(0.54, "rgba(237, 29, 36, 0.16)");
      gOuter.addColorStop(0.8, "rgba(124, 58, 237, 0.08)");
      gOuter.addColorStop(1, "rgba(0, 0, 0, 0)");
      coreCtx.fillStyle = gOuter;
      coreCtx.beginPath();
      coreCtx.arc(c, c, c - 4, 0, Math.PI * 2);
      coreCtx.fill();
    })();

    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    }, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(() => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 120);
      }).observe(panel);
    }
    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0]?.isIntersecting ?? true;
          if (inView && !document.hidden && rafId === null) {
            rafId = requestAnimationFrame(frame);
          }
        },
        { threshold: 0.01 }
      ).observe(panel);
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && !paused && inView && rafId === null) {
        rafId = requestAnimationFrame(frame);
      }
    });

    function drawCore(cx, cy, pulse) {
      // Stamp pre-rendered core sprite with smooth breathing scale
      const drawSize = 276 + pulse * 44;
      ctx.drawImage(coreCanvas, cx - drawSize / 2, cy - drawSize / 2, drawSize, drawSize);

      // Lightweight flickering plasma rays (solid tapered alpha polygons, zero per-frame gradients)
      const rayCount = isMobile ? 6 : 10;
      for (let i = 0; i < rayCount; i++) {
        const baseAngle = time * 0.22 + (i * Math.PI * 2) / rayCount;
        const wobble = Math.sin(time * 1.9 + i * 2.3) * 0.08;
        const a = baseAngle + wobble;
        const innerStart = 46;
        const len = 96 + (Math.sin(time * 2.6 + i * 1.7) * 0.5 + 0.5) * 62;
        const col = i % 3 === 0 ? "6, 182, 212" : i % 2 === 0 ? "240, 180, 41" : "237, 29, 36";

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = `rgba(${col}, 0.14)`;
        ctx.beginPath();
        ctx.moveTo(innerStart, -2.5);
        ctx.lineTo(len, 0);
        ctx.lineTo(innerStart, 2.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    function frame() {
      if (paused || !inView || document.hidden) {
        rafId = null;
        return;
      }
      time += 0.016;
      const cx = w * 0.5;
      const cy = Math.min(h * 0.4, 178);
      const maxR = Math.hypot(w, h) * 0.62;
      const pulse = Math.sin(time * 2.1) * 0.5 + 0.5;

      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      drawCore(cx, cy, pulse);

      // Periodic expanding supernova shockwave rings
      if (time >= nextWaveAt) {
        shockwaves.push({
          r: 18,
          maxR: maxR * (0.72 + Math.random() * 0.25),
          alpha: 0.48,
          color: Math.random() > 0.35 ? "240, 180, 41" : "237, 29, 36"
        });
        nextWaveAt = time + 2.4 + Math.random() * 1.4;
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.r += 0.95 + (sw.r / sw.maxR) * 1.4;
        const progress = sw.r / sw.maxR;
        const fade = (1 - progress) * sw.alpha;
        if (progress >= 1) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(${sw.color}, ${fade.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, (1 - progress) * 2.6);
        ctx.beginPath();
        ctx.arc(cx, cy, sw.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Spiraling ejecta stardust sparks
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.dist += s.speed;
        s.angle += s.swirl + 0.0022;
        const norm = s.dist / maxR;
        if (norm >= 1) {
          sparks[i] = createSpark(false);
          continue;
        }
        const x = cx + Math.cos(s.angle) * s.dist;
        const y = cy + Math.sin(s.angle) * s.dist;
        const prevX = cx + Math.cos(s.angle - 0.05) * Math.max(0, s.dist - s.speed * 5);
        const prevY = cy + Math.sin(s.angle - 0.05) * Math.max(0, s.dist - s.speed * 5);
        const opacity = s.alpha * Math.sin(norm * Math.PI);

        // Glowing motion tail
        ctx.strokeStyle = `rgba(${s.color}, ${(opacity * 0.55).toFixed(3)})`;
        ctx.lineWidth = s.size * 0.75;
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(x, y);
        ctx.stroke();

        // Spark head
        ctx.fillStyle = `rgba(${s.color}, ${opacity.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, s.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";
      rafId = requestAnimationFrame(frame);
    }

    function pause() {
      paused = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function resume() {
      paused = false;
      resize();
      if (inView && !document.hidden && rafId === null) {
        rafId = requestAnimationFrame(frame);
      }
    }

    rafId = requestAnimationFrame(frame);
    return { pause, resume };
  }

  /* Pause off-screen CSS animations for Hero & Gauntlet sections (resumes reliably on return) */
  function initOffscreenAnimationPause() {
    if (typeof IntersectionObserver === "undefined") return;
    const targets = ["hero", "gauntlet"]
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          entry.target.classList.toggle("is-paused", !entry.isIntersecting);
        }
      },
      { rootMargin: "120px 0px 120px 0px", threshold: 0 }
    );
    targets.forEach((el) => observer.observe(el));
  }

  /* =====================================================================
     HASH ROUTER (HOME, MY TRACKER, AND CREDITS)
     ===================================================================== */
  function resolvePageFromHash() {
    const h = (window.location.hash || "").toLowerCase();
    if (h === "#/tracker" || h === "#tracker" || h === "#watchlist") return "tracker";
    if (h === "#/credits" || h === "#credits") return "credits";
    return "home";
  }

  function setActivePage(page, options = {}) {
    activePage = page === "tracker" || page === "credits" ? page : "home";
    document.body.dataset.page = activePage;

    document.querySelectorAll(".nav-link[data-nav-page]").forEach((link) => {
      const target = link.dataset.navPage;
      const isActive =
        (activePage === "tracker" && target === "tracker") ||
        (activePage === "home" && target === "home");
      link.classList.toggle("active", isActive);
    });

    if (activePage !== "home") {
      emberCtrl?.pause();
      supernovaCtrl?.pause();
      document.getElementById("hero")?.classList.add("is-paused");
      document.getElementById("gauntlet")?.classList.add("is-paused");
    } else {
      document.getElementById("hero")?.classList.remove("is-paused");
      document.getElementById("gauntlet")?.classList.remove("is-paused");
      emberCtrl?.resume();
      supernovaCtrl?.resume();
      updateDashboard();
    }

    if (activePage === "tracker") {
      // Lazily build the 55-card DOM & load TMDB posters only on first visit to My Tracker
      if (!trackerInitialized) {
        trackerInitialized = true;
        renderWatchlist(true);
        void fetchMissingPosters();
      }
      if (!options.preserveScroll) window.scrollTo({ top: 0, behavior: "instant" });
    } else if (activePage === "credits") {
      if (!options.preserveScroll) window.scrollTo({ top: 0, behavior: "instant" });
    } else {
      if (window.location.hash === "#gauntlet") {
        setTimeout(() => {
          document.getElementById("gauntlet")?.scrollIntoView({ behavior: "smooth" });
        }, 40);
      } else if (!options.preserveScroll) {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    }
  }

  let suppressNextHashIntro = false;

  window.addEventListener("hashchange", () => {
    const nextPage = resolvePageFromHash();
    if (suppressNextHashIntro) {
      suppressNextHashIntro = false;
    } else if (window.MarvelTrackerIntro?.isPlaying?.()) {
      // Browser Back/Forward while intro is running cancels it cleanly without duplicate play
      window.MarvelTrackerIntro.stop();
      return;
    }
    setActivePage(nextPage);
  });

  // Deliberate Home -> MY TRACKER clicks ALWAYS play the full 6.8s comic-book intro
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a[href="#/tracker"], a[href="#tracker"], a[href="#watchlist"]');
    if (!link) return;
    if (activePage !== "home") return; // Only Home -> Tracker launches the entrance intro
    if (!window.MarvelTrackerIntro || typeof window.MarvelTrackerIntro.play !== "function") return;

    e.preventDefault();
    window.MarvelTrackerIntro.play({
      onReveal: () => {
        suppressNextHashIntro = true;
        if (resolvePageFromHash() !== "tracker") {
          window.location.hash = "#/tracker";
        } else {
          setActivePage("tracker");
        }
      },
      onComplete: () => {
        /* Tracker is cleanly revealed underneath */
      }
    });
  });

  /* =====================================================================
     ONE-TIME CINEMATIC PRELOADER (WAITS FOR FONTS + INIT, SAFE TIMEOUT)
     ===================================================================== */
  const PRELOADER_SEEN_KEY = "marvel_preloader_seen_v1";

  function dismissPreloader() {
    const preloader = document.getElementById("preloader");
    if (preloader) preloader.classList.add("is-done");
    document.documentElement.setAttribute("data-preloader", "skip");
  }

  function runPreloaderGate(initialPage) {
    let seen = false;
    try {
      seen = localStorage.getItem(PRELOADER_SEEN_KEY) === "1";
    } catch {
      seen = false;
    }

    const waitFonts =
      document.fonts && typeof document.fonts.ready?.then === "function"
        ? document.fonts.ready.catch(() => {})
        : Promise.resolve();
    const timeout = new Promise((resolve) => setTimeout(resolve, 3200));

    // Subsequent visits or direct non-home access: skip full cinematic preloader
    if (seen || initialPage !== "home") {
      dismissPreloader();
      if (initialPage === "home") {
        // Ensure fonts are settled before starting flip-book words so text is visible
        Promise.race([waitFonts, new Promise((r) => setTimeout(r, 450))]).then(() => {
          try { localStorage.setItem(PRELOADER_SEEN_KEY, "1"); } catch {}
        });
        finishIntro();
      } else {
        finishIntro();
      }
      return;
    }

    // First visit on Home: wait for fonts + brief polish beat, then play intro cleanly
    const minDisplay = new Promise((resolve) => setTimeout(resolve, 650));
    const readyGate = Promise.race([
      Promise.all([waitFonts, minDisplay]),
      timeout
    ]);

    readyGate.then(() => {
      try { localStorage.setItem(PRELOADER_SEEN_KEY, "1"); } catch {}
      dismissPreloader();
      playIntro();
    });
  }

  /* -------------------- Boot -------------------- */
  applyLegacyProgress(legacyProgress);
  window.MarvelWatchlist = {
    getProgress: () => ({ ...legacyProgress }),
    applyProgress: (progress) => {
      applyLegacyProgress(progress, true);
      if (trackerInitialized) renderWatchlist(false);
      else updateDashboard();
    }
  };
  emberCtrl = initEmberCanvas();
  supernovaCtrl = initSupernovaCanvas();
  initOffscreenAnimationPause();
  updateDashboard();
  selectGauntletStone("space", false);

  const initialPage = resolvePageFromHash();
  setActivePage(initialPage, { preserveScroll: true });
  runPreloaderGate(initialPage);

  const currentYear = String(new Date().getFullYear());
  document.querySelectorAll("[data-current-year]").forEach((year) => {
    year.textContent = currentYear;
  });

  document.getElementById("footerBackToTop")?.addEventListener("click", () => {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    window.scrollTo({ top: 0, behavior });
  });

  document.getElementById("importDataBtn")?.addEventListener("click", () => {
    document.getElementById("importDataInput")?.click();
  });
})();
