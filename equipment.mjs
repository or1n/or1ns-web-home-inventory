// Equipment register: Home Inventory as a business uses it. Mounted by a suite that wants a register instead of rooms and boxes; its
// data is the suite's own (home-inventory/equipment.json).
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { appData } from "../../shared/node/instance.mjs";
import { createRegister, registerHandler } from "../../shared/node/register.mjs";
import { FIELDS, demoEquipment, equipmentView } from "./lib/equipment.mjs";

export const register = createRegister({ dir: appData("home-inventory"), name: "equipment", fields: FIELDS, demo: demoEquipment });
export const handler = registerHandler({ header: "x-home-inventory-app", root: resolve(fileURLToPath(new URL(".", import.meta.url))), page: "equipment", register, view: equipmentView });
