# Product photos (Cloudinary)

Product photos are hosted on Cloudinary. The app talks to Cloudinary straight from the
browser, so **no Cloudinary key, secret or environment variable is needed** on Railway
or Vercel. Only two public values are stored, in the database, and you edit them in the
admin panel.

## One-time setup (about 2 minutes)

1. Create a free account at [cloudinary.com](https://cloudinary.com) and copy your
   **cloud name** (top of the dashboard).
2. In Cloudinary: **Settings → Upload → Upload presets → Add upload preset**.
   - Set **Signing Mode: Unsigned** (an unsigned preset is required — the upload comes
     from the browser).
   - Optional but recommended: set a max file size, allowed formats, and a folder name.
   - Copy the preset **name**.
3. In your app: open `/admin`, log in, go to the **Theme** tab, and under
   **Product photo uploads (Cloudinary)** paste the cloud name and the unsigned preset
   name. Press **Save Cloudinary details**.

That is all. Nothing to deploy, nothing to restart.

## Using it

- **Admin → Products → Add product / edit a product → Product photo**: press **Upload**
  to pick a file, or paste any image link instead. Uploading sends the file to
  `https://api.cloudinary.com/v1_1/<cloud name>/image/upload` with your unsigned preset,
  and the returned `secure_url` is saved on the product.
- Uploads are limited to image files under 8 MB.
- Cloudinary links are served to customers with automatic format/quality and a width
  cap (`f_auto,q_auto,c_limit,w_...`), so cards and heroes stay light. Links from other
  hosts are used as they are.
- Until the cloud name and preset are saved, the Upload button stays disabled and you
  can still paste a link.

## If an upload fails

- **"Upload failed" / preset error** — the preset is not *unsigned*, or the cloud name
  is wrong. Re-check both in Admin → Theme.
- **400 / "invalid params"** — the preset name has a typo, or the preset was deleted in
  Cloudinary.
- **Photo saved but not showing** — open the image URL directly; if Cloudinary shows
  "Resource not found", the file was deleted from the Cloudinary media library.
- Cloudinary's free plan has a monthly bandwidth/storage limit; large photos count
  against it, so keep the max size low in the preset.
