// The Tidy up advice (compartments, better places, categories, where to keep what) and the choices used by the forms.
import { html, nothing } from "/shared/js/view.mjs";
import { emptyState } from "/shared/js/data-states.mjs";
import { t as tl } from "./i18n.mjs";

export const USE_NAME = { daily: tl("useDaily"), weekly: tl("useWeekly"), monthly: tl("useMonthly"), rarely: tl("useRarely") };
export const CATEGORY_NAME = {
  cables: tl("catCables"), tools: tl("catTools"), documents: tl("catDocuments"), kitchen: tl("catKitchen"), clothes: tl("catClothes"), electronics: tl("catElectronics"),
  office: tl("catOffice"), sports: tl("catSports"), cleaning: tl("catCleaning"), medical: tl("catMedical"), games: tl("catGames"),
};
export const REACH_NAME = { easy: tl("reachEasy"), ok: tl("reachOk"), hard: tl("reachHard") };

/** A select for a fixed set of values with an empty first choice. */
export function choice(label, names, value, none, onChange) {
  return html`<label class="field"><span class="field__label">${label}</span><select class="select" @change=${(e) => onChange(e.target.value)}>
    <option value="">${none}</option>${Object.entries(names).map(([k, n]) => html`<option value=${k} ?selected=${value === k}>${n}</option>`)}</select></label>`;
}

/**
 * @param {{ advice: any, pathText: (path: any[]) => string, onAdd: () => void, onMove: (move: any) => void, onOpen: (id: string) => void }} o
 */
export function organiseView({ advice, pathText, onAdd, onMove, onOpen }) {
  if (!advice) return nothing;
  const a = advice;
  return html`<section class="ui-card ui-card--pad" aria-label=${tl("orderTitle")}><h2>${tl("orderTitle")}</h2>
    <p class="small muted">${tl("orderIntro")}</p>
    ${a.furnitureWithout ? html`<div class="cluster cluster--end"><button class="btn btn--primary btn--sm" type="button" @click=${onAdd}>${tl("addCompartments", { n: a.furnitureWithout })}</button></div>` : nothing}
    ${a.unrated ? html`<p class="small">${tl("unrated", { n: a.unrated, total: a.items })}</p>` : nothing}
    <h3>${tl("movesTitle")}</h3>
    ${a.moves.length ? html`<ul class="results">${a.moves.map((m) => html`<li class="result"><span class="kind" aria-hidden="true">⇄</span>
      <div><b>${m.name}</b> <span class="badge badge--sm">${USE_NAME[m.use]}</span><div class="path">${tl("nowIn")} ${pathText(m.from)}</div><div class="path">${tl("fitsBetterIn")} <b>${pathText(m.to.path)}</b> (${m.why === "closer" ? tl("moveCloser") : tl("moveAway")})</div></div>
      <button class="btn btn--sm" type="button" @click=${() => onMove(m)}>${tl("moveItThere")}</button></li>`)}</ul>` : html`<p class="small muted">${tl("noMoves")}</p>`}
    ${a.split.length ? html`<h3>${tl("splitTitle")}</h3><ul>${a.split.map((s) => html`<li class="small">${tl("splitLine", { category: CATEGORY_NAME[s.category], count: s.count, keep: pathText(s.keep) })}</li>`)}</ul>` : nothing}
    <h3>${tl("guideTitle")}</h3>
    ${a.guide.length ? html`<ul class="results">${a.guide.map((g) => html`<li class="result"><span class="kind" aria-hidden="true">▢</span><div><b>${CATEGORY_NAME[g.category]}</b>
      ${g.places.map((p) => html`<div class="path"><button class="btn btn--ghost btn--sm" type="button" @click=${() => onOpen(p.id)}>${pathText(p.path)}</button> <span class="badge badge--sm badge--muted">${REACH_NAME[p.reach]}</span></div>`)}</div></li>`)}</ul>`
      : emptyState({ kind: "none", what: tl("guideTitle"), hint: tl("guideEmpty") })}
    <h3>${tl("tipsTitle")}</h3><ul class="small"><li>${tl("tipReach")}</li><li>${tl("tipHeavy")}</li><li>${tl("tipNear")}</li><li>${tl("tipOne")}</li><li>${tl("tipStore")}</li></ul>
  </section>`;
}
