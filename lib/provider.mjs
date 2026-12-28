// What the Personal hub may read from this app (docs: personal/hub/README.md): counts and dates only, never names, titles or amounts.
// Read only. `folder` is one profile's data folder; null when there is nothing there. Home Inventory: how many things are kept.
import { join } from "node:path";
import { readJsonFile } from "../../../shared/node/files.mjs";

export async function overview(folder) {
  const data = await readJsonFile(join(folder, "home-inventory.json"), null);
  if (!data) return null;
  return { counts: [{ key: "things", n: (data.items || []).length }], due: [] };
}
