import test from "node:test";
import assert from "node:assert/strict";
import { contentRows, totals, roomTotals } from "../js/contents-rows.mjs";

test("rows carry sizes, contents and totals per room", () => {
  const text = { named: (x) => x.name, kind: (k) => k, material: (m) => m, noRoom: "none" };
  const nodes = [{ id: "n1", total: 3 }, { id: "n2", parent: "n1", name: "Drawer", total: 3 }];
  const rows = contentRows([{ id: "a", name: "Desk", room: "r", node: "n1", width: 1000, depth: 500, height: 800 }, { id: "b", name: "Box", width: 100, depth: 100, height: 100 }], [{ id: "r", name: "Study" }], nodes, text);
  assert.deepEqual([rows[0].area, rows[0].volume, rows[0].things, rows[0].places, rows[1].room], [0.5, 0.4, 3, "Drawer", "none"]);
  assert.equal(totals(rows).pieces, 2);
  assert.deepEqual(roomTotals(rows).map((g) => [g.room, g.pieces]), [["Study", 1], ["none", 1]]);
});
