# Deploy the frontend on Vercel

The frontend is a browser-only app (SPA mode). It holds no database keys and has no server functions; every read and write goes to the Railway API.

1. Vercel → **Add New Project** → import this repo.
2. Root Directory: repo root (`/`). Framework preset: auto-detect (TanStack Start / Vite). Build command: `bun run build` (or `npm run build`). Install: `bun install`.
3. Environment Variables:

| Variable | Value |
| --- | --- |
| `VITE_API_URL` | `https://<your-railway-domain>` (no trailing slash) |

4. Deploy, then copy the Vercel URL into Railway's `FRONTEND_URL` and redeploy the server so CORS and payment return links use it.
5. Custom domain: add it in Vercel, then add it to Railway `CORS_ORIGIN` (or set it as `FRONTEND_URL`).

`VITE_API_URL` is public (it ships to the browser); never put any secret in a `VITE_` variable.

## Product photos
Photo uploads go from the browser straight to Cloudinary, so Vercel needs nothing extra for them.
Setup (cloud name + unsigned preset, saved in Admin → Theme) is in `docs/cloudinary.md`.
