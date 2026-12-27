// The rooms added by hand (an attic, a shed): the form for a new one and the size and door of an existing one.
// The server checks every change; this file draws and sends.
import { html, nothing, live } from "/shared/js/view.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { t as tl } from "./i18n.mjs";

const SIDES = [["south", "sideSouth"], ["north", "sideNorth"], ["west", "sideWest"], ["east", "sideEast"]];

/** @param {{ P: any, send: Function, render: () => void }} page */
export function createRoomEditor({ P, send, render }) {
  async function add() {
    const taken = P.data.plan.rooms.map((r) => r.name.toLowerCase());
    let name = tl("atticName"), n = 2;
    while (taken.includes(name.toLowerCase())) name = `${tl("atticName")} ${n++}`;
    const r = await send("POST", "plan/rooms", { name }, tl("saved"));
    if (r) { P.room = r.room.id; render(); }
  }
  async function remove(a) {
    if (!(await ask({ title: tl("deleteName", { name: a.name }), text: tl("removeRoomText"), ok: tl("removeRoom"), tone: "danger" }))) return;
    P.room = null;
    await send("DELETE", `plan/rooms/${a.id}`, undefined, tl("deleted", { name: a.name }));
  }
  function form(a) {
    const field = (label, key, type = "number") => html`<label class="field ${type === "text" ? "plan-wide" : ""}"><span class="field__label">${label}</span><input class="input" name=${key} type=${type} required maxlength="80" step="1" .value=${live(String(a[key]))}></label>`;
    return html`<form class="plan-fields" @submit=${(e) => { e.preventDefault(); send("PUT", `plan/rooms/${a.id}`, { ...Object.fromEntries(new FormData(e.target)), confirmed: a.confirmed }, tl("saved")); }}>
      ${field(tl("name"), "name", "text")}${field(tl("widthMm"), "width")}${field(tl("depthMm"), "depth")}
      <label class="field"><span class="field__label">${tl("doorSide")}</span><select class="select" name="side">${SIDES.map(([id, key]) => html`<option value=${id} .selected=${live(a.side === id)}>${tl(key)}</option>`)}</select></label>
      ${field(tl("doorWidthMm"), "doorWidth")}${field(tl("cornerX"), "x")}${field(tl("cornerY"), "y")}
      <div class="cluster plan-wide"><button class="btn btn--sm btn--primary" type="submit">${tl("save")}</button>
        <button class="btn btn--sm btn--danger" type="button" @click=${() => remove(a)}>${tl("removeRoom")}</button></div></form>`;
  }
  return {
    addButton: () => html`<button class="btn btn--sm" type="button" ?disabled=${P.busy} @click=${add}>${tl("addRoom")}</button>`,
    of: (id) => { const a = P.data.annexes?.find((x) => x.id === id); return a ? form(a) : nothing; },
    isAdded: (id) => !!P.data.annexes?.some((x) => x.id === id),
  };
}
