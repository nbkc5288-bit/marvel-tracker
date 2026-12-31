import test from "node:test";
import assert from "node:assert/strict";
import { WatchlistSync } from "../watchlist-sync.mjs";

class MemoryStorage {
  values = new Map();

  getItem(key) {
    return this.values.get(key) ?? null;
  }

  setItem(key, value) {
    this.values.set(key, value);
  }

  removeItem(key) {
    this.values.delete(key);
  }
}

function createSync(write = async () => {}) {
  const storage = new MemoryStorage();
  const errors = [];
  const sync = new WatchlistSync({
    storage,
    write,
    onError: error => errors.push(error)
  });
  return { sync, storage, errors };
}

function serverSnapshot(sync, uid, progress = {}, documentExists = true, localProgress = {}) {
  return sync.applyServerSnapshot(uid, {
    documentExists,
    progress,
    localProgress,
    fromCache: false,
    hasPendingWrites: false
  });
}

test("offline watched change waits for a server snapshot, then writes its title field", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push({ uid, changes }));
  sync.setUser("user-a");
  sync.recordChange("m1", true);

  assert.equal(sync.applyServerSnapshot("user-a", {
    progress: {},
    fromCache: true,
    hasPendingWrites: false
  }), null);
  await sync.flush();
  assert.deepEqual(writes, []);

  assert.deepEqual(serverSnapshot(sync, "user-a", { m0: true }), { m0: true, m1: true });
  await sync.flush();
  assert.deepEqual(writes, [{ uid: "user-a", changes: { m1: true } }]);
});

test("a cached snapshot after disconnect cannot flush new changes", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push(changes));
  sync.setUser("user-a");
  serverSnapshot(sync, "user-a", {});
  assert.equal(sync.applyServerSnapshot("user-a", {
    progress: { m1: true },
    fromCache: true,
    hasPendingWrites: false
  }), null);
  sync.recordChange("m2", true);
  await sync.flush();
  assert.deepEqual(writes, []);

  serverSnapshot(sync, "user-a", {});
  await sync.flush();
  assert.deepEqual(writes, [{ m2: true }]);
});

test("offline unwatched change is synchronized as false", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push(changes));
  sync.setUser("user-a");
  sync.recordChange("m1", false);
  assert.deepEqual(serverSnapshot(sync, "user-a", { m1: true, m2: true }), { m1: false, m2: true });

  await sync.flush();
  assert.deepEqual(writes, [{ m1: false }]);
});

test("multiple offline changes are retained and batched after reconnect", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push(changes));
  sync.setUser("user-a");
  sync.recordChange("m1", true);
  sync.recordChange("s2", false);
  assert.deepEqual(serverSnapshot(sync, "user-a", { m0: true }), {
    m0: true,
    m1: true,
    s2: false
  });

  await sync.flush();
  assert.deepEqual(writes, [{ m1: true, s2: false }]);
});

test("an existing cloud document takes precedence over stale local progress", () => {
  const { sync } = createSync();
  sync.setUser("user-a");
  sync.saveLocalProgress("user-a", { m1: true, m2: true });

  assert.deepEqual(serverSnapshot(sync, "user-a", { m1: false, m3: true }, true, { m1: true, m2: true }), {
    m1: false,
    m3: true
  });
});

test("a missing cloud document preserves and queues local progress for that user", async () => {
  const writes = [];
  const storage = new MemoryStorage();
  const sync = new WatchlistSync({
    storage,
    write: async (uid, changes) => writes.push({ uid, changes }),
    onError: error => assert.fail(error)
  });
  const localProgress = { m1: true, s2: false };
  sync.setUser("user-a");

  const resolvedProgress = serverSnapshot(sync, "user-a", {}, false, localProgress);
  assert.deepEqual(resolvedProgress, localProgress);
  sync.saveLocalProgress("user-a", resolvedProgress);
  await sync.flush();
  assert.deepEqual(writes, [{ uid: "user-a", changes: localProgress }]);
});

test("empty local progress does not create an empty Firestore write", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push(changes));
  sync.setUser("user-a");
  assert.deepEqual(serverSnapshot(sync, "user-a", {}, false, {}), {});

  await sync.flush();
  assert.deepEqual(writes, []);
});

test("a missing document for another account cannot import the previous account's local progress", async () => {
  const writes = [];
  const storage = new MemoryStorage();
  const sync = new WatchlistSync({
    storage,
    write: async (uid, changes) => writes.push({ uid, changes }),
    onError: error => assert.fail(error)
  });
  sync.saveLocalProgress("user-a", { m1: true });
  sync.setUser("user-b");

  assert.deepEqual(serverSnapshot(sync, "user-b", {}, false, { m1: true }), {});
  await sync.flush();
  assert.deepEqual(writes, []);
});

test("pending changes remain isolated and recoverable when switching accounts", async () => {
  const writes = [];
  const storage = new MemoryStorage();
  const sync = new WatchlistSync({
    storage,
    write: async (uid, changes) => writes.push({ uid, changes }),
    onError: error => assert.fail(error)
  });
  sync.setUser("user-a");
  sync.recordChange("m1", true);
  sync.setUser("user-b");
  sync.recordChange("m2", false);
  serverSnapshot(sync, "user-b", {});
  await sync.flush();

  const reopened = new WatchlistSync({
    storage,
    write: async (uid, changes) => writes.push({ uid, changes }),
    onError: error => assert.fail(error)
  });
  reopened.setUser("user-a");
  serverSnapshot(reopened, "user-a", {});
  await reopened.flush();

  assert.deepEqual(writes, [
    { uid: "user-b", changes: { m2: false } },
    { uid: "user-a", changes: { m1: true } }
  ]);
});

