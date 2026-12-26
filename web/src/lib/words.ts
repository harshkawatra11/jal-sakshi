/** One map from a key to its two words: what the district calls it, and what Arrakis would. Nouns only. */
export const WORDS = {
  village: ["village", "sietch"],
  villages: ["villages", "sietches"],
  well: ["well", "spice field"],
  wells: ["wells", "spice fields"],
  storm: ["storm", "sandworm"],
  tanker: ["tanker", "harvester"],
  tankers: ["tankers", "harvesters"],
  ledger: ["ledger", "water debt"],
} as const;

export type Word = keyof typeof WORDS;

export function word(key: Word, arrakis: boolean, capital = false): string {
  const text: string = WORDS[key][arrakis ? 1 : 0];
  return capital ? text[0].toUpperCase() + text.slice(1) : text;
}
