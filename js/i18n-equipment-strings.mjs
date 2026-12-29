// The equipment page's words in English and Dutch, merged over the words every register page shares.
import { REGISTER_WORDS } from "/shared/js/register-page.mjs";

const en = { tagline: "Cameras, lenses and computers: cost, warranty and write-off", title: "Equipment", list: "Register", name: "Name", serial: "Serial number", bought: "Bought on", price: "Price", warrantyEnd: "Warranty until", years: "Write off over (years)", residual: "Value left at the end", insured: "Insurance value", writeOff: "Write-off this year", bookValue: "Book value", count: "Items", cost: "Bought for", warrantySoon: "Warranty ends within 90 days" };
const nl = { tagline: "Camera's, lenzen en computers: kosten, garantie en afschrijving", title: "Apparatuur", list: "Register", name: "Naam", serial: "Serienummer", bought: "Gekocht op", price: "Prijs", warrantyEnd: "Garantie tot", years: "Afschrijven over (jaren)", residual: "Restwaarde", insured: "Verzekerde waarde", writeOff: "Afschrijving dit jaar", bookValue: "Boekwaarde", count: "Stuks", cost: "Aankoopwaarde", warrantySoon: "Garantie loopt binnen 90 dagen af" };

export const STRINGS = { en: { ...REGISTER_WORDS.en, ...en }, nl: { ...REGISTER_WORDS.nl, ...nl } };
