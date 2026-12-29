// The floor plan tab: the shared viewer (2D and 3D) next to the rooms, doors, heights and furniture boxes. The server holds
// all data and checks every change; this file draws and sends.
import { html, draw, nothing } from "/shared/js/view.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { emptyState, errorBanner } from "/shared/js/data-states.mjs";
import { createFloorPlanViewer } from "/shared/js/floorplan-view.mjs";
import { segmented } from "/shared/js/segmented.mjs";
import { displayName } from "/shared/js/display-name.mjs";
import { historyKey } from "/shared/js/undo-stack.mjs";
import { libraryView } from "/shared/js/library-view.mjs";
import { call, libraryUrl } from "./api.mjs";
import { createFurniturePanel } from "./plan-furniture.mjs";
import { createRoomEditor } from "./plan-rooms.mjs";
import { createContentsPanel } from "./contents-view.mjs";
import { t as tl, locale } from "./i18n.mjs";

const MAX_BYTES = 2 * 1024 * 1024;
const VIEW_KEY = "home-inventory.plan-view";
/** How the plan was last looked at (walls, doors, rooms…); 3D the first time. */
function savedView() {
  try { const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? "{}"); return { mode: "3d", ...v, focus: Array.isArray(v.focus) ? v.focus : [], zoom: 1, panX: 0, panY: 0 }; }
  catch { return { mode: "3d" }; }
}

