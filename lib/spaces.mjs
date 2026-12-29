// Two separate spaces: the home, and storage (the added rooms that are not in the drawing: an attic, a shed). A place
// belongs to storage when the room at the top of its tree is one of those. Pure: no files, no HTTP.

export const SPACES = ["home", "storage"];
/** The space asked for, or "" for everything. */
export const spaceParam = (url) => (SPACES.includes(url.searchParams.get("space")) ? url.searchParams.get("space") : "");

/** A function that says which space a place is in. */
export function spaceFinder(data) {
  const roots = new Set((data.plan?.annexes ?? []).map((a) => a.node).filter(Boolean));
  const by = new Map(data.nodes.map((n) => [n.id, n]));
  return (id) => {
    let n = by.get(id);
    for (let g = 0; n?.parent && by.has(n.parent) && g < 50; g++) n = by.get(n.parent);
    return n && roots.has(n.id) ? "storage" : "home";
  };
}

/** The places and things of one space; "" gives the data as it is. */
export function inSpace(data, space) {
  if (!space) return data;
  const of = spaceFinder(data);
  return { ...data, nodes: data.nodes.filter((n) => of(n.id) === space), items: data.items.filter((i) => of(i.node) === space) };
}

/** The floor plan of one space: the drawing without the added rooms, or the added rooms alone. */
export function planOfSpace(plan, space) {
  if (!space) return plan;
  const annexes = plan.annexes ?? [], added = new Set(annexes.map((a) => a.id));
  if (space === "home") return { ...plan, annexes: [], furniture: plan.furniture.filter((f) => !added.has(f.room)) };
  const a = annexes[0];
  const bounds = a ? [a.x, a.y, a.x + a.width, a.y + a.depth] : [0, 0, 1000, 1000];
  return { ...plan, geometry: { bounds, walls: [], windows: [], doors: [], rooms: [], fixtures: [] }, furniture: plan.furniture.filter((f) => added.has(f.room)) };
}
