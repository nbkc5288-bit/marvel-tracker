const PENDING_KEY_PREFIX = "marvel-tracker-pending-v1:";
const USER_PROGRESS_KEY_PREFIX = "marvel-tracker-progress-v1:user:";
const PROGRESS_OWNER_KEY = "marvel-tracker-progress-owner-v1";
const TITLE_ID_PATTERN = /^[ms]\d+$/;

export class WatchlistSync {
  constructor({ storage, write, onError = console.error }) {
    this.storage = storage;
    this.write = write;
    this.onError = onError;
    this.uid = null;
    this.ready = false;
    this.queues = new Map();
    this.inFlight = new Set();
  }

  setUser(uid) {
    this.uid = uid || null;
    this.ready = false;
    if (this.uid && !this.queues.has(this.uid)) {
      this.queues.set(this.uid, this.readQueue(this.uid));
    }
  }

  getLocalProgress(uid, legacyProgress = {}) {
    const key = USER_PROGRESS_KEY_PREFIX + encodeURIComponent(uid);
    try {
      const stored = this.storage.getItem(key);
      if (stored !== null) return this.parseProgress(stored);
      const ownerUid = this.storage.getItem(PROGRESS_OWNER_KEY);
      if (ownerUid && ownerUid !== uid) return {};
      return this.isProgressObject(legacyProgress) ? legacyProgress : {};
    } catch (error) {
      this.onError(error);
      return {};
    }
  }

  saveLocalProgress(uid, progress) {
    if (!uid || !this.isProgressObject(progress)) return;
    const key = USER_PROGRESS_KEY_PREFIX + encodeURIComponent(uid);
    try {
      this.storage.setItem(key, JSON.stringify(progress));
      this.storage.setItem(PROGRESS_OWNER_KEY, uid);
    } catch (error) {
      this.onError(error);
    }
  }

  recordChange(id, value) {
    if (!this.uid || !TITLE_ID_PATTERN.test(id) || typeof value !== "boolean") return;
    const queue = this.getQueue(this.uid);
    queue[id] = value;
    this.persistQueue(this.uid);
  }

  recordChanges(changes) {
    if (!this.uid || !changes || typeof changes !== "object" || Array.isArray(changes)) return 0;
    const queue = this.getQueue(this.uid);
    let count = 0;
    for (const [id, value] of Object.entries(changes)) {
      if (TITLE_ID_PATTERN.test(id) && typeof value === "boolean") {
        queue[id] = value;
        count++;
      }
    }
    if (count > 0) this.persistQueue(this.uid);
    return count;
  }

  applyServerSnapshot(uid, { documentExists, progress, localProgress, fromCache, hasPendingWrites }) {
    if (!uid || uid !== this.uid) return null;
    if (fromCache || hasPendingWrites) {
      this.ready = false;
      return null;
    }

    this.ready = true;
    const cloudProgress = progress && typeof progress === "object" && !Array.isArray(progress)
      ? progress
      : {};
    const baseProgress = documentExists ? cloudProgress : this.getLocalProgress(uid, localProgress);
    const queue = this.getQueue(uid);
    if (!documentExists) {
      for (const [id, value] of Object.entries(baseProgress)) {
        if (TITLE_ID_PATTERN.test(id) && typeof value === "boolean" && !(id in queue)) {
          queue[id] = value;
        }
      }
      this.persistQueue(uid);
    }
    return { ...baseProgress, ...queue };
  }

  async flush() {
    const uid = this.uid;
    if (!uid || !this.ready || this.inFlight.has(uid)) return;

    const queue = this.getQueue(uid);
    const changes = { ...queue };
    if (!Object.keys(changes).length) return;

    this.inFlight.add(uid);
    let succeeded = false;
    try {
      await this.write(uid, changes);
      succeeded = true;
    } catch (error) {
      this.onError(error);
    } finally {
      this.inFlight.delete(uid);
      if (succeeded) {
        const currentQueue = this.getQueue(uid);
        for (const [id, value] of Object.entries(changes)) {
          if (currentQueue[id] === value) delete currentQueue[id];
        }
        this.persistQueue(uid);
        if (this.uid === uid && this.ready && Object.keys(currentQueue).length) {
          void this.flush();
        }
      }
    }
  }

  getQueue(uid) {
    if (!this.queues.has(uid)) this.queues.set(uid, this.readQueue(uid));
    return this.queues.get(uid);
  }

  readQueue(uid) {
    const key = PENDING_KEY_PREFIX + encodeURIComponent(uid);
    try {
      const stored = this.storage.getItem(key);
      const parsed = stored ? JSON.parse(stored) : {};
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Pending watchlist queue is not an object");
      }
      return Object.fromEntries(
        Object.entries(parsed).filter(([id, value]) => TITLE_ID_PATTERN.test(id) && typeof value === "boolean")
      );
    } catch (error) {
      this.onError(error);
      return {};
    }
  }

  isProgressObject(progress) {
    return progress && typeof progress === "object" && !Array.isArray(progress);
  }

  parseProgress(stored) {
    const parsed = JSON.parse(stored);
    if (!this.isProgressObject(parsed)) throw new Error("Local watchlist progress is not an object");
    return parsed;
  }

  persistQueue(uid) {
    const key = PENDING_KEY_PREFIX + encodeURIComponent(uid);
    const queue = this.getQueue(uid);
    try {
      if (Object.keys(queue).length) this.storage.setItem(key, JSON.stringify(queue));
      else this.storage.removeItem(key);
    } catch (error) {
      this.onError(error);
    }
  }
}
