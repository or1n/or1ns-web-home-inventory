import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanItem, cleanNode, categoryOf } from "../lib/model.mjs";
import { layoutFor, makeCompartments, reachOf } from "../lib/compartments.mjs";
import { organise } from "../lib/organise.mjs";

const node = (id, parent, kind, name, more = {}) => ({ id, parent, kind, name, tags: [], purpose: [], ...more });

test("reach follows the height above the floor", () => {
  assert.equal(reachOf(100), "hard");
  assert.equal(reachOf(450), "ok");
  assert.equal(reachOf(1100), "easy");
  assert.equal(reachOf(2200), "hard");
});

test("furniture gets the compartments of its kind", () => {
  assert.equal(layoutFor({ kind: "wardrobe", name: "BESTA 2x3 cabinet", height: 2020 }).length, 6);
  assert.equal(layoutFor({ kind: "wardrobe", name: "Wardrobe", height: 2360 }).length, 5);
  assert.deepEqual(layoutFor({ kind: "base-cabinet", name: "Base cabinet (sink)" }).map((c) => c[3]), [["cleaning"]]);
  assert.equal(layoutFor({ kind: "sofa" }).length, 0);
});

test("compartments are added once, with a reach and both names", () => {
  const data = { plan: { furniture: [{ node: "p1", kind: "nightstand", name: "Bedside", height: 600, z: 0 }] }, nodes: [node("r1", null, "room", "Bedroom"), node("p1", "r1", "furniture", "Bedside")], items: [] };
  assert.deepEqual(makeCompartments(data), { added: 2, pieces: 1 });
  assert.deepEqual(data.nodes.slice(2).map((n) => [n.nameNl, n.reach]), [["Lade", "ok"], ["Onderste plank", "hard"]]);
  assert.deepEqual(makeCompartments(data), { added: 0, pieces: 0 });
});

test("a thing keeps how often it is used and its category; wrong values are dropped", () => {
  const data = { nodes: [node("aaaaaaaaaaaa", null, "room", "Hall")] };
  const item = cleanItem({ name: "Drill", node: "aaaaaaaaaaaa", use: "rarely", category: "nope" }, data).value;
  assert.deepEqual([item.use, item.category, categoryOf(item)], ["rarely", "", "tools"]);
  assert.equal(cleanNode({ name: "Shelf", kind: "container", parent: "aaaaaaaaaaaa", reach: "easy" }, data).value.reach, "easy");
});

test("often used moves within reach, rarely used moves away, and a split category is reported", () => {
  const data = {
    nodes: [node("r", null, "room", "Hall"), node("easy", "r", "container", "Middle", { reach: "easy" }), node("low", "r", "container", "Bottom", { reach: "hard" }), node("x", "r", "container", "Box")],
    items: [{ id: "1", node: "low", name: "Charger", use: "daily" }, { id: "2", node: "easy", name: "Cable", use: "rarely" }, { id: "3", node: "x", name: "USB cable", use: "" }],
  };
  const r = organise(data);
  assert.deepEqual(r.moves.map((m) => [m.item, m.to.id, m.why]), [["1", "easy", "closer"], ["2", "low", "away"]]);
  assert.equal(r.split[0].category, "cables");
  assert.equal(r.unrated, 1);
});