/** @param {{ space: () => string, nodes: () => any[], openPlace: (id: string) => void, reload: () => Promise<void>, status: (t: string) => void }} app */
export function createPlanPage(app) {
  const host = document.createElement("div");
  /** @type {{ data: any, room: string | null, piece: string | null, form: any, error: any, busy: boolean, side: string }} */
  const P = { data: null, room: null, piece: null, form: null, error: null, busy: false, side: "rooms" };
  const num = (v) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 1 }).format(v);
  const named = (x) => displayName(x, locale());
  const roomText = (r) => [named(r), `${num(r.area)} m²${r.confirmed ? "" : " ?"}`];
  let saveView;
  const viewer = createFloorPlanViewer({
    labels: {
      flat: tl("view2d"), solid: tl("view3d"), mode: tl("viewMode"), walls: tl("walls"), wallsSolid: tl("wallsSolid"), wallsCut: tl("wallsCut"), wallStyle: tl("wallStyle"), wallShown: tl("wallShown"), wallOpacity: tl("wallOpacity"), outline: tl("outline"), outlineAuto: tl("outlineAuto"), outlineStyle: tl("outlineStyle"), lineSolid: tl("lineSolid"), lineDashed: tl("lineDashed"), lineDotted: tl("lineDotted"), outlineWidth: tl("outlineWidth"), wallsGlass: tl("wallsGlass"), wallsOff: tl("wallsOff"),
      doors: tl("doors"), doorsShow: tl("doorsShow"), doorsGlass: tl("doorsGlass"), doorsOff: tl("doorsOff"), show: tl("show"), fittings: tl("fittings"), furniture: tl("furniture"),
      front: tl("fp_front"), iso: tl("fp_iso"), home: tl("fp_home"), saveHome: tl("fp_saveHome"), zoomSelected: tl("fp_zoomSelected"), dims: tl("fp_dims"), measure: tl("fp_measure"), total: tl("fp_total"), openDoors: tl("fp_openDoors"), showAll: tl("fp_showAll"), selected: tl("fp_selected"), turnLeft: tl("fp_turnLeft"), turnRight: tl("fp_turnRight"), duplicate: tl("duplicate"), remove: tl("delete"), info: tl("fp_info"), hide: tl("fp_hide"), only: tl("fp_only"), anyColour: tl("fp_anyColour"), slider: tl("fp_slider"),
      cube: tl("fp_cube"), cubeTop: tl("fp_cubeTop"), cubeFront: tl("fp_cubeFront"), cubeBack: tl("fp_cubeBack"), cubeLeft: tl("fp_cubeLeft"), cubeRight: tl("fp_cubeRight"),
      zoomIn: tl("zoomIn"), zoomOut: tl("zoomOut"), top: tl("topView"), reset: tl("resetView"), fullscreen: tl("fullScreen"), rooms: tl("rooms"), allRooms: tl("allRooms"), view: tl("floorPlan"),
    },
    camera: savedView(),
    onCamera: (cam) => { clearTimeout(saveView); saveView = setTimeout(() => { try { localStorage.setItem(VIEW_KEY, JSON.stringify({ mode: cam.mode, yaw: cam.yaw, pitch: cam.pitch, walls: cam.walls, wallHeight: cam.wallHeight, wallOpacity: cam.wallOpacity, wallEdge: cam.wallEdge, wallDash: cam.wallDash, wallLine: cam.wallLine, doors: cam.doors, items: cam.items, fixtures: cam.fixtures, focus: cam.focus, dims: cam.dims, openDoors: cam.openDoors, home: cam.home })); } catch { /* storage is full or off */ } }, 300); },
    roomText,
    pieceText: (f) => (things(f.node) ? `${named(f)} (${things(f.node)})` : named(f)),
    onRoom: (id) => { P.room = id; P.piece = null; P.form = null; P.side = "rooms"; render(); },
    onFurniture: (id) => { P.side = "furniture"; furniture.edit(P.data.furniture.find((f) => f.id === id)); },
    onPlace: (x, y) => furniture.place(x, y),
    onMove: (id, x, y) => { P.side = "furniture"; furniture.move(id, x, y); },
    onAction: (action, id) => { if (action !== "deselect") P.side = "furniture"; furniture.act(action, id); },
  });

  const fetchPlan = () => call("GET", `plan?space=${app.space()}`);
  let shown = "";
  async function load() {
    loadCards();
    if (shown !== app.space()) { shown = app.space(); Object.assign(P, { room: null, piece: null, form: null, side: "rooms" }); }
    try { P.data = await fetchPlan(); P.error = null; }
    catch (e) { P.error = e; }
    render();
  }
  /** One change on the server, then the plan again. */
  async function send(method, path, body, done) {
    if (P.busy) return null;
    P.busy = true; app.status(tl("saving"));
    try {
      const r = await call(method, path, body);
      P.data = await fetchPlan();
      app.status(tl("saved") + " " + new Date().toLocaleTimeString(locale()));
      if (done) toast(done, { tone: "good" });
      return r;
    } catch (e) {
      toast(`${tl("failSave")}: ${e.message}`, { tone: "bad" }); app.status(tl("failed", { what: tl("failSave") }));
      P.data = await fetchPlan().catch(() => P.data);   // show what is really stored, not the change that failed
      return null;
    }
    finally { P.busy = false; render(); }
  }

  async function importFile(e) {
    const input = e.target, file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > MAX_BYTES) return toast(tl("drawingTooBig"), { tone: "bad" });
    if (P.data?.plan && !(await ask({ title: tl("replacePlan"), text: tl("replacePlanText"), ok: tl("importDrawing") }))) return;
    app.status(tl("readingDrawing"));
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    P.room = null; P.piece = null; P.form = null;
    const r = await send("POST", "plan/import", { data: btoa(bin) });
    if (r) toast(tl("planImported", { rooms: r.rooms, doors: r.doors }), { tone: "good" });
  }

  const roomName = (id) => { const room = P.data.plan.rooms.find((r) => r.id === id); return room ? named(room) : null; };
  function doorName(d) {
    const [a, b] = d.between.map(roomName);
    if (a && a === b) return tl("cupboardIn", { room: a });
    return `${a ?? tl("outside")} – ${b ?? tl("outside")}`;
  }

  async function openPlace(type, id) {
    const r = await send("POST", "plan/place", { type, id });
    if (!r) return;
    await app.reload();
    app.openPlace(r.node);
  }
  const things = (node) => app.nodes().find((n) => n.id === node)?.total ?? 0;

  const furniture = createFurniturePanel({ P, send, render, openPlace, things });
  const rooms = createRoomEditor({ P, send, render });
  const contents = createContentsPanel({ P, nodes: app.nodes, render });

  // The Blender render of what is picked: a piece, a room, else the whole home.
  const library = libraryView({ lang: document.documentElement.lang.startsWith("nl") ? "nl" : "en", labels: { turn: tl("lib_turn"), loading: tl("lib_loading"), failed: tl("lib_failed"), views: tl("lib_views"), picture: tl("lib_picture"), measured: tl("lib_measured"), maker: tl("lib_maker"), estimated: tl("lib_estimated") } });
  const libraryFrom = { pictureUrl: libraryUrl, loadModel: async (name) => (await call("GET", `library/${name}`)).model };
  let cards = null;
  const loadCards = () => call("GET", "library").then((r) => { cards = r.items; render(); }).catch(() => { cards = []; });
  function renderCard() {
    const whole = app.space() === "home" ? "home" : P.data?.plan?.rooms[0]?.id;
    const ref = P.side === "furniture" ? P.piece : P.side === "rooms" && P.room ? P.room : whole;
    const entry = cards?.find((c) => c.ref === ref) ?? null;
    library.show(entry, libraryFrom);
    return entry ? html`<section class="ui-card ui-card--pad" aria-label=${tl("lib_render")}><h2>${tl("lib_render")}</h2>${library.el}</section>` : nothing;
  }

  /** Picks the furniture or room that is this place, or holds it, and centres the plan on it. */
  async function locate(node) {
    await load();
    if (!P.data?.plan) return false;
    for (let id = node, hops = 0; id && hops < 20; id = app.nodes().find((n) => n.id === id)?.parent, hops++) {
      const piece = P.data.furniture.find((f) => f.node === id);
      const room = P.data.plan.rooms.find((r) => r.node === id);
      if (piece) { P.side = "furniture"; furniture.edit(piece); viewer.show([piece.x, piece.y]); return true; }
      if (room) {
        P.room = room.id; P.piece = null; P.form = null; P.side = "rooms"; render();
        viewer.show(/** @type {[number, number]} */ ([0, 1].map((i) => room.poly.reduce((s, p) => s + p[i], 0) / room.poly.length)));
        return true;
      }
    }
    return false;
  }
  // On the document: after a delete the focus is no longer inside the tab.
  document.addEventListener("keydown", (e) => {
    const step = host.isConnected && !document.querySelector("dialog[open]") && historyKey(e);
    if (step) { e.preventDefault(); furniture[step](); }
  });

  const importControl = () => html`<label class="field"><span class="field__label">${tl("importDxf")}</span><input type="file" accept=".dxf" @change=${importFile} ?disabled=${P.busy}></label>`;

  function roomsPanel() {
    const list = P.data.plan.rooms, room = list.find((r) => r.id === P.room);
    return html`<section class="ui-card ui-card--pad" aria-label=${tl("rooms")}><div class="cluster"><h2 class="grow">${tl("rooms")}</h2>${app.space() === "storage" ? rooms.addButton() : nothing}</div>
      <div class="ui-stack">${list.map((r) => html`<button type="button" class="btn btn--sm plan-pick" aria-pressed=${r.id === P.room ? "true" : "false"} @click=${() => { P.room = r.id === P.room ? null : r.id; P.piece = null; P.form = null; render(); }}>
        <span class="grow">${named(r)}</span><span>${num(r.area)} m²</span>${r.confirmed ? nothing : html`<span class="badge badge--sm badge--warn">${tl("notMeasured")}</span>`}</button>`)}</div>
      ${room ? html`<div class="plan-detail"><h3>${named(room)}</h3>
        ${rooms.isAdded(room.id) ? rooms.of(room.id) : html`${rooms.rename(room)}<label class="field"><span class="field__label">${tl("areaM2")}</span><input class="input" type="number" min="0.1" step="0.1" .value=${String(room.area)} @change=${(e) => send("PUT", `plan/rooms/${room.id}`, { area: e.target.value }, tl("saved"))}></label>`}
        <label class="check"><input type="checkbox" .checked=${room.confirmed} @change=${(e) => send("PUT", `plan/rooms/${room.id}`, { confirmed: e.target.checked }, tl("saved"))}> ${tl("measured")}</label>
        <div class="cluster"><button class="btn btn--sm" type="button" @click=${() => openPlace("room", room.id)}>${tl("thingsInRoom", { n: things(room.node) })}</button></div></div>` : nothing}</section>`;
  }

  function doorsPanel() {
    return html`<section class="ui-card ui-card--pad" aria-label=${tl("doors")}><h2>${tl("doors")}</h2>
      ${P.data.plan.doors.map((d) => html`<label class="field"><span class="field__label">${doorName(d)}</span><select class="select" @change=${(e) => send("PUT", `plan/doors/${d.id}`, { state: e.target.value }, tl("saved"))}>
        ${[["open", tl("doorOpen")], ["closed", tl("doorClosed")], ["removed", tl("doorRemoved")]].map(([k, n]) => html`<option value=${k} .selected=${d.state === k}>${n}</option>`)}</select></label>`)}</section>`;
  }

  function heightsPanel() {
    const s = P.data.settings;
    return html`<section class="ui-card ui-card--pad" aria-label=${tl("heights")}><h2>${tl("heights")}</h2>
      <form class="plan-fields" @submit=${(e) => { e.preventDefault(); send("PUT", "plan/settings", Object.fromEntries(new FormData(e.target)), tl("saved")); }}>
        ${[["wall", tl("wallHeight")], ["door", tl("doorHeight")], ["sill", tl("sillHeight")], ["head", tl("headHeight")]].map(([k, n]) => html`<label class="field"><span class="field__label">${n}</span><input class="input" type="number" name=${k} step="1" min="0" max="5000" required .value=${String(s[k])}></label>`)}
        <button class="btn btn--sm btn--primary" type="submit">${tl("save")}</button></form></section>`;
  }

  function sidePanel() {
    const home = app.space() === "home";
    if (!home && P.side === "home") P.side = "rooms";
    const tabs = segmented({ label: tl("sidePanel"), showLabel: false, value: P.side, onChange: (v) => { P.side = v; render(); },
      options: [["rooms", tl("rooms")], ["furniture", tl("furniture")], ...(home ? [["home", tl("sideHome")]] : [])].map(([value, text]) => ({ value, text, title: text })) });
    return html`<div class="plan-side">${tabs}${P.side === "rooms" ? roomsPanel() : P.side === "furniture" ? furniture.panel()
      : html`${doorsPanel()}${heightsPanel()}<section class="ui-card ui-card--pad">${importControl()}</section>`}${renderCard()}</div>`;
  }

  function render() {
    const d = P.data;
    if (d?.plan) viewer.update({ plan: d.plan, heights: d.settings, furniture: d.furniture, room: P.room, piece: P.piece, ghost: P.side === "furniture" && P.form && !P.form.id ? P.form : null });
    draw(html`${P.error ? errorBanner({ message: tl("couldNotLoad"), error: P.error, onRetry: load }) : nothing}
      ${!d ? html`<p class="muted">${tl("checking")}</p>`
        : !d.plan ? html`<section class="ui-card ui-card--pad"><h2>${tl("floorPlan")}</h2>${emptyState({ kind: "none", what: tl("floorPlanWord"), hint: tl("importHint") })}${importControl()}</section>`
        : html`<div class="plan-layout">
          <section class="ui-card ui-card--pad plan-stage" aria-label=${tl("floorPlan")}>${viewer.el}<details><summary class="small muted">${tl("howTo")}</summary><p class="small muted">${tl("planHelp")} ${tl("snapHelp")}</p></details></section>
          ${sidePanel()}</div>${contents.view()}`}`, host);
  }

  return { el: host, show: load, locate };
}
