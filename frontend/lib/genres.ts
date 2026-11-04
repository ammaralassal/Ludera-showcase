/** Fixed genre list. Mirrors the Genre enum in backend/schemas/game.py. */
export const GENRES = [
  "Action",
  "Adventure",
  "RPG",
  "Horror",
  "Puzzle",
  "Strategy",
  "Simulation",
  "Platformer",
  "Cozy",
  "Racing",
] as const;

export type Genre = (typeof GENRES)[number];

/** Narrow a URL param or other loose string to a known genre. */
export function parseGenre(value: string | null | undefined): Genre | null {
  return GENRES.find((g) => g === value) ?? null;
}
