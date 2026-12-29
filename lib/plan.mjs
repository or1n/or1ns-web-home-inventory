// The floor plan of the home: the imported drawing, its settings, door states and furniture boxes. Rules only, no files and no HTTP.
// Stored in the profile's data as data.plan = { geometry: { bounds, walls, windows, doors, rooms, fixtures }, settings, furniture }.
// The drawing is untrusted: the shared reader caps it, and only room names, areas and shapes are kept (no title block or other text).
// A room or a furniture box can be linked to a place of the inventory tree (`node`), so things are kept in it the usual way.
import { decodeDxf, parseDxf, DXF_LIMITS } from "../../../shared/js/dxf.mjs";
import { planFromDxf } from "../../../shared/js/floorplan-build.mjs";
import { HEIGHTS, DOOR_STATES } from "../../../shared/js/floorplan-3d.mjs";
import { hasKind, hasMaterial, materialOfKind, withDefaults, kindDefaults } from "../../../shared/js/floorplan-furniture.mjs";
import { planOfSpace } from "./spaces.mjs";
import { withAnnexes, annexArea, ANNEX_SIDES, ANNEX_SIZE, ANNEX_DOOR } from "../../../shared/js/floorplan-annex.mjs";
import { newId, LIMITS } from "./model.mjs";

export const PLAN_BODY_LIMIT = Math.ceil(DXF_LIMITS.bytes * 4 / 3) + 1024;
export const NAME_KEYS = ["nameEn", "nameNl"];
export const PLAN_LIMITS = { furniture: 400, annexes: 10, rooms: 100, size: [5, 8000], z: [0, 4000], area: [0.1, 10000] };
export const SETTING_RANGES = { wall: [2000, 5000], door: [1500, 5000], sill: [0, 3000], head: [500, 5000] };

