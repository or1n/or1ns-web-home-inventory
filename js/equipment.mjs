// Equipment page: words, fields and figures; the shared register page does the rest.
import { registerPage } from "/shared/js/register-page.mjs";
import { STRINGS } from "./i18n-equipment-strings.mjs";

const f = (t, id, type, more = {}) => ({ id, type, label: t(id), ...more });

registerPage({
  header: "x-home-inventory-app",
  strings: STRINGS,
  fields: (t) => [f(t, "name", "text", { required: true, max: 80 }), f(t, "serial", "text", { max: 60 }), f(t, "bought", "date", { required: true }), f(t, "price", "money", { required: true }), f(t, "warrantyEnd", "date"), f(t, "years", "int", { required: true, min: 1, max: 30 }), f(t, "residual", "money", { column: false }), f(t, "insured", "money")],
  extra: (t, money) => [{ label: t("writeOff"), num: true, value: (r) => money(r.yearWriteOff) }, { label: t("bookValue"), num: true, value: (r) => money(r.bookValue) }],
  figures: (s, t, money) => [[t("count"), s.count], [t("cost"), money(s.cost)], [t("bookValue"), money(s.bookValue)], [t("writeOff"), money(s.writeOff)], [t("insured"), money(s.insured)], [t("warrantySoon"), s.warrantySoon]],
});
