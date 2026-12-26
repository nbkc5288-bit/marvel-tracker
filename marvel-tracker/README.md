# Marvel Tracker Enhanced

Open `index.html` in a modern browser while connected to the internet. Movie and series poster thumbnails are fetched on demand from Wikipedia's public API and cached in your browser. If a title has no thumbnail, its initials remain as a fallback.

Progress is saved locally. To enable Google account sync, create a Firebase project, enable Google Authentication and Firestore, paste your Firebase web config into `index.html`, and publish the Firestore security rules described in the original setup instructions.

Streaming links perform a live country-specific lookup; they do not guarantee a title is included in a subscription.

## Vercel deployment

This is a static single-file site — no build step, no install step, and no server code. It deploys to Vercel as-is.

1. Push this repository to GitHub (see commands below).
2. In Vercel, click **Add New → Project** and import the GitHub repository.
3. Leave the framework preset as **Other / Static**. Build Command: leave empty. Output Directory: leave empty (or `public` — unused).
4. Root Directory: `.` (the repository root). `vercel.json` at the root routes all requests to `marvel-tracker/index.html`.
5. Click **Deploy**.

### Firebase / Google sync (optional scaffold)

The app contains a Firebase Google sign-in + Firestore sync scaffold in `index.html`. It is **disabled by default** (`configured` is `false`) and falls back to local browser storage, which works immediately with no setup.

To enable cloud sync:
1. Create a Firebase project, enable **Google Authentication** and **Firestore**, and register a web app to get your config (`apiKey`, `authDomain`, `projectId`, `appId`).
2. **Never commit real Firebase credentials to Git.** Replace the placeholder values in `index.html` only in your local copy before deploying, or inject them through your own build step.
3. In Vercel, configure any secrets under **Project Settings → Environment Variables** if your build process uses them. The tracker itself uses `localStorage` by default, so no environment variables are required to deploy or use the site.
4. Deploy, then click **Connect Google sync** and follow the README setup steps. Use the same Google account on each device for sync.

Posters are loaded on demand from Wikipedia's public API and cached in your browser; streaming links open live provider searches for your selected country.
