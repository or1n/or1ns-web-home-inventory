// The server's sentences in Dutch: error answers and the chest sorter's reasons. English is the source; unknown text stays as it is.

const FIELD = { width: "breedte", depth: "diepte", height: "hoogte", doorWidth: "deurbreedte", x: "x-positie", y: "y-positie", wall: "muurhoogte", door: "deurhoogte", sill: "vensterbank", head: "bovenkant raam" };
const GROUP = { cables: "kabels", tools: "gereedschap", documents: "documenten", kitchen: "keukenspullen", clothes: "kleding", electronics: "elektronica", office: "kantoorspullen", sports: "sportspullen", cleaning: "schoonmaakspullen", medical: "medische spullen", games: "spellen" };

const EXACT = {
  "Not found": "Niet gevonden",
  "Bad profile name (a to z, 0 to 9 and dashes)": "Ongeldige profielnaam (a tot z, 0 tot 9 en streepjes)",
  "Give the profile a name with letters or digits": "Geef het profiel een naam met letters of cijfers",
  "That profile exists": "Dat profiel bestaat al",
  "Give it a name": "Geef het een naam",
  "Give the thing a name": "Geef het ding een naam",
  "kind must be room, furniture or container": "De soort moet kamer, meubel of bak zijn",
  "bad parent": "Ongeldige plek",
  "bad photo": "Ongeldige foto",
  "The place you chose does not exist": "De gekozen plek bestaat niet",
  "A room has no parent": "Een kamer zit niet in een andere plek",
  "Furniture goes in a room or in other furniture": "Een meubel staat in een kamer of in een ander meubel",
  "Furniture goes in a room or in other furniture: move it out first": "Een meubel staat in een kamer of in een ander meubel: haal het er eerst uit",
  "A place cannot go inside itself": "Een plek kan niet in zichzelf",
  "Choose where it is (a room, furniture or container)": "Kies waar het is (kamer, meubel of bak)",
  "Choose where it is": "Kies waar het is",
  "Empty it before changing its kind": "Maak het leeg voordat je de soort verandert",
  "A place to move does not exist": "Een te verplaatsen plek bestaat niet",
  "Rooms cannot be moved": "Kamers kunnen niet worden verplaatst",
  "Nothing to move": "Niets om te verplaatsen",
  "The picture is not valid": "De foto is ongeldig",
  "The picture is gone: choose it again": "De foto is weg: kies hem opnieuw",
  "Only PNG, JPEG or WebP pictures are accepted": "Alleen PNG-, JPEG- of WebP-foto's worden geaccepteerd",
  "The drawing is not valid": "De tekening is ongeldig",
  "The drawing could not be read": "De tekening kon niet worden gelezen",
  "No rooms found: the drawing needs a closed outline with a name inside for every room": "Geen kamers gevonden: de tekening heeft per kamer een gesloten omtrek met een naam erin nodig",
  "Too many rooms": "Te veel kamers",
  "Import a floor plan first": "Importeer eerst een plattegrond",
  "Doors and windows cannot be higher than the walls": "Deuren en ramen kunnen niet hoger zijn dan de muren",
  "The window sill must be below the window head": "De vensterbank moet onder de bovenkant van het raam liggen",
  "The area must be a number of square metres": "De oppervlakte moet een aantal vierkante meters zijn",
  "confirmed must be true or false": "Gemeten moet aan of uit zijn",
  "A door is open, closed or removed": "Een deur is open, dicht of verwijderd",
  "Give the room a name": "Geef de ruimte een naam",
  "There is already a room with that name": "Er is al een ruimte met die naam",
  "The door is on the north, south, east or west side": "De deur zit boven, onder, links of rechts",
  "Change the width or depth of an added room": "Wijzig de breedte of diepte van een toegevoegde ruimte",
  "Give the furniture a name": "Geef het meubel een naam",
  "That room does not exist": "Die ruimte bestaat niet",
  "The position is outside the home": "De positie is buiten de woning",
  "The rotation must be from -360 to 360 degrees": "De draaiing moet tussen -360 en 360 graden zijn",
  "That kind of furniture does not exist": "Dat soort meubel bestaat niet",
  "That material does not exist": "Dat materiaal bestaat niet",
  "Give the furniture a room first": "Geef het meubel eerst een kamer",
};
/** @type {[RegExp, (m: RegExpExecArray) => string][]} */
const PATTERNS = [
  [/^At most (\d+) places$/, (m) => `Maximaal ${m[1]} plekken`],
  [/^At most (\d+) things$/, (m) => `Maximaal ${m[1]} dingen`],
  [/^At most (\d+) added rooms$/, (m) => `Maximaal ${m[1]} toegevoegde ruimtes`],
  [/^At most (\d+) pieces of furniture$/, (m) => `Maximaal ${m[1]} meubels`],
  [/^Count must be a whole number from 1 to (\d+)$/, (m) => `Het aantal moet een heel getal van 1 tot ${m[1]} zijn`],
  [/^It is not empty: (\d+) places and (\d+) things inside$/, (m) => `Niet leeg: er zitten ${m[1]} plekken en ${m[2]} dingen in`],
  [/^The picture is bigger than (\d+) MB$/, (m) => `De foto is groter dan ${m[1]} MB`],
  [/^The height off the floor must be from (\d+) to (\d+) mm$/, (m) => `De hoogte boven de vloer moet ${m[1]} tot ${m[2]} mm zijn`],
  [/^(\w+) must be from (-?\d+) to (-?\d+) mm$/, (m) => `De ${FIELD[m[1]] ?? m[1]} moet ${m[2]} tot ${m[3]} mm zijn`],
];

const dutch = (lang) => String(lang ?? "").startsWith("nl");

/** An error sentence in the asked language. */
export function errorText(text, lang) {
  if (!dutch(lang)) return text;
  if (Object.hasOwn(EXACT, text)) return EXACT[text];
  for (const [re, fn] of PATTERNS) { const m = re.exec(text); if (m) return fn(m); }
  return text;
}

/** One reason of the chest sorter: a word that matches, or a word group that belongs there. */
/** @param {{ word?: string, group?: string }} why @param {string} [lang] */
export function reasonText({ word, group }, lang) {
  if (word) return dutch(lang) ? `"${word}" past bij waar het voor dient` : `"${word}" matches what it is for`;
  return dutch(lang) ? `${GROUP[group] ?? group} horen hier` : `${group} belong here`;
}
