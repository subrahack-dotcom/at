import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProductPhotoField } from "@/components/product-photo-field";

afterEach(() => vi.unstubAllGlobals());

function setup(cloudName = "shop-cloud", uploadPreset = "product-photos") {
  const onChange = vi.fn();
  const onBusyChange = vi.fn();
  const view = render(<ProductPhotoField value="" cloudName={cloudName} uploadPreset={uploadPreset} onChange={onChange} onBusyChange={onBusyChange} />);
  const choose = (file: File) => fireEvent.change(view.getByLabelText("Product photo"), { target: { files: [file] } });
  return { ...view, choose, onChange, onBusyChange };
}

describe("Direct product photo uploads", () => {
  it("sends the selected file and unsigned preset to Cloudinary and returns the photo URL", async () => {
    const url = "https://res.cloudinary.com/shop-cloud/image/upload/photo.png";
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ secure_url: url }) });
    vi.stubGlobal("fetch", fetch);
    const view = setup();
    const file = new File(["image"], "photo.png", { type: "image/png" });
    view.choose(file);
    await waitFor(() => expect(view.onChange).toHaveBeenCalledWith(url));
    const call = fetch.mock.calls[0];
    if (!call) throw new Error("Upload was not requested");
    expect(call[0]).toBe("https://api.cloudinary.com/v1_1/shop-cloud/image/upload");
    const body = call[1].body as FormData;
    expect(body.get("file")).toBe(file);
    expect(body.get("upload_preset")).toBe("product-photos");
    expect(view.onBusyChange.mock.calls).toEqual([[true], [false]]);
  });

  it("rejects files larger than the existing 8 MB limit before uploading", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const view = setup();
    view.choose(new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }));
    expect(fetch).not.toHaveBeenCalled();
    expect(view.onChange).not.toHaveBeenCalled();
    expect(view.getByRole("alert")).toBeInTheDocument();
  });

  it("does not send non-image files", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const view = setup();
    view.choose(new File(["text"], "file.txt", { type: "text/plain" }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("releases the upload lock on failure and allows retrying the same file", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("Network unavailable")).mockResolvedValueOnce({ ok: true, json: async () => ({ secure_url: "https://res.cloudinary.com/shop-cloud/image/upload/retry.png" }) });
    vi.stubGlobal("fetch", fetch);
    const view = setup();
    const file = new File(["image"], "photo.png", { type: "image/png" });
    view.choose(file);
    await waitFor(() => expect(view.onBusyChange).toHaveBeenLastCalledWith(false));
    expect(view.onChange).not.toHaveBeenCalled();
    view.choose(file);
    await waitFor(() => expect(view.onChange).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("blocks duplicate requests while an upload is pending", async () => {
    let finish: ((response: unknown) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => { finish = resolve; })));
    const view = setup();
    const file = new File(["image"], "photo.png", { type: "image/png" });
    view.choose(file);
    view.choose(file);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(view.onBusyChange).toHaveBeenLastCalledWith(true);
    if (!finish) throw new Error("Missing pending upload");
    finish({ ok: true, json: async () => ({ secure_url: "https://res.cloudinary.com/shop-cloud/image/upload/photo.png" }) });
    await waitFor(() => expect(view.onBusyChange).toHaveBeenLastCalledWith(false));
  });

  it("does not upload until the public Cloudinary configuration exists", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const view = setup("", "");
    view.choose(new File(["image"], "photo.png", { type: "image/png" }));
    expect(fetch).not.toHaveBeenCalled();
  });
});