test("failed writes retain every pending title for a later retry", async () => {
  const writes = [];
  const storage = new MemoryStorage();
  let shouldFail = true;
  const sync = new WatchlistSync({
    storage,
    write: async (uid, changes) => {
      writes.push(changes);
      if (shouldFail) throw new Error("offline");
    },
    onError: () => {}
  });
  sync.setUser("user-a");
  sync.recordChange("m1", true);
  sync.recordChange("s2", false);
  serverSnapshot(sync, "user-a", {});

  await sync.flush();
  assert.deepEqual(JSON.parse(storage.getItem("marvel-tracker-pending-v1:user-a")), {
    m1: true,
    s2: false
  });

  shouldFail = false;
  await sync.flush();
  assert.deepEqual(writes, [{ m1: true, s2: false }, { m1: true, s2: false }]);
  assert.equal(storage.getItem("marvel-tracker-pending-v1:user-a"), null);
});

test("different-title updates from two devices merge without losing either field", async () => {
  const cloud = { "user-a": { progress: { m0: true } } };
  const write = async (uid, changes) => {
    await Promise.resolve();
    cloud[uid].progress = { ...cloud[uid].progress, ...changes };
  };
  const deviceA = createSync(write).sync;
  const deviceB = createSync(write).sync;
  deviceA.setUser("user-a");
  deviceB.setUser("user-a");
  serverSnapshot(deviceA, "user-a", cloud["user-a"].progress);
  serverSnapshot(deviceB, "user-a", cloud["user-a"].progress);
  deviceA.recordChange("m1", true);
  deviceB.recordChange("m2", false);

  await Promise.all([deviceA.flush(), deviceB.flush()]);
  assert.deepEqual(cloud["user-a"].progress, { m0: true, m1: true, m2: false });
});

test("in-flight writes neither duplicate nor discard a newer value for the same title", async () => {
  const writes = [];
  const resolveWrites = [];
  const { sync } = createSync((uid, changes) => new Promise(resolve => {
    writes.push(changes);
    resolveWrites.push(resolve);
  }));
  sync.setUser("user-a");
  sync.recordChange("m1", true);
  serverSnapshot(sync, "user-a", {});
  const firstFlush = sync.flush();
  sync.recordChange("m1", false);
  await sync.flush();
  assert.deepEqual(writes, [{ m1: true }]);

  resolveWrites[0]();
  await firstFlush;
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(writes, [{ m1: true }, { m1: false }]);

  resolveWrites[1]();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(writes, [{ m1: true }, { m1: false }]);
});

test("batch reset writes explicit false for all 54 legacy IDs and blocks stale cloud snapshots", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push({ uid, changes }));
  sync.setUser("user-a");

  const resetChanges = {};
  for (let i = 0; i < 39; i++) resetChanges[`m${i}`] = false;
  for (let i = 0; i < 15; i++) resetChanges[`s${i}`] = false;

  const count = sync.recordChanges(resetChanges);
  assert.equal(count, 54);

  // Stale snapshot claiming m0, m13, m38, s2 are still watched
  const resolved = serverSnapshot(sync, "user-a", { m0: true, m13: true, m38: true, s2: true });
  assert.equal(resolved.m0, false);
  assert.equal(resolved.m13, false);
  assert.equal(resolved.m38, false);
  assert.equal(resolved.s2, false);

  await sync.flush();
  assert.equal(writes.length, 1);
  assert.equal(Object.keys(writes[0].changes).length, 54);
  assert.equal(writes[0].changes.m0, false);
  assert.equal(writes[0].changes.m13, false);
  assert.equal(writes[0].changes.m38, false);
});

test("batch import preserves explicit false overrides and ignores invalid or non-legacy keys", async () => {
  const writes = [];
  const { sync } = createSync(async (uid, changes) => writes.push(changes));
  sync.setUser("user-a");

  const count = sync.recordChanges({
    m0: true,
    m13: false,
    m38: true,
    "secret-wars": true,
    invalidKey: true,
    m1: "true"
  });
  assert.equal(count, 3);

  const resolved = serverSnapshot(sync, "user-a", { m13: true, m2: true });
  assert.deepEqual(resolved, { m0: true, m13: false, m38: true, m2: true });

  await sync.flush();
  assert.deepEqual(writes, [{ m0: true, m13: false, m38: true }]);
});

test("offline batch import/reset persists queue and flushes after reconnect", async () => {
  const writes = [];
  const storage = new MemoryStorage();
  let fail = true;
  const sync = new WatchlistSync({
    storage,
    write: async (uid, changes) => {
      writes.push(changes);
      if (fail) throw new Error("offline");
    },
    onError: () => {}
  });
  sync.setUser("user-a");
  sync.recordChanges({ m0: true, m13: false, s2: true });
  serverSnapshot(sync, "user-a", { m0: false, m13: true });

  await sync.flush();
  assert.deepEqual(JSON.parse(storage.getItem("marvel-tracker-pending-v1:user-a")), {
    m0: true,
    m13: false,
    s2: true
  });

  fail = false;
  await sync.flush();
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1], { m0: true, m13: false, s2: true });
  assert.equal(storage.getItem("marvel-tracker-pending-v1:user-a"), null);
});
