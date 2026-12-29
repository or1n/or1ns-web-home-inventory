// The equipment register of a business: what it is, what it cost, warranty, straight-line depreciation and insurance value. Pure.
// The write-off is the same calculation Bookkeeping uses for its assets.
import { depreciation } from "../../bookkeeping/lib/calc.mjs";

export const FIELDS = [
  { id: "name", type: "text", required: true, max: 80 },
  { id: "serial", type: "text", max: 60 },
  { id: "bought", type: "date", required: true },
  { id: "price", type: "money", required: true },
  { id: "warrantyEnd", type: "date" },
  { id: "years", type: "int", required: true, min: 1, max: 30 },
  { id: "residual", type: "money" },
  { id: "insured", type: "money" },
];
const DAY = 86_400_000;

/** @param {any[]} records @param {string} today yyyy-mm-dd */
export function equipmentView(records, today) {
  const year = Number(today.slice(0, 4));
  const soon = new Date(Date.parse(`${today}T00:00:00Z`) + 90 * DAY).toISOString().slice(0, 10);
  const rows = records.map((r) => {
    const d = depreciation({ date: r.bought, costCents: r.price, residualCents: Math.min(r.residual ?? 0, r.price), years: r.years, businessPct: 100 }, year);
    return { ...r, yearWriteOff: d.amount, bookValue: d.valueEnd };
  }).sort((a, b) => b.bought.localeCompare(a.bought));
  const sum = (f) => rows.reduce((s, r) => s + (r[f] ?? 0), 0);
  return { rows, summary: { count: rows.length, cost: sum("price"), bookValue: sum("bookValue"), writeOff: sum("yearWriteOff"), insured: sum("insured"), warrantySoon: rows.filter((r) => r.warrantyEnd >= today && r.warrantyEnd <= soon).length } };
}

export const demoEquipment = () => [
  { name: "Example camera body", serial: "EX-0001", bought: "2025-03-10", price: 249900, warrantyEnd: "2027-03-10", years: 5, residual: 40000, insured: 250000 },
  { name: "Example 24-70 lens", serial: "EX-0002", bought: "2025-06-02", price: 179900, warrantyEnd: "2027-02-15", years: 7, residual: 50000, insured: 180000 },
  { name: "Example editing computer", serial: "EX-0003", bought: "2026-03-15", price: 164900, warrantyEnd: "2028-03-15", years: 5, residual: 15000, insured: 150000 },
];
