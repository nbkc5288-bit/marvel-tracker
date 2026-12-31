import { WatchlistSync } from "./watchlist-sync.mjs";

const firebaseConfig = {
  apiKey: "AIzaSyATfpGBFeYj0-CzFn5SC2MxzW87E89FqVk",
  authDomain: "marvel-tracker-3d514.firebaseapp.com",
  projectId: "marvel-tracker-3d514",
  storageBucket: "marvel-tracker-3d514.firebasestorage.app",
  messagingSenderId: "180876401428",
  appId: "1:180876401428:web:0038862a81fce9e4ba8001"
};
const configured = firebaseConfig.apiKey && firebaseConfig.projectId;
const googleButton = document.getElementById("googleBtn");
const syncStatus = document.getElementById("syncStatus");

let auth;
let db;
let user = null;
let cloudReady = false;
let watchlistUnsubscribe = null;
let signInWithPopup;
let signOut;
let GoogleAuthProvider;
let doc;
let setDoc;
let onAuthStateChanged;
let onSnapshot;
let watchlistSync;

function setStatus(message, title = message) {
  syncStatus.textContent = message;
  syncStatus.title = title;
}

googleButton.addEventListener("click", async () => {
  if (!configured || !auth) {
    setStatus("SYNC UNAVAILABLE", "Google sync could not be initialized. Reload to try again.");
    return;
  }
  try {
    if (user) await signOut(auth);
    else await signInWithPopup(auth, new GoogleAuthProvider());
  } catch (error) {
    console.error("Google sign-in failed:", error);
    setStatus("SIGN-IN FAILED", error.message);
  }
});

window.addEventListener("marvel-watchlist-progress-change", (event) => {
  if (!watchlistSync) return;
  const { id, value } = event.detail || {};
  watchlistSync.recordChange(id, value);
  if (cloudReady) void watchlistSync.flush();
});

window.addEventListener("marvel-watchlist-progress-batch", (event) => {
  if (!watchlistSync) return;
  const { changes } = event.detail || {};
  const recorded = watchlistSync.recordChanges(changes);
  if (recorded > 0 && cloudReady) void watchlistSync.flush();
});

async function initializeFirebaseSync() {
  if (!configured) {
    googleButton.disabled = true;
    setStatus("SYNC NOT CONFIGURED");
    return;
  }

  const [appSdk, authSdk, storeSdk] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js")
  ]);
  const app = appSdk.initializeApp(firebaseConfig);
  auth = authSdk.getAuth(app);
  db = storeSdk.getFirestore(app);
  ({ GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } = authSdk);
  ({ doc, setDoc, onSnapshot } = storeSdk);

  watchlistSync = new WatchlistSync({
    storage: localStorage,
    write: (uid, changes) => setDoc(
      doc(db, "users", uid, "data", "watchlist"),
      { progress: changes, updatedAt: new Date().toISOString() },
      { merge: true }
    ),
    onError: (error) => {
      console.error("Watchlist sync failed:", error);
      setStatus("SYNC PENDING", "Progress is saved on this device; cloud sync will retry.");
    }
  });

  onAuthStateChanged(auth, (nextUser) => {
    const previousUser = user;
    const previousProgress = window.MarvelWatchlist.getProgress();
    const accountChanged = (previousUser?.uid || null) !== (nextUser?.uid || null);
    cloudReady = false;

    if (watchlistUnsubscribe) {
      watchlistUnsubscribe();
      watchlistUnsubscribe = null;
    }
    if (accountChanged && previousUser) {
      watchlistSync.saveLocalProgress(previousUser.uid, previousProgress);
    }
    if (accountChanged && nextUser) {
      window.MarvelWatchlist.applyProgress({});
    }

    user = nextUser;
    watchlistSync.setUser(user?.uid || null);

    if (!user) {
      googleButton.textContent = "CONNECT GOOGLE SYNC";
      setStatus("SAVED ON DEVICE");
      return;
    }

    googleButton.textContent = "DISCONNECT GOOGLE";
    setStatus("CONNECTING…", `Signed in as ${user.email || "Google account"}`);
    const activeUser = user;
    const ref = doc(db, "users", activeUser.uid, "data", "watchlist");

    watchlistUnsubscribe = onSnapshot(ref, { includeMetadataChanges: true }, (snapshot) => {
      if (!user || user.uid !== activeUser.uid) return;
      const cloudData = snapshot.exists() ? snapshot.data() : {};
      const progress = watchlistSync.applyServerSnapshot(activeUser.uid, {
        documentExists: snapshot.exists(),
        progress: cloudData.progress,
        localProgress: accountChanged ? previousProgress : window.MarvelWatchlist.getProgress(),
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites
      });
      if (progress === null) {
        cloudReady = false;
        setStatus("CONNECTING…", "Waiting for confirmed cloud progress.");
        return;
      }

      window.MarvelWatchlist.applyProgress(progress);
      watchlistSync.saveLocalProgress(activeUser.uid, progress);
      cloudReady = true;
      setStatus("GOOGLE SYNC ON", `Synced as ${activeUser.email || "Google account"}`);
      void watchlistSync.flush();
    }, (error) => {
      console.error("Firestore watchlist listener failed:", error);
      cloudReady = false;
      setStatus("SYNC ERROR", error.message);
    });
  });
}

initializeFirebaseSync().catch((error) => {
  console.error("Firebase initialization failed:", error);
  googleButton.disabled = true;
  setStatus("SYNC UNAVAILABLE", error.message);
});
