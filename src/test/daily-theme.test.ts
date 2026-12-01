import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dailyTheme, DAY_MS, indiaDay, millisecondsUntilIndiaMidnight, THEME_IDS } from "@/lib/daily-theme";
import { THEME_LOGOS } from "@/lib/theme-logos";

describe("daily theme rules", () => {
  it("keeps all ten logos as real project PNG files without Lovable asset links", () => {
    for (const id of THEME_IDS) {
      expect(THEME_LOGOS[id].url).not.toContain("/__l5e/");
      expect(THEME_LOGOS[id].url).toMatch(/\.png$/);
      const image = readFileSync(`${process.cwd()}/src/assets/logos/${id}.png`);
      expect([...image.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    }
  });

  it("offers exactly ten themes with ten distinct supplied logo assets", () => {
    expect(THEME_IDS).toHaveLength(10);
    expect(new Set(THEME_IDS.map((id) => THEME_LOGOS[id].url)).size).toBe(10);
  });

  it("keeps the same selection all day and across repeated visits", () => {
    const start = Date.parse("2026-12-01T00:00:00+05:30");
    const selected = dailyTheme(start);
    for (let hour = 0; hour < 24; hour++) {
      expect(dailyTheme(start + hour * 3_600_000)).toBe(selected);
      expect(dailyTheme(start + hour * 3_600_000)).toBe(dailyTheme(start));
    }
  });

  it("changes at India midnight, not UTC midnight", () => {
    const before = Date.parse("2026-12-01T23:59:59.999+05:30");
    const after = before + 1;
    expect(indiaDay(after)).toBe(indiaDay(before) + 1);
    expect(dailyTheme(after)).not.toBe(dailyTheme(before));
    expect(millisecondsUntilIndiaMidnight(before)).toBe(1);
    expect(millisecondsUntilIndiaMidnight(after)).toBe(DAY_MS);
  });

  it("never repeats on consecutive days, including shuffled block boundaries", () => {
    const start = Date.parse("2026-01-01T00:00:00+05:30");
    for (let day = 0; day < 3650; day++) {
      const timestamp = start + day * DAY_MS;
      expect(THEME_IDS).toContain(dailyTheme(timestamp));
      expect(dailyTheme(timestamp + DAY_MS)).not.toBe(dailyTheme(timestamp));
    }
  });

  it("uses every pair in each ten-day shuffled block", () => {
    const alignedDay = Math.floor(indiaDay(Date.parse("2026-12-01")) / 10) * 10;
    const selections = Array.from({ length: 10 }, (_, day) => dailyTheme((alignedDay + day) * DAY_MS));
    expect(new Set(selections).size).toBe(10);
  });
});
describe("admin theme mode", () => {
  it("fixed mode always shows the chosen theme", async () => {
    const { resolveTheme } = await import("@/lib/daily-theme");
    expect(resolveTheme(0, "fixed", "flame")).toBe("flame");
    expect(resolveTheme(DAY_MS * 37, "fixed", "flame")).toBe("flame");
  });
  it("auto mode (or an unknown fixed theme) follows the daily rotation", async () => {
    const { resolveTheme } = await import("@/lib/daily-theme");
    expect(resolveTheme(DAY_MS * 5, "auto", "flame")).toBe(dailyTheme(DAY_MS * 5));
    expect(resolveTheme(DAY_MS * 5, "fixed", "nope")).toBe(dailyTheme(DAY_MS * 5));
  });
});
