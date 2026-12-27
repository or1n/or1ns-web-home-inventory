// Furniture records and the bulk import, on the made-up two-room drawing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { importDrawing, addPiece, changePiece, viewPlan, importPieces, addRoom, setRoom, setDoor, removeRoom, placeFor, PLAN_LIMITS } from "../lib/plan.mjs";
import { emptyData } from "../lib/model.mjs";
import { syntheticDxf } from "../../../shared/js/floorplan.fixture.mjs";

const home = () => { const d = emptyData(); importDrawing(d, Buffer.from(syntheticDxf(), "latin1")); return d; };
const at = { name: "Unit", x: 1000, y: 1000, width: 600, depth: 400, height: 800 };

test("kind, material and height off the floor are checked; old pieces get defaults", () => {
  const d = home();
  const { piece } = addPiece(d, at);
  assert.deepEqual([piece.kind, piece.material, piece.z], ["box", "white", 0]);
  assert.match(addPiece(d, { ...at, kind: "rocket" }).error, /kind/);
  assert.match(addPiece(d, { ...at, material: "cheese" }).error, /material/);
  assert.match(addPiece(d, { ...at, z: 4001 }).error, /off the floor/);
  assert.equal(addPiece(d, { ...at, depth: 10 }).piece.depth, 10);
  assert.equal(PLAN_LIMITS.furniture, 400);
  delete piece.kind; delete piece.material; delete piece.z;
  assert.equal(viewPlan(d).furniture[0].kind, "box");
  assert.equal(changePiece(d, piece.id, { z: 900 }).piece.material, "white");
});

test("bulk import adds by room name, links places and can be run again", () => {
  const d = home();
  const records = [{ name: "Cabinet", room: "studio", x: 500, y: 500, kind: "base-cabinet" }, { name: "Cabinet", room: "Hal", x: 4000, y: 500, rotation: 90 }];
  assert.deepEqual(importPieces(d, records), { added: 2, updated: 0, total: 2 });
  const [first] = d.plan.furniture;
  assert.deepEqual([first.width, first.height, first.material], [600, 870, "light-wood"]);
  assert.ok(d.plan.furniture.every((f) => d.nodes.some((n) => n.id === f.node && n.kind === "furniture")));
  const places = d.nodes.length;
  assert.deepEqual(importPieces(d, records), { added: 0, updated: 0, total: 2 });
  assert.equal(d.nodes.length, places);
  assert.deepEqual(importPieces(d, [{ name: "cabinet", room: "Studio", height: 900 }]), { added: 0, updated: 1, total: 2 });
  assert.deepEqual([first.height, first.x, first.kind], [900, 500, "base-cabinet"]);
});

test("bulk import says which record is wrong", () => {
  const d = home(), ok = { name: "A", room: "Studio", x: 0, y: 0 };
  assert.match(importPieces(d, [{ ...ok, room: "Attic" }]).error, /Piece 1.*no room called "Attic"/);
  assert.match(importPieces(d, [ok, ok]).error, /Piece 2.*twice/);
  assert.match(importPieces(d, [{ name: "B", room: "Studio" }]).error, /position/);
  assert.match(importPieces(d, []).error, /1 to 400/);
  assert.match(importPieces(emptyData(), [ok]).error, /Import a floor plan/);
});

test("an added room: 6 m2, its own door and place, furniture moves with it, kept on a new import", () => {
  const d = home();
  const { room } = addRoom(d, { name: "Attic" });
  assert.deepEqual([room.id, room.area], ["room-901", 6]);
  assert.match(addRoom(d, { name: "attic" }).error, /already/);
  assert.match(addRoom(d, { name: "Shed", width: 10 }).error, /width/);
  const view = viewPlan(d), made = view.plan.rooms.find((r) => r.id === room.id);
  assert.ok(made.poly[0][0] > 5200);
  assert.equal(view.plan.doors.length, 2);
  const { piece } = addPiece(d, { ...at, room: room.id, x: made.poly[0][0] + 500, y: made.poly[0][1] + 500 });
  const x = piece.x;
  setRoom(d, room.id, { x: view.annexes[0].x + 100, width: 2500 });
  assert.equal(piece.x, x + 100);
  assert.equal(viewPlan(d).plan.rooms.at(-1).area, 7.5);
  assert.match(setRoom(d, room.id, { area: 9 }).error, /width or depth/);
  assert.equal(setDoor(d, "door-901", "closed").door.state, "closed");
  const { node } = placeFor(d, "room", room.id);
  assert.equal(placeFor(d, "room", room.id).node, node);
  importDrawing(d, Buffer.from(syntheticDxf(), "latin1"));
  assert.equal(viewPlan(d).plan.rooms.at(-1).node, node);
  assert.equal(viewPlan(d).furniture[0].room, room.id);
  assert.deepEqual(removeRoom(d, room.id), { ok: true });
  assert.equal(d.plan.furniture[0].room, null);
});
