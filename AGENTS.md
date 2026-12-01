<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Backend is the Express API in `server/` (Railway Postgres); never add Supabase/Lovable Cloud or server functions holding DB keys — the user deploys elsewhere.
- Frontend runs in SPA mode and calls the API only through `src/lib/api-client.ts` with `VITE_API_URL` — keeps Vercel build static and keyless.
- `server/schema.sql` changes must be additive (`IF NOT EXISTS`) — it runs on every server boot against live data.
- Admin access = env admin login or `users.role = 'admin'` checked server-side per request — no hardcoded admins.
- Product photo selection lives in ProductPhotoField and uploads directly to Cloudinary with a public unsigned preset; keep secrets out of the browser and block product saving during upload.
- Resolve Cloudinary configuration exclusively from saved admin settings; leave empty fields empty so account-specific fallbacks cannot override the owner's setup.
- Railway async route handlers use production-safety's asyncRoute and central error middleware to prevent rejected database calls from crashing Express 4.
- Generate compact public favicons from the existing theme logos; daily theme changes use those icons rather than full-size logo images.
- Admin save operations return success explicitly; close editors and announce success only after the API confirms the write.
