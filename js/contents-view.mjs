// The furniture and contents table under the floor plan: totals per room, a sortable and filterable list, CSV and print / PDF.
import { html, live } from "/shared/js/view.mjs";
import { tableView } from "/shared/js/table-view.mjs";
import { filterRows } from "/shared/js/table-math.mjs";
import { toCsv } from "/shared/js/csv.mjs";
import { download } from "/shared/js/site-kit.mjs";
import { printReport } from "/shared/js/report-sheet.mjs";
import { boxCorners, kindLabel, materialLabel } from "/shared/js/floorplan-furniture.mjs";
import { displayName } from "/shared/js/display-name.mjs";
import { contentRows, totals, roomTotals } from "./contents-rows.mjs";
import { t as tl, locale } from "./i18n.mjs";

export function createContentsPanel({ P, nodes, render }) {
  const state = { q: "", room: null, sort: { key: "room", dir: 1 } };
  const num = (v, digits = 2) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(v);
  const named = (x) => displayName(x, locale());

  const columns = () => /** @type {[string, string, number?][]} */ ([["room", "ctRoom"], ["name", "ctPiece"], ["kind", "ctKind"], ["material", "ctMaterial"], ["width", "ctWidth", 0], ["depth", "ctDepth", 0], ["height", "ctHeight", 0], ["area", "ctArea", 2], ["volume", "ctVolume", 2], ["things", "ctThings", 0], ["places", "ctPlaces"]])
    .map(([key, label, digits]) => ({ key, label: tl(label), num: digits !== undefined, cell: digits === undefined ? undefined : (r) => num(r[key], digits) }));

  function rows() {
    const lang = locale().startsWith("nl") ? "nl" : "en";
    return contentRows(P.data.furniture, P.data.plan.rooms, nodes(), { named, kind: (id) => kindLabel(id, lang), material: (id) => materialLabel(id, lang), noRoom: tl("noRoom") });
  }
  const shown = (all) => filterRows(columns(), all.filter((r) => state.room === null || r.roomId === state.room), state.q);

  function exportCsv(list) {
    const cols = columns();
    const value = (r, c) => (typeof r[c.key] === "number" ? Math.round(r[c.key] * 1000) / 1000 : r[c.key]);
    download(`${tl("ctFile")}.csv`, toCsv(cols.map((c) => c.label), list.map((r) => cols.map((c) => value(r, c)))), "text/csv;charset=utf-8");
  }

  function print(list) {
    const ids = new Set(list.map((r) => r.id)), all = totals(list);
    const shapes = [
      ...P.data.plan.rooms.map((r) => ({ kind: "area", points: r.poly, text: named(r) })),
      ...P.data.furniture.filter((f) => ids.has(f.id)).map((f) => ({ kind: "item", points: boxCorners(f), text: named(f) })),
    ];
    const keys = ["name", "kind", "width", "depth", "height", "area", "volume", "things"];
    const cols = columns().filter((c) => keys.includes(c.key));
    printReport({
      file: tl("ctFile"), title: tl("ctTitle"), meta: tl("ctMade", { date: new Date().toLocaleDateString(locale()) }),
      stats: [{ label: tl("ctPieces"), value: num(all.pieces) }, { label: tl("ctArea"), value: num(all.area) }, { label: tl("ctVolume"), value: num(all.volume) }, { label: tl("ctThings"), value: num(all.things) }],
      sections: [
        { title: tl("floorPlan"), full: true, drawing: { label: tl("floorPlan"), shapes } },
        ...roomTotals(list).map((g) => ({ title: g.room, full: true, table: {
          head: cols.map((c) => c.label), num: cols.flatMap((c, i) => (c.num ? [i] : [])), rows: g.rows.map((r) => cols.map((c) => (c.cell ? c.cell(r) : r[c.key]))),
          foot: cols.map((c, i) => (i === 0 ? tl("ctTotal") : ["area", "volume", "things"].includes(c.key) ? num(g[c.key]) : "")),
        } })),
      ],
      footer: tl("ctSizeNote"),
    });
  }

  const onSort = (e) => {
    const key = e.target.closest("[data-sort]")?.dataset.sort;
    if (!key) return;
    state.sort = { key, dir: state.sort.key === key ? -state.sort.dir : 1 };
    render();
  };

  function view() {
    if (!P.data?.furniture?.length) return "";
    const all = rows(), list = shown(all), sum = totals(list);
    const rooms = roomTotals(all);
    return html`<section class="ui-card ui-card--pad" aria-label=${tl("ctTitle")}>
      <div class="cluster"><h2 class="grow">${tl("ctTitle")}</h2><button class="btn btn--sm" type="button" ?disabled=${!list.length} @click=${() => exportCsv(list)}>${tl("ctExport")}</button><button class="btn btn--sm" type="button" ?disabled=${!list.length} @click=${() => print(list)}>${tl("ctPrint")}</button></div>
      <h3>${tl("ctPerRoom")}</h3>
      <div class="table-wrap"><table class="ui-table"><thead><tr><th scope="col">${tl("ctRoom")}</th>${["ctPieces", "ctArea", "ctVolume", "ctThings"].map((k) => html`<th scope="col" class="num">${tl(k)}</th>`)}</tr></thead>
        <tbody>${roomTotals(list).map((g) => html`<tr><td>${g.room}</td><td class="num">${num(g.pieces)}</td><td class="num">${num(g.area)}</td><td class="num">${num(g.volume)}</td><td class="num">${num(g.things)}</td></tr>`)}</tbody>
        <tfoot><tr><th scope="row">${tl("ctTotal")}</th><td class="num">${num(sum.pieces)}</td><td class="num">${num(sum.area)}</td><td class="num">${num(sum.volume)}</td><td class="num">${num(sum.things)}</td></tr></tfoot></table></div>
      <div class="filters"><label class="field"><span class="field__label">${tl("ctSearch")}</span><input class="input" type="search" .value=${live(state.q)} @input=${(e) => { state.q = e.target.value; render(); }}></label>
        <label class="field"><span class="field__label">${tl("ctRoom")}</span><select class="select" @change=${(e) => { state.room = e.target.value === "*" ? null : e.target.value; render(); }}>
          <option value="*" .selected=${live(state.room === null)}>${tl("ctAllRooms")}</option>${rooms.map((g) => html`<option value=${g.roomId} .selected=${live(state.room === g.roomId)}>${g.room}</option>`)}</select></label></div>
      <div data-sort-bound @click=${onSort}>${tableView({ columns: columns(), rows: list, sort: state.sort, filters: false, windowed: false, fit: false, empty: tl("ctNone") })}</div>
      <p class="small muted">${tl("ctSizeNote")}</p></section>`;
  }
  return { view };
}
