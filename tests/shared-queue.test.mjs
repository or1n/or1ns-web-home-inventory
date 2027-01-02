// Two stores on the same folder (the app and the hub's health import) must not lose each other's changes. Temp folders only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStore } from "../lib/store.mjs";

test("two stores on one folder save one after another", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "inventory-queue-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const app = createStore({ dir }), hub = createStore({ dir });
  const addTag = (store, tag) => store.mutate("main", async (d) => { await new Promise((r) => setTimeout(r, 10)); d.nodes.push({ id: tag }); });
  await Promise.all([addTag(app, "a"), addTag(hub, "b")]);
  assert.deepEqual(app.read("main").nodes.map((n) => n.id), ["a", "b"]);
});
