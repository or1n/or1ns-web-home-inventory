// Shelves, drawers and rails inside the furniture of the floor plan: each becomes a container node with a suggested
// purpose and how easy it is to reach, worked out from its height above the floor. No files, no HTTP.
import { newId, LIMITS } from "./model.mjs";

/** Easy: between knee and eye height. Hard: on the floor or above reach. Heights in mm. */
export const reachOf = (mm) => (mm >= 600 && mm <= 1600 ? "easy" : mm >= 300 && mm <= 1950 ? "ok" : "hard");

// [English, Dutch, height as a share of the piece, purpose]
const WARDROBE = [
  ["Top shelf", "Bovenste plank", 0.93, []], ["Hanging rail", "Hangroede", 0.62, ["clothes"]], ["Middle shelf", "Middelste plank", 0.44, ["clothes"]],
  ["Drawers", "Lades", 0.27, ["clothes"]], ["Bottom", "Onderin", 0.07, []],
];
const BY_KIND = {
  "mirror-wardrobe": WARDROBE,
  "base-cabinet": [["Drawer", "Lade", 0.88, ["kitchen"]], ["Top shelf", "Bovenste plank", 0.55, ["kitchen"]], ["Bottom shelf", "Onderste plank", 0.18, ["kitchen"]]],
  "wall-cabinet": [["Bottom shelf", "Onderste plank", 0.18, []], ["Middle shelf", "Middelste plank", 0.5, []], ["Top shelf", "Bovenste plank", 0.82, []]],
  "low-cabinet": [["Top shelf", "Bovenste plank", 0.72, []], ["Bottom shelf", "Onderste plank", 0.25, []]],
  "shoe-rack": [["Top shelf", "Bovenste plank", 0.9, []], ["Bottom shelf", "Onderste plank", 0.25, []]],
  "coat-rack": [["Hooks", "Haken", 0.1, ["clothes"]], ["Top shelf", "Bovenste plank", 0.95, []]],
  nightstand: [["Drawer", "Lade", 0.8, []], ["Bottom shelf", "Onderste plank", 0.3, []]],
  "side-table": [["On top", "Bovenop", 1, []]],
  desk: [["On the desktop", "Op het bureaublad", 1, ["office"]], ["Under the desk", "Onder het bureau", 0.2, ["electronics", "cables"]]],
  vanity: [["Inside", "Binnenin", 0.4, ["medical"]]],
  fridge: [["Top shelf", "Bovenste plank", 0.88, []], ["Middle shelf", "Middelste plank", 0.7, []], ["Vegetable drawer", "Groentelade", 0.5, []], ["Freezer", "Vriezer", 0.2, []]],
  crate: [["In the crate", "In de krat", 0.5, []]],
  "wall-shelf": [["On the shelf", "Op de plank", 1, []]],
  rail: [["Hooks", "Haken", 0.5, []]],
  bed: [["Under the bed", "Onder het bed", 0.1, ["clothes"]]],
  counter: [["On the counter", "Op het aanrecht", 1, ["kitchen"]]],
};
const has = (text, re) => re.test(String(text || "").toLowerCase());
/** What a room usually keeps, for compartments without a purpose of their own. */
function roomPurpose(room) {
  if (has(room, /kitchen|keuken/)) return ["kitchen"];
  if (has(room, /bath|badkamer/)) return ["medical"];
  if (has(room, /bedroom|slaap/)) return ["clothes"];
  return [];
}

/** A cabinet named like "2x3" is a grid: 2 columns by 3 rows. */
function grid(name) {
  const m = /(\d)\s*x\s*(\d)/.exec(name);
  if (!m) return null;
  const cols = Number(m[1]), rows = Number(m[2]);
  if (cols < 1 || cols > 4 || rows < 1 || rows > 6) return null;
  const colName = (c) => (cols === 1 ? ["", ""] : c === 0 ? ["left ", "links "] : c === cols - 1 ? ["right ", "rechts "] : [`column ${c + 1} `, `kolom ${c + 1} `]);
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const [en, nl] = colName(c);
    const purpose = r === 0 ? ["documents"] : r === rows - 1 ? ["tools"] : ["electronics", "cables"];
    out.push([`Row ${r + 1} ${en}compartment`, `Rij ${r + 1} ${nl}vak`, 1 - (r + 0.5) / rows, purpose]);
  }
  return out;
}

/** The compartments a piece of furniture has. @returns {[string, string, number, string[]][]} */
export function layoutFor(piece, room = "") {
  const { kind, name = "", height = 0 } = piece;
  if (kind === "wardrobe") return /** @type {any} */ (grid(name) ?? (height >= 1500 ? WARDROBE : BY_KIND["low-cabinet"]));
  if (kind === "open-rack" || kind === "bookcase") {
    const n = Math.max(2, Math.min(6, Math.round(height / 350)));
    return Array.from({ length: n }, (_, i) => [`Shelf ${i + 1}`, `Plank ${i + 1}`, 1 - (i + 0.5) / n, kind === "bookcase" ? ["office", "games"] : []]);
  }
  if (kind === "base-cabinet" && has(name, /sink|gootsteen|spoel/)) return [["Under the sink", "Onder de gootsteen", 0.35, ["cleaning"]]];
  const list = /** @type {any[]} */ (BY_KIND[kind] ?? []);
  const fallback = kind === "wall-cabinet" || kind === "low-cabinet" || kind === "wall-shelf" || kind === "rail" ? roomPurpose(room) : [];
  return /** @type {any} */ (list.map(([en, nl, at, purpose]) => [en, nl, at, purpose.length ? purpose : fallback]));
}

/** Adds the compartments to every piece that has a place and no container in it yet. Nothing is removed or renamed. */
export function makeCompartments(data) {
  if (!data.plan) return { error: "Import a floor plan first", status: 404 };
  const filled = new Set(data.nodes.filter((n) => n.kind === "container").map((n) => n.parent));
  const places = new Set(data.nodes.map((n) => n.id));
  // An added room (an attic) is for long storage: everything there is out of the way.
  const annexes = new Set((data.plan.annexes ?? []).map((a) => a.node).filter(Boolean));
  const roomOf = new Map(data.nodes.map((n) => [n.id, n]));
  let added = 0, pieces = 0;
  for (const piece of data.plan.furniture) {
    if (!piece.node || !places.has(piece.node) || filled.has(piece.node)) continue;
    const room = roomOf.get(roomOf.get(piece.node)?.parent ?? "");
    const list = layoutFor(piece, room?.name);
    if (!list.length) continue;
    if (data.nodes.length + list.length > LIMITS.nodes) return { error: `At most ${LIMITS.nodes} places` };
    for (const [en, nl, at, purpose] of list) {
      const reach = room && annexes.has(room.id) ? "hard" : reachOf((piece.z ?? 0) + (piece.height ?? 0) * at);
      data.nodes.push({ id: newId(), parent: piece.node, kind: "container", name: en, nameEn: en, nameNl: nl, location: "", tags: [], purpose: [...purpose], photo: null, note: "", reach });
      added++;
    }
    filled.add(piece.node);
    pieces++;
  }
  return { added, pieces };
}

/** How many pieces would get compartments now. */
export function missingCompartments(data) {
  if (!data.plan) return 0;
  const copy = { plan: data.plan, nodes: [...data.nodes] };
  const r = makeCompartments(copy);
  return r.pieces ?? 0;
}
