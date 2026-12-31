# Marvel Watchlist

The homepage is the Antigravity Marvel Watchlist experience. It is a static site made up of `index.html`, `styles.css`, `data.js`, `app.js`, and the local images in `assets/`. Open it through a local web server or deploy it to Vercel; no package installation or build step is required. Posters are fetched on demand from Wikipedia's public API and cached in the browser.

Watch progress is saved locally and can be synchronized with the existing Firebase Authentication and Firestore integration using **Google Sync**. The integration keeps the existing `users/{uid}/data/watchlist` document and progress field format, so existing account data remains compatible. Other watchlist details (ratings, notes, priorities, and custom entries) remain local to the browser.

Streaming links perform a live country-specific lookup; they do not guarantee a title is included in a subscription.

## Vercel deployment

This is a static site — no build step, no install step, and no server code. It deploys to Vercel as-is.

1. Push this repository to GitHub (see commands below).
2. In Vercel, click **Add New → Project** and import the GitHub repository.
3. Leave the framework preset as **Other / Static**. Build Command: leave empty. Output Directory: leave empty (or `public` — unused).
4. Root Directory: `.` (the repository root). The existing root `vercel.json` keeps the homepage fallback at `marvel-tracker/index.html` and routes the site's scripts, stylesheet, sync module, and assets from that folder.
5. Click **Deploy**.

### Firebase / Google sync

The existing Firebase web configuration and Firestore integration are in `firebase-sync.js`. Firebase Authentication and Firestore must remain enabled for the configured project. The sync bridge translates the new catalog's IDs to the existing `m0`/`s0` progress keys and retains the current Firestore document format. No Vercel environment variable or deployment setting is required for the static site.

Use the **Google Sync** button and the same Google account on each device. If Firebase reports an authorization error, check the existing Firebase Authentication authorized domains and Firestore security rules; this site does not change those settings.

Posters are loaded on demand from Wikipedia's public API and cached in your browser; streaming links open live provider searches for your selected country.
