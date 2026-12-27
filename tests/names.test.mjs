// Names per language on rooms and furniture (made-up data), and the server's Dutch sentences.
import { test } from "node:test";
import assert from "node:assert/strict";
import { importDrawing, addPiece, changePiece, importPieces, addRoom, setRoom, viewPlan, placeFor, localised } from "../lib/plan.mjs";
import { emptyData, search, pathOf, suggest } from "../lib/model.mjs";
import { errorText } from "../lib/messages.mjs";
import { materialIds, materialLabel } from "../../../shared/js/floorplan-furniture.mjs";
import { syntheticDxf } from "../../../shared/js/floorplan.fixture.mjs";

const bytes = () => Buffer.from(syntheticDxf(), "latin1");
const home = () => { const d = emptyData(); importDrawing(d, bytes()); return d; };

test("names per language are kept by update, bulk import and a new drawing import", () => {
  const d = home();
  importPieces(d, [{ name: "Unit", nameNl: "Kastje", room: "Studio", x: 500, y: 500 }]);
  const [piece] = d.plan.furniture;
  assert.equal(changePiece(d, piece.id, { height: 900 }).piece.nameNl, "Kastje");
  assert.deepEqual(importPieces(d, [{ name: "Unit", nameEn: "Cupboard", room: "Studio" }]), { added: 0, updated: 1, total: 1 });
  assert.deepEqual([piece.name, piece.nameEn, piece.nameNl], ["Unit", "Cupboard", "Kastje"]);
  const room = d.plan.geometry.rooms.find((r) => r.name === "Studio");
  setRoom(d, room.id, { nameNl: "Atelier" });
  assert.match(setRoom(d, d.plan.geometry.rooms.find((r) => r.name === "Hal").id, { nameNl: "atelier" }).error, /already/);
  importDrawing(d, bytes());
  assert.equal(viewPlan(d).plan.rooms.find((r) => r.name === "Studio").nameNl, "Atelier");
});

test("an added room can be named per language, and linked places show it in paths and search", () => {
  const d = home();
  const { room } = addRoom(d, { name: "Loft" });
  assert.equal(setRoom(d, room.id, { nameNl: "Vliering" }).error, undefined);
  assert.equal(viewPlan(d).plan.rooms.find((r) => r.id === room.id).nameNl, "Vliering");
  const { piece } = addPiece(d, { name: "Unit", nameNl: "Kastje", room: room.id, x: viewPlan(d).annexes[0].x, y: viewPlan(d).annexes[0].y, width: 500, depth: 400, height: 800 });
  const { node } = placeFor(d, "furniture", piece.id);
  const shown = localised(d);
  assert.deepEqual(pathOf(shown, node).map((p) => p.nameNl), ["Vliering", "Kastje"]);
  assert.equal(search(shown, "kastje")[0].nameNl, "Kastje");
  assert.equal(d.nodes[0].nameNl, undefined);
  d.nodes.find((n) => n.id === node).name = "Renamed";
  assert.equal(pathOf(localised(d), node).at(-1).nameNl, undefined);
});

test("errors, sorter reasons and materials come in Dutch", () => {
  assert.equal(errorText("width must be from 600 to 900 mm", "nl"), "De breedte moet 600 tot 900 mm zijn");
  assert.equal(errorText("Not found", "en"), "Not found");
  const d = { nodes: [{ id: "a", parent: null, kind: "container", name: "Box", tags: [], purpose: ["cables"] }], items: [] };
  assert.deepEqual(suggest(d, { name: "charger" }, { lang: "nl" })[0].why, ["kabels horen hier"]);
  for (const id of materialIds()) assert.notEqual(materialLabel(id, "nl"), "");
  assert.equal(materialLabel("fabric-dark", "nl"), "donkere stof");
});
