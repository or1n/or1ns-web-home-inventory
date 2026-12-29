import { test } from "node:test";
import assert from "node:assert/strict";
import { inSpace, planOfSpace, spaceFinder } from "../lib/spaces.mjs";
import { viewPlan } from "../lib/plan.mjs";

const node = (id, parent = null) => ({ id, parent });
const annex = { id: "room-901", name: "Shed", width: 2000, depth: 3000, doorWidth: 800, x: 9000, y: 0, side: "south", node: "shed" };
const data = {
  nodes: [node("kitchen"), node("cupboard", "kitchen"), node("shed"), node("box", "shed")],
  items: [{ node: "cupboard" }, { node: "box" }],
  plan: { geometry: { bounds: [0, 0, 5000, 5000], walls: [], windows: [], doors: [], rooms: [{ id: "room-1", name: "Kitchen", poly: [] }], fixtures: [] }, annexes: [annex], settings: {}, furniture: [{ id: "a", room: "room-1" }, { id: "b", room: "room-901" }] },
};

test("places and things are split between the home and storage", () => {
  const of = spaceFinder(data);
  assert.equal(of("box"), "storage");
  assert.equal(of("cupboard"), "home");
  assert.deepEqual(inSpace(data, "storage").nodes.map((n) => n.id), ["shed", "box"]);
  assert.equal(inSpace(data, "home").items.length, 1);
  assert.equal(inSpace(data, ""), data);
});

test("each space has its own floor plan", () => {
  const home = viewPlan(data, "home"), storage = viewPlan(data, "storage");
  assert.deepEqual(home.plan.rooms.map((r) => r.id), ["room-1"]);
  assert.deepEqual(storage.plan.rooms.map((r) => r.id), ["room-901"]);
  assert.deepEqual(home.furniture.map((f) => f.id), ["a"]);
  assert.deepEqual(storage.furniture.map((f) => f.id), ["b"]);
  assert.equal(planOfSpace(data.plan, ""), data.plan);
});
