// The furniture side of the floor plan tab: pick a piece per room, edit, move, rotate, duplicate and delete. The server checks
// every change; this file draws and sends.
import { html, nothing, live } from "/shared/js/view.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { nudge, turned, copyName, kindIds, kindLabel, kindDefaults, materialIds, materialLabel } from "/shared/js/floorplan-furniture.mjs";
import { numberField } from "/shared/js/number-field.mjs";
import { checkPiece, doorWidth } from "/shared/js/floorplan-checks.mjs";
import { displayName, nameKey } from "/shared/js/display-name.mjs";
import { createRecordHistory } from "/shared/js/record-history.mjs";
import { t as tl, locale } from "./i18n.mjs";

const SAVE_AFTER_MS = 300;
// The server's limits (lib/plan.mjs, PLAN_LIMITS): most pieces, and sizes in cm with where the slider ends.
const MOST_PIECES = 400;
const SIZES = { width: [0.5, 800, 300], depth: [0.5, 800, 300], height: [0.5, 800, 300], z: [0, 400, 250] };
// Changes of one piece closer together than this are one undo step (a run of arrow keys).
const SAME_STEP_MS = 1000;
const FIELDS = ["name", "nameEn", "nameNl", "room", "x", "y", "width", "depth", "height", "rotation", "z", "kind", "material"];
const bodyOf = (f) => ({ ...Object.fromEntries(FIELDS.map((k) => [k, f[k]])), room: f.room || null });

