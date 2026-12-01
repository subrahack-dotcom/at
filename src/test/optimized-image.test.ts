import { describe, expect, it } from "vitest";
import { optimizedImage } from "@/lib/catalog";

describe("optimizedImage", () => {
  it("adds auto format/quality and a width cap to Cloudinary upload links", () => {
    expect(
      optimizedImage("https://res.cloudinary.com/demo/image/upload/v1/photo.png", 640),
    ).toBe("https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1/photo.png");
  });

  it("leaves links from other hosts untouched", () => {
    const url = "https://example.com/a/photo.png";
    expect(optimizedImage(url, 640)).toBe(url);
  });

  it("leaves Cloudinary links that are not /upload/ delivery links untouched", () => {
    const url = "https://res.cloudinary.com/demo/image/private/photo.png";
    expect(optimizedImage(url, 640)).toBe(url);
  });
});
