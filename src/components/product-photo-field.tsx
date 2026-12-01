import { useRef, useState } from "react";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { optimizedImage } from "@/lib/catalog";

export function ProductPhotoField({ value, cloudName, uploadPreset, onChange, onBusyChange }: {
  value: string;
  cloudName: string;
  uploadPreset: string;
  onChange: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const uploading = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(cloudName.trim() && uploadPreset.trim());

  async function upload(file: File) {
    if (uploading.current) return;
    setError("");
    if (!ready) { setError("Add your Cloudinary details in the Theme tab first."); return; }
    if (!file.type.startsWith("image/")) { setError("Please choose an image file."); return; }
    if (file.size > 8 * 1024 * 1024) { setError("Image must be 8 MB or smaller."); return; }
    uploading.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("upload_preset", uploadPreset.trim());
      const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName.trim())}/image/upload`, { method: "POST", body });
      const json = await res.json() as { secure_url?: string; error?: { message?: string } };
      if (!res.ok || !json.secure_url?.startsWith("https://")) throw new Error(json.error?.message ?? "Upload failed. Please try again.");
      onChange(json.secure_url);
      toast.success("Photo uploaded");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      uploading.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div className="space-y-3" aria-busy={busy}>
      <Label htmlFor="product-photo-file">Product photo</Label>
      {value ? (
        <div className="relative overflow-hidden rounded-lg border border-border">
          <img src={optimizedImage(value, 800)} alt="Product photo preview" className="aspect-video w-full object-contain bg-muted" />
          <Button type="button" size="sm" variant="secondary" disabled={busy} className="absolute top-2 right-2" onClick={() => onChange("")}><Trash2 /> Remove</Button>
        </div>
      ) : null}
      <input ref={input} id="product-photo-file" type="file" accept="image/*" className="sr-only" disabled={!ready || busy} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void upload(file);
      }} />
      <Button type="button" variant="brand" className="h-11 w-full sm:w-auto" disabled={!ready || busy} onClick={() => input.current?.click()}>
        {busy ? <LoaderCircle className="motion-safe:animate-spin" /> : <ImagePlus />}
        {busy ? "Uploading…" : value ? "Choose another photo" : "Choose photo"}
      </Button>
      {error ? <p role="alert" className="break-words text-sm text-destructive">{error}</p> : null}
      {!ready ? <p className="text-xs text-muted-foreground">Cloudinary is not connected. Add the cloud name and unsigned upload preset in the Theme tab.</p> : null}
      <details>
        <summary className="cursor-pointer text-xs text-muted-foreground">Use an image link instead</summary>
        <div className="mt-2 space-y-1.5">
          <Label htmlFor="p-image">Image link</Label>
          <Input id="p-image" type="url" value={value} disabled={busy} onChange={(e) => onChange(e.target.value.trim())} />
        </div>
      </details>
    </div>
  );
}