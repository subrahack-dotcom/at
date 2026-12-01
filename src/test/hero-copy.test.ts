import { describe, expect, it } from "vitest";

import { DEFAULT_HERO, withHeroDefaults, type SiteSettings } from "@/lib/catalog";

const written: SiteSettings = {
  brandName: "ApnaTech",
  themeMode: "auto",
  themeFixed: "blue",
  cloudinaryCloudName: "",
  cloudinaryUploadPreset: "",
  announcement: "",
  heroTitle: "Custom title",
  heroHighlight: "custom highlight",
  heroSubtitle: "Custom intro text.",
  supportTelegram: "",
};

describe("home hero copy", () => {
  it("keeps hero text the owner wrote in the admin panel", () => {
    const s = withHeroDefaults(written);
    expect(s.heroTitle).toBe("Custom title");
    expect(s.heroHighlight).toBe("custom highlight");
    expect(s.heroSubtitle).toBe("Custom intro text.");
  });

  it("fills the hero when the server returns no settings", () => {
    const s = withHeroDefaults(null);
    expect(s.heroTitle).toBe(DEFAULT_HERO.heroTitle);
    expect(s.heroHighlight).toBe(DEFAULT_HERO.heroHighlight);
    expect(s.heroSubtitle).toBe(DEFAULT_HERO.heroSubtitle);
  });

  it("fills each empty hero field instead of leaving a blank gap", () => {
    const s = withHeroDefaults({ ...written, heroTitle: "", heroHighlight: "   ", heroSubtitle: "" });
    expect(s.heroTitle).toBe(DEFAULT_HERO.heroTitle);
    expect(s.heroHighlight).toBe(DEFAULT_HERO.heroHighlight);
    expect(s.heroSubtitle).toBe(DEFAULT_HERO.heroSubtitle);
  });

  it("leaves announcement and support text as they are", () => {
    const s = withHeroDefaults({ ...written, announcement: "Hello", supportTelegram: "apnatech" });
    expect(s.announcement).toBe("Hello");
    expect(s.supportTelegram).toBe("apnatech");
  });
});
