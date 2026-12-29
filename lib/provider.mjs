// What the Personal hub may read from this app (docs: personal/hub/README.md): counts and dates only, never names, titles or amounts.
// Read only. `folder` is one profile's data folder; null when there is nothing there. Home Inventory: how many things are kept.
import { join } from "node:path";
import { readJsonFile } from "../../../shared/node/files.mjs";
import { searchList } from "../../../shared/js/text.mjs";

export async function overview(folder) {
  const data = await readJsonFile(join(folder, "home-inventory.json"), null);
  if (!data) return null;
  return { counts: [{ key: "things", n: (data.items || []).length }], due: [] };
}

/** Search for the Personal hub: the titles of the matching records, newest first. Read only, declared fields. */
export async function search(folder, words, limit) {
  const data = await readJsonFile(join(folder, "home-inventory.json"), null);
  const things = (data?.items || []).map((i) => ({ type: "thing", id: String(i.id), title: String(i.name), box: String(i.node || ""), date: "", hay: [i.name, i.note, ...[i.tags].flat()] }));
  const places = (data?.nodes || []).map((n) => ({ type: "place", id: String(n.id), title: String(n.name), box: String(n.id), date: "", hay: [n.name, n.note, n.purpose, ...[n.tags].flat()] }));
  return searchList([...things, ...places], words, limit);
}