/** @param {{ P: any, send: Function, render: () => void, openPlace: (type: string, id: string) => void, things: (node: string) => number }} page */
export function createFurniturePanel({ P, send, render, openPlace, things }) {
  const lang = () => (locale().startsWith("nl") ? "nl" : "en");
  const pieceOf = (id) => P.data.furniture.find((f) => f.id === id);
  const named = (thing) => displayName(thing, lang());
  const pending = new Map();
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timer;

  const history = createRecordHistory({
    change: (id, values) => change(id, values, false),
    create: async (body) => (await send("POST", "plan/furniture", body))?.piece.id ?? null,
    remove: async (id) => { pending.delete(id); if (P.piece === id) { P.piece = null; P.form = null; } return !!(await send("DELETE", `plan/furniture/${id}`)); },
  });
  let step = 0, last = 0, lastId = "";

  /** Moves and turns show at once and are saved together a moment later. */
  function change(id, changes, keep = true) {
    const piece = pieceOf(id);
    if (!piece) return;
    if (keep) {
      if (id !== lastId || Date.now() - last > SAME_STEP_MS) step++;
      last = Date.now(); lastId = id;
      const before = Object.fromEntries(Object.keys(changes).map((k) => [k, piece[k]]));
      history.changed(id, named(piece), before, changes, `${step}:${id}:${Object.keys(changes).join()}`);
    }
    Object.assign(piece, changes);
    if (P.piece === id && P.form) Object.assign(P.form, changes);
    pending.set(id, { ...pending.get(id), ...changes });
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_AFTER_MS);
    render();
  }
  async function flush() {
    if (P.busy) { timer = setTimeout(flush, SAVE_AFTER_MS); return; }
    const [next] = pending;
    if (!next) return;
    pending.delete(next[0]);
    await send("PUT", `plan/furniture/${next[0]}`, next[1]);
    if (pending.size) flush();
  }
  async function undo() { lastId = ""; await history.undo(); render(); }
  async function redo() { lastId = ""; await history.redo(); render(); }
  /** What the bar and the keys of the viewer ask for on the picked piece. */
  function act(action, id) {
    const piece = pieceOf(id);
    if (action === "deselect") return close();
    if (!piece) return;
    const full = { ...piece, room: piece.room ?? "" };
    if (action === "rotate-left" || action === "rotate-right") return change(id, { rotation: turned(Number(piece.rotation) || 0, action === "rotate-left" ? 90 : -90) });
    if (action === "duplicate") return duplicate(full);
    if (action === "delete") return remove(full);
    edit(piece);
    document.querySelector(".plan-side")?.scrollIntoView({ block: "nearest" });
  }
  /** A drag or an arrow key in the 2D view. */
  function move(id, x, y) {
    if (P.piece !== id) edit(pieceOf(id));
    change(id, { x, y });
  }

  function add() {
    const room = P.data.plan.rooms.find((r) => r.id === P.room) ?? P.data.plan.rooms[0];
    const xs = room.poly.map((p) => p[0]), ys = room.poly.map((p) => p[1]);
    P.piece = null;
    P.form = { name: "", label: "", room: room.id, x: Math.round((Math.min(...xs) + Math.max(...xs)) / 2), y: Math.round((Math.min(...ys) + Math.max(...ys)) / 2), rotation: 0, kind: "box", ...kindDefaults("box") };
    render();
  }
  function edit(f) {
    if (!f) return;
    P.piece = f.id; P.room = f.room; P.form = { ...f, label: named(f), room: f.room ?? "" };
    render();
  }
  function close() { P.piece = null; P.form = null; render(); }
  /** A new piece follows the pointer: it takes the room it lies in. */
  function place(x, y) {
    const f = P.form;
    if (!f || f.id) return;
    const inside = (poly) => poly.reduce((odd, a, i) => { const b = poly[(i + 1) % poly.length]; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? !odd : odd; }, false);
    Object.assign(f, { x, y, room: P.data.plan.rooms.find((r) => inside(r.poly))?.id ?? f.room });
    render();
  }
  /** A size from the panel (mm): a stored piece is saved like a move, a new one only changes its preview. */
  function resize(key, mm) {
    const f = P.form;
    if (f.id) return change(f.id, { [key]: mm });
    f[key] = mm;
    render();
  }
  /** What is wrong with where the piece in the form stands, in words. */
  function notes(f) {
    const piece = { ...f, id: f.id ?? "ghost" };
    for (const k of ["x", "y", "width", "depth", "height", "rotation", "z"]) { piece[k] = Number(f[k] ?? 0); if (!Number.isFinite(piece[k])) return nothing; }
    const found = checkPiece(piece, { plan: P.data.plan, pieces: P.data.furniture, doorHeight: P.data.settings.door });
    const list = [
      found.pieces.length ? tl("fp_overlaps", { names: found.pieces.map(named).join(", ") }) : "",
      found.wall ? tl("fp_inWall") : "",
      found.doors.length ? tl("fp_blocksDoor", { n: found.doors.length }) : "",
      found.fits ? "" : tl("fp_noFit", { width: Math.round(Math.max(...found.narrow.map(doorWidth)) / 10) }),
    ].filter(Boolean);
    return html`<div class="ui-stack plan-wide" role="status">${list.length ? list.map((text) => html`<span class="badge badge--sm badge--warn">${text}</span>`) : html`<span class="badge badge--sm">${tl("fp_fine")}</span>`}</div>`;
  }
  async function save() {
    const f = P.form;
    pending.delete(f.id);
    // A known piece keeps its name (the key of an import); what is typed is its name in this language.
    const old = f.id && pieceOf(f.id);
    if (!old) f.name = f.label;
    else if (f.label !== named(old)) f[nameKey(lang())] = f.label;
    const r = await send(f.id ? "PUT" : "POST", f.id ? `plan/furniture/${f.id}` : "plan/furniture", bodyOf(f), tl("saved"));
    if (r) { if (!f.id) history.added(r.piece.id, named(r.piece), bodyOf(r.piece)); P.piece = r.piece.id; P.form = null; render(); }
  }
  async function duplicate(f) {
    const beside = P.data.furniture.filter((x) => (x.room ?? "") === f.room);
    const name = copyName(f.name, beside.map((x) => x.name));
    const names = Object.fromEntries(["nameEn", "nameNl"].filter((k) => f[k]).map((k) => [k, copyName(f[k], beside.map((x) => x[k] ?? ""))]));
    const body = { ...bodyOf(f), ...names, name, x: Number(f.x) + 100, y: Number(f.y) - 100 };
    const r = await send("POST", "plan/furniture", body, tl("saved"));
    if (r) { history.added(r.piece.id, name, body); edit(pieceOf(r.piece.id)); }
  }
  async function remove(f) {
    if (!(await ask({ title: tl("deleteName", { name: named(f) }), text: tl("furnitureDeleteText"), ok: tl("delete"), tone: "danger" }))) return;
    pending.delete(f.id);
    P.piece = null; P.form = null;
    const body = bodyOf({ ...pieceOf(f.id), room: f.room });
    if (await send("DELETE", `plan/furniture/${f.id}`, undefined, tl("deleted", { name: named(f) }))) { history.removed(f.id, named(f), body); render(); }
  }
  function rotate(by) {
    const f = P.form, rotation = turned(Number(f.rotation) || 0, by);
    if (f.id) return change(f.id, { rotation });
    f.rotation = rotation;
    render();
  }
  function setKind(kind) {
    const f = P.form;
    Object.assign(f, { kind }, f.id ? {} : kindDefaults(kind));
    render();
  }
  function onKey(e) {
    // Arrow keys on the rotate buttons move the piece too.
    const to = P.form?.id && nudge(P.form, e.key, e.shiftKey);
    if (to) { e.preventDefault(); change(P.form.id, to); }
  }

  function list() {
    const groups = [...P.data.plan.rooms.map((r) => [r.id, named(r)]), [null, tl("noRoom")]]
      .map(([id, name]) => ({ name, pieces: P.data.furniture.filter((f) => (f.room ?? null) === id) })).filter((g) => g.pieces.length);
    return html`<label class="field"><span class="field__label">${tl("pickFurniture", { n: P.data.furniture.length })}</span>
      <select class="select" @change=${(e) => (e.target.value ? edit(pieceOf(e.target.value)) : close())}>
        <option value="" .selected=${live(!P.piece)}>–</option>
        ${groups.map((g) => html`<optgroup label=${g.name}>${g.pieces.map((f) => html`<option value=${f.id} .selected=${live(f.id === P.piece)}>${named(f)}</option>`)}</optgroup>`)}
      </select></label>`;
  }

  function form() {
    const f = P.form;
    const size = (label, key) => { const [min, max, sliderMax] = SIZES[key]; return html`<div class="plan-wide">${numberField({ label, sliderLabel: `${label} ${tl("fp_slider")}`, value: Number(f[key] ?? 0) / 10, min, max, sliderMax, step: 0.5, unit: "cm", id: `fp-size-${key}`, hint: tl("fp_range", { min, max }), onChange: (v) => resize(key, Math.round(v * 10)) })}</div>`; };
    const full = P.data.furniture.length >= MOST_PIECES;
    const number = (label, key) => html`<label class="field"><span class="field__label">${label}</span><input class="input" type="number" step="1" required .value=${live(String(f[key]))} @input=${(e) => { f[key] = e.target.value; }}></label>`;
    const choose = (label, value, ids, text, on) => html`<label class="field"><span class="field__label">${label}</span><select class="select" @change=${(e) => on(e.target.value)}>${ids.map((id) => html`<option value=${id} .selected=${live(id === value)}>${text(id)}</option>`)}</select></label>`;
    return html`<form class="plan-fields" @submit=${(e) => { e.preventDefault(); save(); }}>
      <label class="field plan-wide"><span class="field__label">${tl("name")}</span><input class="input" required maxlength="80" .value=${live(f.label)} @input=${(e) => { f.label = e.target.value; render(); }}></label>
      <label class="field plan-wide"><span class="field__label">${tl("kindRoom")}</span><select class="select" @change=${(e) => { f.room = e.target.value; }}>${P.data.plan.rooms.map((r) => html`<option value=${r.id} .selected=${live(r.id === f.room)}>${named(r)}</option>`)}</select></label>
      ${choose(tl("shapeKind"), f.kind, kindIds(), (id) => kindLabel(id, lang()), setKind)}
      ${choose(tl("material"), f.material, materialIds(), (id) => materialLabel(id, lang()), (v) => { f.material = v; })}
      ${f.id ? nothing : html`<p class="small muted plan-wide">${tl("fp_placeHint")}</p>`}
      ${size(tl("fp_width"), "width")}${size(tl("fp_depth"), "depth")}${size(tl("fp_height"), "height")}${size(tl("fp_offFloor"), "z")}${notes(f)}
      ${number(tl("posX"), "x")}${number(tl("posY"), "y")}${number(tl("rotationDeg"), "rotation")}
      <div class="cluster plan-wide" role="group" aria-label=${tl("rotationDeg")} @keydown=${onKey}>${[90, 15, -15, -90].map((by) => html`<button class="btn btn--sm" type="button" title=${tl("rotateBy", { deg: by })} aria-label=${tl("rotateBy", { deg: by })} @click=${() => rotate(by)}>${by > 0 ? "↺" : "↻"} ${Math.abs(by)}°</button>`)}</div>
      <div class="cluster plan-wide"><button class="btn btn--sm btn--primary" type="submit" ?disabled=${!f.label.trim()}>${tl("save")}</button>
        <button class="btn btn--sm btn--ghost" type="button" @click=${close}>${tl("cancel")}</button>
        ${f.id ? html`<button class="btn btn--sm" type="button" @click=${() => openPlace("furniture", f.id)}>${tl("thingsInRoom", { n: things(f.node) })}</button>
          <button class="btn btn--sm" type="button" ?disabled=${full} @click=${() => duplicate(f)}>${tl("duplicate")}</button>
          <button class="btn btn--sm btn--danger" type="button" @click=${() => remove(f)}>${tl("delete")}</button>` : nothing}</div>
      ${f.label.trim() ? nothing : html`<p class="small muted plan-wide">${tl("fp_needName")}</p>`}</form>`;
  }

  const panel = () => html`<section class="ui-card ui-card--pad" aria-label=${tl("furniture")}><div class="cluster"><h2 class="grow">${tl("furniture")}</h2><button class="btn btn--sm btn--ghost" type="button" title=${history.canUndo() ? tl("undoMove") : tl("fp_nothingUndo")} ?disabled=${!history.canUndo()} @click=${undo}>${tl("undoMove")}</button><button class="btn btn--sm btn--ghost" type="button" title=${history.canRedo() ? tl("redoMove") : tl("fp_nothingRedo")} ?disabled=${!history.canRedo()} @click=${redo}>${tl("redoMove")}</button><button class="btn btn--sm" type="button" ?disabled=${P.data.furniture.length >= MOST_PIECES} @click=${add}>${tl("addFurniture")}</button></div>
    ${P.data.furniture.length >= MOST_PIECES ? html`<p class="small muted">${tl("fp_full", { n: MOST_PIECES })}</p>` : nothing}
    ${P.data.furniture.length ? list() : html`<p class="small muted">${tl("noFurnitureYet")}</p>`}
    ${P.form ? form() : nothing}</section>`;

  return { panel, edit, move, undo, redo, act, place };
}
