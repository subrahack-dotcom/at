/** India midnight is the shared boundary, independent of the visitor's timezone. */
export const DAY_MS = 86_400_000;
export const INDIA_OFFSET_MS = 19_800_000;
export const THEME_IDS = ["blue", "ruby", "magenta", "teal", "gold", "steel", "flame", "ice", "aurora", "violet"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export function indiaDay(timestamp: number): number {
  return Math.floor((timestamp + INDIA_OFFSET_MS) / DAY_MS);
}

/** Seeded shuffle: stable on refresh and across visitors, without server/storage changes.
 * Each ten-day block uses all ten pairs; even block boundaries never repeat a pair.
 */
export function dailyTheme(timestamp: number): ThemeId {
  const day = indiaDay(timestamp);
  const block = Math.floor(day / THEME_IDS.length);
  const position = ((day % THEME_IDS.length) + THEME_IDS.length) % THEME_IDS.length;
  const last = ((block % THEME_IDS.length) + THEME_IDS.length) % THEME_IDS.length;
  const previousLast = (last + THEME_IDS.length - 1) % THEME_IDS.length;
  const choices = THEME_IDS.map((_, index) => index).filter((index) => index !== last);
  let seed = (block ^ 0x6d2b79f5) >>> 0;
  for (let i = choices.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const a = choices[i];
    const b = choices[j];
    if (a !== undefined && b !== undefined) {
      choices[i] = b;
      choices[j] = a;
    }
  }
  if (choices[0] === previousLast) {
    const first = choices[0];
    const second = choices[1];
    if (first !== undefined && second !== undefined) {
      choices[0] = second;
      choices[1] = first;
    }
  }
  choices.push(last);
  return THEME_IDS[choices[position] ?? 0] ?? "blue";
}

export function millisecondsUntilIndiaMidnight(timestamp: number): number {
  return (indiaDay(timestamp) + 1) * DAY_MS - INDIA_OFFSET_MS - timestamp;
}
export const isThemeId = (value: string): value is ThemeId => (THEME_IDS as readonly string[]).includes(value);

/** Admin choice: "fixed" pins one theme; anything else follows the daily rotation. */
export function resolveTheme(timestamp: number, mode: string, fixed: string): ThemeId {
  return mode === "fixed" && isThemeId(fixed) ? fixed : dailyTheme(timestamp);
}
