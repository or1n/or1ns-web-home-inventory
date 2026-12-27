// The rows and totals of the furniture table: one row per piece with its sizes and what is in it. Pure.

/** @param {any[]} furniture @param {any[]} rooms @param {any[]} nodes places of the inventory, each with `total` things
 *  @param {{ named: (x: any) => string, kind: (id: string) => string, material: (id: string) => string, noRoom: string }} text */
export function contentRows(furniture, rooms, nodes, text) {
  const byId = new Map(nodes.map((n) => [n.id, n])), roomById = new Map(rooms.map((r) => [r.id, r]));
  return furniture.map((f) => {
    const room = roomById.get(f.room);
    return {
      id: f.id, roomId: room?.id ?? "", room: room ? text.named(room) : text.noRoom, name: text.named(f), kind: text.kind(f.kind), material: text.material(f.material),
      width: f.width, depth: f.depth, height: f.height, area: (f.width * f.depth) / 1e6, volume: (f.width * f.depth * f.height) / 1e9,
      things: byId.get(f.node)?.total ?? 0, places: nodes.filter((n) => f.node && n.parent === f.node).map((n) => n.name).join("; "),
    };
  });
}

/** Sums of a list of rows. */
export const totals = (rows) => rows.reduce((t, r) => ({ pieces: t.pieces + 1, area: t.area + r.area, volume: t.volume + r.volume, things: t.things + r.things }), { pieces: 0, area: 0, volume: 0, things: 0 });

/** Totals per room, in the order the rooms first appear. */
export function roomTotals(rows) {
  const groups = new Map();
  for (const r of rows) (groups.get(r.roomId) ?? groups.set(r.roomId, []).get(r.roomId)).push(r);
  return [...groups.values()].map((list) => ({ roomId: list[0].roomId, room: list[0].room, rows: list, ...totals(list) }));
}
