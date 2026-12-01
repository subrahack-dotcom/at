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

describe("owner's public photo upload settings", () => {
  it("leaves upload unconfigured until the owner saves the admin settings", () => {
    const settings = withHeroDefaults(null);
    expect(settings.cloudinaryCloudName).toBe("");
    expect(settings.cloudinaryUploadPreset).toBe("");
    const emptySettings = withHeroDefaults(written);
    expect(emptySettings.cloudinaryCloudName).toBe("");
    expect(emptySettings.cloudinaryUploadPreset).toBe("");
  });

  it("preserves an admin's saved upload configuration", () => {
    const settings = withHeroDefaults({ ...written, cloudinaryCloudName: "another-cloud", cloudinaryUploadPreset: "another-preset" });
    expect(settings.cloudinaryCloudName).toBe("another-cloud");
    expect(settings.cloudinaryUploadPreset).toBe("another-preset");
  });

  it("does not invent a preset for a partially saved configuration", () => {
    const settings = withHeroDefaults({ ...written, cloudinaryCloudName: "another-cloud" });
    expect(settings.cloudinaryCloudName).toBe("another-cloud");
    expect(settings.cloudinaryUploadPreset).toBe("");
  });
});
