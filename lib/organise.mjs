// Ordering advice from how often a thing is used and what kind of thing it is: often used goes within easy reach,
// rarely used goes out of the way, and one category is kept in one place. No files, no HTTP.
import { GROUPS, USES, categoryOf, pathOf } from "./model.mjs";

/** A place's own reach, else the one of the place around it. */
export function reachFor(by, id) {
  for (let n = by.get(id), g = 0; n && g < 50; n = by.get(n.parent), g++) if (n.reach) return n.reach;
  return "ok";
}
const roomOf = (by, id) => { let n = by.get(id); for (let g = 0; n?.parent && g < 50; g++) n = by.get(n.parent); return n?.id ?? null; };
const RANK = { easy: 0, ok: 1, hard: 2 };

export function organise(data, { limit = 50 } = {}) {
  const by = new Map(data.nodes.map((n) => [n.id, n]));
  const held = new Map();
  for (const it of data.items) held.set(it.node, (held.get(it.node) ?? 0) + 1);
  const boxes = data.nodes.filter((n) => n.kind === "container");

  // The best compartment with the wanted reach: the same room first, then the right purpose, then the emptiest.
  const target = (reach, category, from) => {
    const room = roomOf(by, from);
    let best = null, bestScore = -Infinity;
    for (const n of boxes) {
      if (n.id === from || reachFor(by, n.id) !== reach) continue;
      const score = (roomOf(by, n.id) === room ? 4 : 0) + (category && n.purpose.includes(category) ? 8 : category && n.purpose.length ? -2 : 0) - Math.min(held.get(n.id) ?? 0, 50) / 100;
      if (score > bestScore) { best = n; bestScore = score; }
    }
    return best;
  };

  const moves = [];
  for (const it of data.items) {
    if (moves.length >= limit) break;
    if (!by.has(it.node)) continue;
    const reach = reachFor(by, it.node), category = categoryOf(it);
    const want = it.use === "daily" && reach !== "easy" ? "easy" : it.use === "weekly" && reach === "hard" ? "easy" : it.use === "rarely" && reach === "easy" ? "hard" : null;
    if (!want) continue;
    const to = target(want, category, it.node);
    if (to) moves.push({ item: it.id, name: it.name, use: it.use, why: want === "easy" ? "closer" : "away", from: pathOf(data, it.node), to: { id: to.id, path: pathOf(data, to.id) } });
  }

  const spread = new Map();
  for (const it of data.items) {
    const category = categoryOf(it);
    if (!category || !by.has(it.node)) continue;
    const places = spread.get(category) ?? spread.set(category, new Map()).get(category);
    places.set(it.node, (places.get(it.node) ?? 0) + 1);
  }
  const split = [...spread].filter(([, places]) => places.size >= 3).map(([category, places]) => {
    const ordered = [...places].sort((a, b) => b[1] - a[1]);
    return { category, count: ordered.length, keep: pathOf(data, ordered[0][0]), others: ordered.slice(1, 5).map(([id]) => pathOf(data, id)) };
  });

  // Where each category is best kept: the compartments meant for it, easiest to reach first.
  const guide = Object.keys(GROUPS).map((category) => ({
    category,
    places: boxes.filter((n) => n.purpose.includes(category)).sort((a, b) => RANK[reachFor(by, a.id)] - RANK[reachFor(by, b.id)]).slice(0, 3)
      .map((n) => ({ id: n.id, reach: reachFor(by, n.id), path: pathOf(data, n.id) })),
  })).filter((g) => g.places.length);

  const uses = Object.fromEntries(USES.map((u) => [u, data.items.filter((i) => i.use === u).length]));
  return { moves, split, guide, items: data.items.length, unrated: data.items.filter((i) => !i.use).length, uses };
}