const str = (v, n) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
/** A number inside the range, else null. @param {unknown} v @param {number[]} range */
const num = (v, [lo, hi]) => { const n = typeof v === "number" || (typeof v === "string" && v.trim()) ? Number(v) : NaN; return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The names given per language, only those that were sent: an empty one clears it. */
const namesOf = (input) => Object.fromEntries(NAME_KEYS.filter((k) => input?.[k] !== undefined && input[k] !== null).map((k) => [k, str(input[k], LIMITS.name)]));
/** The names a record has, for a copy of it. */
const givenNames = (o) => Object.fromEntries(NAME_KEYS.filter((k) => o?.[k]).map((k) => [k, o[k]]));
/** Is a new language name already what another room is called in that language? */
const nameTaken = (plan, id, names) => geometryOf(plan).rooms.some((r) => r.id !== id && NAME_KEYS.some((k) => names[k] && sameName(r[k] || r.name, names[k])));
const TAKEN = { error: "There is already a room with that name" };

/**
 * The data with nameEn / nameNl on every inventory place linked to a room or a piece, as long as the place still has that
 * room's or piece's name (a place renamed by hand keeps its own). The stored data is not changed.
 */
export function localised(data) {
  if (!data.plan) return data;
  const linked = new Map([...geometryOf(data.plan).rooms, ...data.plan.furniture].filter((x) => x.node).map((x) => [x.node, x]));
  return { ...data, nodes: data.nodes.map((n) => { const x = linked.get(n.id); return x && sameName(x.name, n.name) ? { ...n, ...givenNames(x) } : n; }) };
}

/** What the page gets. */
export function viewPlan(data, space = "") {
  const p = data.plan && planOfSpace(data.plan, space);
  return p ? { plan: geometryOf(p), annexes: p.annexes ?? [], settings: p.settings, furniture: p.furniture.map(withDefaults) } : { plan: null, settings: { ...HEIGHTS }, furniture: [] };
}

/** Reads a drawing into data.plan. Settings, furniture, room notes and door states of an earlier import are kept. */
export function importDrawing(data, bytes) {
  let geometry;
  try { geometry = planFromDxf(parseDxf(decodeDxf(bytes)).entities); }
  catch (e) { return { error: e.message || "The drawing could not be read" }; }
  if (!geometry.rooms.length) return { error: "No rooms found: the drawing needs a closed outline with a name inside for every room" };
  if (geometry.rooms.length > PLAN_LIMITS.rooms) return { error: "Too many rooms" };
  delete geometry.codes;
  const old = data.plan;
  geometry.rooms = geometry.rooms.map((r) => {
    const before = old?.geometry.rooms.find((o) => sameName(o.name, r.name));
    return { ...r, ...givenNames(before), name: str(r.name, LIMITS.name), confirmed: before?.confirmed ?? true, area: before && !before.confirmed ? before.area : r.area, node: before?.node ?? null };
  });
  geometry.doors = geometry.doors.map((d) => {
    const before = old?.geometry.doors.find((o) => Math.hypot(o.hinge[0] - d.hinge[0], o.hinge[1] - d.hinge[1]) < 50);
    return { ...d, state: before?.state ?? "open" };
  });
  const annexes = old?.annexes ?? [];
  const roomId = (id) => { if (annexes.some((a) => a.id === id)) return id; const name = old?.geometry.rooms.find((r) => r.id === id)?.name; return (name && geometry.rooms.find((r) => sameName(r.name, name))?.id) || null; };
  data.plan = { geometry, annexes, settings: { ...HEIGHTS, ...old?.settings }, furniture: (old?.furniture ?? []).map((f) => ({ ...f, room: roomId(f.room) })) };
  return { rooms: geometry.rooms.length, doors: geometry.doors.length, windows: geometry.windows.length };
}

/** The drawing plus the rooms added by hand (with their names per language). */
const geometryOf = (plan) => {
  const g = withAnnexes(plan.geometry, plan.annexes);
  return { ...g, rooms: g.rooms.map((r) => { const a = annexOf(plan, r.id); return a ? { ...r, ...givenNames(a) } : r; }) };
};
const annexOf = (plan, id) => plan.annexes?.find((a) => a.id === id);

const NO_PLAN = { error: "Import a floor plan first", status: 404 };
const missing = { error: "Not found", status: 404 };

export function setSettings(data, input) {
  if (!data.plan) return NO_PLAN;
  const next = { ...data.plan.settings };
  for (const [key, range] of Object.entries(SETTING_RANGES)) {
    if (input?.[key] === undefined) continue;
    const n = num(input[key], range);
    if (n === null) return { error: `${key} must be from ${range[0]} to ${range[1]} mm` };
    next[key] = Math.round(n);
  }
  if (next.door > next.wall || next.head > next.wall) return { error: "Doors and windows cannot be higher than the walls" };
  if (next.sill >= next.head) return { error: "The window sill must be below the window head" };
  data.plan.settings = next;
  return { settings: next };
}

export function setRoom(data, id, input) {
  if (!data.plan) return NO_PLAN;
  const added = annexOf(data.plan, id);
  if (added) return changeAnnex(data, added, input);
  const room = data.plan.geometry.rooms.find((r) => r.id === id);
  if (!room) return missing;
  const next = /** @type {any} */ (namesOf(input));
  if (nameTaken(data.plan, id, next)) return TAKEN;
  if (input?.area !== undefined) {
    const a = num(input.area, PLAN_LIMITS.area);
    if (a === null) return { error: "The area must be a number of square metres" };
    next.area = Math.round(a * 10) / 10;
  }
  if (input?.confirmed !== undefined) {
    if (typeof input.confirmed !== "boolean") return { error: "confirmed must be true or false" };
    next.confirmed = input.confirmed;
  }
  Object.assign(room, next);
  return { room };
}

export function setDoor(data, id, state) {
  if (!data.plan) return NO_PLAN;
  const added = annexOf(data.plan, id.replace("door-", "room-"));
  const door = added ? null : data.plan.geometry.doors.find((d) => d.id === id);
  if (!door && !added) return missing;
  if (!DOOR_STATES.includes(state)) return { error: "A door is open, closed or removed" };
  if (added) added.doorState = state; else door.state = state;
  return { door: geometryOf(data.plan).doors.find((d) => d.id === id) };
}

/** Name, size, place and door of an added room, checked. The rest of the record stays. */
function cleanAnnex(input, plan) {
  const name = str(input.name, LIMITS.name);
  if (!name) return { error: "Give the room a name" };
  if (geometryOf(plan).rooms.some((r) => r.id !== input.id && sameName(r.name, name))) return { error: "There is already a room with that name" };
  const value = /** @type {any} */ ({ name, ...namesOf(input) });
  if (nameTaken(plan, input.id, value)) return TAKEN;
  const [x0, y0, x1, y1] = plan.geometry.bounds;
  const ranges = { width: ANNEX_SIZE, depth: ANNEX_SIZE, doorWidth: ANNEX_DOOR, x: [x0 - 30000, x1 + 30000], y: [y0 - 30000, y1 + 30000] };
  for (const [key, range] of Object.entries(ranges)) {
    const n = num(input[key], range);
    if (n === null) return { error: `${key} must be from ${range[0]} to ${range[1]} mm` };
    value[key] = Math.round(n);
  }
  if (!ANNEX_SIDES.includes(input.side)) return { error: "The door is on the north, south, east or west side" };
  value.side = input.side;
  if (input.confirmed !== undefined && typeof input.confirmed !== "boolean") return { error: "confirmed must be true or false" };
  value.confirmed = input.confirmed ?? false;
  return { value };
}

export function addRoom(data, input) {
  if (!data.plan) return NO_PLAN;
  const list = (data.plan.annexes ??= []);
  if (list.length >= PLAN_LIMITS.annexes) return { error: `At most ${PLAN_LIMITS.annexes} added rooms` };
  // Without a position the room goes beside the home, so it covers nothing.
  const b = geometryOf(data.plan).bounds;
  const r = cleanAnnex({ width: 2000, depth: 3000, doorWidth: 800, side: "south", x: b[2] + 600, y: b[1] + 100, ...input, id: undefined }, data.plan);
  if (r.error) return r;
  let n = 901;
  while (list.some((a) => a.id === `room-${n}`)) n++;
  const annex = { id: `room-${n}`, ...r.value, doorState: "open", node: null };
  list.push(annex);
  return { room: { id: annex.id, name: annex.name, area: annexArea(annex) } };
}

/** Moving an added room takes its furniture with it. */
function changeAnnex(data, annex, input) {
  if (input?.area !== undefined) return { error: "Change the width or depth of an added room" };
  const r = cleanAnnex({ ...annex, ...input, id: annex.id }, data.plan);
  if (r.error) return r;
  const dx = r.value.x - annex.x, dy = r.value.y - annex.y;
  if (dx || dy) for (const f of data.plan.furniture) if (f.room === annex.id) { f.x += dx; f.y += dy; }
  Object.assign(annex, r.value);
  return { room: { id: annex.id, name: annex.name, area: annexArea(annex) } };
}

/** An added room goes; its furniture stays without a room, and its place in the inventory stays. */
export function removeRoom(data, id) {
  if (!data.plan) return NO_PLAN;
  const i = data.plan.annexes?.findIndex((a) => a.id === id) ?? -1;
  if (i < 0) return missing;
  data.plan.annexes.splice(i, 1);
  for (const f of data.plan.furniture) if (f.room === id) f.room = null;
  return { ok: true };
}

function cleanPiece(input, plan) {
  const name = str(input?.name, LIMITS.name);
  if (!name) return { error: "Give the furniture a name" };
  const room = input.room ? String(input.room) : null;
  if (room && !geometryOf(plan).rooms.some((r) => r.id === room)) return { error: "That room does not exist" };
  const [x0, y0, x1, y1] = geometryOf(plan).bounds;
  const x = num(input.x, [x0 - 2000, x1 + 2000]), y = num(input.y, [y0 - 2000, y1 + 2000]);
  if (x === null || y === null) return { error: "The position is outside the home" };
  const size = {};
  for (const key of ["width", "depth", "height"]) {
    const n = num(input[key], PLAN_LIMITS.size);
    if (n === null) return { error: `${key} must be from ${PLAN_LIMITS.size[0]} to ${PLAN_LIMITS.size[1]} mm` };
    size[key] = Math.round(n);
  }
  const rotation = num(input.rotation ?? 0, [-360, 360]);
  if (rotation === null) return { error: "The rotation must be from -360 to 360 degrees" };
  const kind = input.kind || "box";
  if (!hasKind(kind)) return { error: "That kind of furniture does not exist" };
  const material = input.material || materialOfKind(kind);
  if (!hasMaterial(material)) return { error: "That material does not exist" };
  const z = num(input.z ?? 0, PLAN_LIMITS.z);
  if (z === null) return { error: `The height off the floor must be from ${PLAN_LIMITS.z[0]} to ${PLAN_LIMITS.z[1]} mm` };
  return { value: { name, ...namesOf(input), room, x: Math.round(x), y: Math.round(y), ...size, rotation: Math.round(rotation), z: Math.round(z), kind, material } };
}

export function addPiece(data, input) {
  if (!data.plan) return NO_PLAN;
  if (data.plan.furniture.length >= PLAN_LIMITS.furniture) return { error: `At most ${PLAN_LIMITS.furniture} pieces of furniture` };
  const r = cleanPiece(input, data.plan);
  if (r.error) return r;
  const piece = { id: newId(), ...r.value, node: null };
  data.plan.furniture.push(piece);
  return { piece };
}

export function changePiece(data, id, input) {
  if (!data.plan) return NO_PLAN;
  const piece = data.plan.furniture.find((f) => f.id === id);
  if (!piece) return missing;
  const r = cleanPiece({ ...withDefaults(piece), ...input }, data.plan);
  if (r.error) return r;
  Object.assign(piece, r.value);
  return { piece };
}

const IMPORT_FIELDS = [...NAME_KEYS, "x", "y", "width", "depth", "height", "rotation", "z", "kind", "material"];
/**
 * Adds or updates many pieces at once. Each record names its room; name plus room is the key, so a second run changes nothing.
 * Missing size, z and material come from the kind (new piece) or stay (known piece). Any error: nothing is saved.
 * Every piece is linked to an inventory place. Call inside store.mutate, which drops the data on an error.
 */
export function importPieces(data, records) {
  if (!data.plan) return NO_PLAN;
  if (!Array.isArray(records) || !records.length || records.length > PLAN_LIMITS.furniture) return { error: `Send 1 to ${PLAN_LIMITS.furniture} pieces` };
  const seen = new Set(), pieces = [];
  let added = 0, updated = 0;
  for (const [i, rec] of records.entries()) {
    const name = str(rec?.name, LIMITS.name), fail = (why) => ({ error: `Piece ${i + 1} (${name || "no name"}): ${why}` });
    const room = geometryOf(data.plan).rooms.find((r) => sameName(r.name, str(rec?.room, LIMITS.name)));
    if (!room) return fail(`there is no room called "${str(rec?.room, LIMITS.name)}"`);
    const key = `${room.id} ${name.toLowerCase()}`;
    if (seen.has(key)) return fail("the same name is twice in this room");
    seen.add(key);
    const old = data.plan.furniture.find((f) => f.room === room.id && sameName(f.name, name));
    const given = Object.fromEntries(IMPORT_FIELDS.filter((k) => rec[k] !== undefined && rec[k] !== null).map((k) => [k, rec[k]]));
    const kind = given.kind ?? (old ? withDefaults(old).kind : "box");
    if (!hasKind(kind)) return fail("that kind of furniture does not exist");
    const r = cleanPiece({ ...(old ? withDefaults(old) : kindDefaults(kind)), ...given, kind, name, room: room.id }, data.plan);
    if (r.error) return fail(r.error);
    if (old) {
      if (Object.entries(r.value).some(([k, v]) => old[k] !== v)) updated++;
      Object.assign(old, r.value);
      pieces.push(old);
    } else {
      if (data.plan.furniture.length >= PLAN_LIMITS.furniture) return { error: `At most ${PLAN_LIMITS.furniture} pieces of furniture` };
      const piece = { id: newId(), ...r.value, node: null };
      data.plan.furniture.push(piece);
      pieces.push(piece);
      added++;
    }
  }
  for (const piece of pieces) { const r = placeFor(data, "furniture", piece.id); if (r.error) return r; }
  return { added, updated, total: data.plan.furniture.length };
}

/** The box goes; its place in the inventory (and the things in it) stays. */
export function removePiece(data, id) {
  if (!data.plan) return NO_PLAN;
  const i = data.plan.furniture.findIndex((f) => f.id === id);
  if (i < 0) return missing;
  data.plan.furniture.splice(i, 1);
  return { ok: true };
}

/** The inventory place of a room or a furniture box, made (or found by name) when there is none yet. */
export function placeFor(data, type, id) {
  if (!data.plan) return NO_PLAN;
  const has = (node) => !!node && data.nodes.some((n) => n.id === node);
  const make = (name, kind, parent) => {
    const found = data.nodes.find((n) => n.kind === kind && n.parent === parent && sameName(n.name, name));
    if (found) return found.id;
    if (data.nodes.length >= LIMITS.nodes) return null;
    const node = { id: newId(), name, kind, parent, location: "", tags: [], purpose: [], photo: null, note: "" };
    data.nodes.push(node);
    return node.id;
  };
  // An added room is rebuilt on every read, so its place is kept on its own record.
  const roomPlace = (room) => { const kept = annexOf(data.plan, room.id) ?? room; return has(kept.node) ? kept.node : (kept.node = make(kept.name, "room", null)); };
  const full = { error: `At most ${LIMITS.nodes} places` };
  if (type === "room") {
    const room = geometryOf(data.plan).rooms.find((r) => r.id === id);
    if (!room) return missing;
    const node = roomPlace(room);
    return node ? { node } : full;
  }
  const piece = data.plan.furniture.find((f) => f.id === id);
  if (!piece) return missing;
  if (has(piece.node)) return { node: piece.node };
  const room = geometryOf(data.plan).rooms.find((r) => r.id === piece.room);
  if (!room) return { error: "Give the furniture a room first" };
  const parent = roomPlace(room);
  piece.node = parent && make(piece.name, "furniture", parent);
  return piece.node ? { node: piece.node } : full;
}
