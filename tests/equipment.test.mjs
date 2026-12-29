import { test } from "node:test";
import assert from "node:assert/strict";
import { equipmentView, demoEquipment, FIELDS } from "../lib/equipment.mjs";
import { cleanRecord } from "../../../shared/node/register.mjs";

test("write-off runs month by month and warranty soon is counted", () => {
  const out = equipmentView([{ name: "x", bought: "2026-07-01", price: 120000, residual: 0, years: 5, insured: 100000, warrantyEnd: "2027-01-15" }], "2026-12-29");
  assert.equal(out.rows[0].yearWriteOff, 12000);
  assert.equal(out.rows[0].bookValue, 108000);
  assert.deepEqual([out.summary.warrantySoon, out.summary.insured, out.summary.count], [1, 100000, 1]);
});

test("the example records are valid input", () => {
  for (const r of demoEquipment()) cleanRecord(FIELDS, { ...r, price: String(r.price / 100), residual: String(r.residual / 100), insured: String(r.insured / 100) });
});
