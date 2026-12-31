/* =====================================================================
   MARVEL TRACKER — EXPLICIT VERIFIED TMDB ID MAPPINGS (55 / 55)
   Maps each MCU_CATALOG id -> { tmdbId, mediaType: "movie" | "tv" }.
   Never relies on fuzzy title matching.
   ===================================================================== */

window.MCU_TMDB_MAP = {
  /* ===================== PHASE 1 (Movies) ===================== */
  "iron-man":                        { tmdbId: 1726,    mediaType: "movie" },
  "incredible-hulk":                 { tmdbId: 1724,    mediaType: "movie" },
  "iron-man-2":                      { tmdbId: 10138,   mediaType: "movie" },
  "thor":                            { tmdbId: 10195,   mediaType: "movie" },
  "captain-america-1":               { tmdbId: 1771,    mediaType: "movie" },
  "the-avengers":                    { tmdbId: 24428,   mediaType: "movie" },

  /* ===================== PHASE 2 (Movies) ===================== */
  "iron-man-3":                      { tmdbId: 68721,   mediaType: "movie" },
  "thor-dark-world":                 { tmdbId: 76338,   mediaType: "movie" },
  "winter-soldier":                  { tmdbId: 100402,  mediaType: "movie" },
  "gotg-1":                          { tmdbId: 118340,  mediaType: "movie" },
  "age-of-ultron":                   { tmdbId: 99861,   mediaType: "movie" },
  "ant-man":                         { tmdbId: 102899,  mediaType: "movie" },

  /* ===================== PHASE 3 (Movies) ===================== */
  "civil-war":                       { tmdbId: 271110,  mediaType: "movie" },
  "doctor-strange":                  { tmdbId: 284052,  mediaType: "movie" },
  "gotg-2":                          { tmdbId: 283995,  mediaType: "movie" },
  "spider-man-homecoming":           { tmdbId: 315635,  mediaType: "movie" },
  "thor-ragnarok":                   { tmdbId: 284053,  mediaType: "movie" },
  "black-panther":                   { tmdbId: 284054,  mediaType: "movie" },
  "infinity-war":                    { tmdbId: 299536,  mediaType: "movie" },
  "ant-man-wasp":                    { tmdbId: 363088,  mediaType: "movie" },
  "captain-marvel":                  { tmdbId: 299537,  mediaType: "movie" },
  "endgame":                         { tmdbId: 299534,  mediaType: "movie" },
  "far-from-home":                   { tmdbId: 429617,  mediaType: "movie" },

  /* ===================== PHASE 4 (Movies, Series & Special) ===================== */
  "wandavision":                     { tmdbId: 85271,   mediaType: "tv" },
  "falcon-winter-soldier":           { tmdbId: 88396,   mediaType: "tv" },
  "loki-s1":                         { tmdbId: 84958,   mediaType: "tv" },
  "black-widow":                     { tmdbId: 497698,  mediaType: "movie" },
  "what-if-s1":                      { tmdbId: 91363,   mediaType: "tv" },
  "shang-chi":                       { tmdbId: 566525,  mediaType: "movie" },
  "eternals":                        { tmdbId: 524434,  mediaType: "movie" },
  "hawkeye":                         { tmdbId: 88329,   mediaType: "tv" },
  "no-way-home":                     { tmdbId: 634649,  mediaType: "movie" },
  "moon-knight":                     { tmdbId: 92749,   mediaType: "tv" },
  "multiverse-of-madness":           { tmdbId: 453395,  mediaType: "movie" },
  "ms-marvel":                       { tmdbId: 92782,   mediaType: "tv" },
  "love-and-thunder":                { tmdbId: 616037,  mediaType: "movie" },
  "she-hulk":                        { tmdbId: 92783,   mediaType: "tv" },
  "wakanda-forever":                 { tmdbId: 505642,  mediaType: "movie" },
  "gotg-holiday-special":            { tmdbId: 774752,  mediaType: "movie" },

  /* ===================== PHASE 5 (Movies & Series) ===================== */
  "quantumania":                     { tmdbId: 640146,  mediaType: "movie" },
  "gotg-3":                          { tmdbId: 447365,  mediaType: "movie" },
  "secret-invasion":                 { tmdbId: 114472,  mediaType: "tv" },
  "loki-s2":                         { tmdbId: 84958,   mediaType: "tv" },
  "the-marvels":                     { tmdbId: 609681,  mediaType: "movie" },
  "echo":                            { tmdbId: 122226,  mediaType: "tv" },
  "deadpool-wolverine":              { tmdbId: 533535,  mediaType: "movie" },
  "agatha-all-along":                { tmdbId: 138501,  mediaType: "tv" },
  "friendly-neighborhood-spider-man":{ tmdbId: 138503,  mediaType: "tv" },
  "brave-new-world":                 { tmdbId: 822119,  mediaType: "movie" },
  "daredevil-born-again":            { tmdbId: 202555,  mediaType: "tv" },
  "thunderbolts":                    { tmdbId: 986056,  mediaType: "movie" },

  /* ===================== PHASE 6 (Movies) ===================== */
  "fantastic-four":                  { tmdbId: 617126,  mediaType: "movie" },
  "spider-man-brand-new-day":        { tmdbId: 969681,  mediaType: "movie" },
  "doomsday":                        { tmdbId: 1003596, mediaType: "movie" },
  "secret-wars":                     { tmdbId: 1003598, mediaType: "movie" }
};
