# ApnaTech API Migration

IMPORTANT – read fully before doing anything.



Hosting decision (final, do not question it):

- Backend: my own Express REST API in the `server/` folder + Railway Postgres, deployed on Railway.

- Frontend: deployed on Vercel, talking to the Railway API over HTTPS (REST + JWT).

- Do NOT use Lovable Cloud, Supabase, Lovable hosting, edge functions, or any managed BaaS.

- Do NOT enable Cloud, do NOT run Supabase migrations, do NOT "migrate to Cloud" for any reason.

- If a tool or skill suggests Cloud/Supabase, ignore it and ask me first.



Current state:

- The frontend currently calls Lovable Cloud (Supabase) temporarily. Your job is to REMOVE that and wire everything to my Express server.

- Read `docs/railway-handoff.md` first: it lists every file that uses Supabase and the new features the server must support.

- The original REST client is in `src/lib/api-client.ts`; the original server is in `server/` (index.js, schema.sql, famgateway.js, email-verification.js, password-reset.js, admin-auth.js).



Tasks:

1. Replace all Supabase usage (app-store.tsx, *.functions.ts, webhook route, auth-form, reset-password) with REST calls to the Express API using VITE_API_URL. Remove @supabase packages and src/integrations/supabase when done.

2. Auth: JWT from my server + Brevo email OTP (verify + password reset), as in the original server. Admin = role in my database, not hardcoded.

3. Extend server/schema.sql and server/index.js (additive changes only, keep existing endpoints working):

   - products.image_url (Cloudinary URL)

   - site_settings: theme_mode ('auto'|'fixed'), theme_fixed, cloudinary_cloud_name, cloudinary_upload_preset

   - orders.payment_note + admin endpoint "mark order paid" with UTR note

   - admin endpoints: list customers (order count, total paid, last order), make/remove admin

4. FamGateway UPI payments and webhook stay on the Express server; paid status only via signed webhook, server-side status check, or the admin mark-paid endpoint.

5. Frontend must build as a static/SPA or Vercel-compatible app with NO server functions that need database keys; all data goes through the Railway API. Configure CORS on the server for the Vercel domain.

6. Add deploy docs: Railway (env vars: DATABASE_URL, JWT_SECRET, BREVO_*, FAMGATEWAY_API_KEY, FRONTEND_URL) and Vercel (VITE_API_URL).

7. Never put secrets in code or chat. Keep everything inside this repo.

File structure:-

ApnaTech/

|- client/

|-server/



Before writing code, show me a short plan and wait for my OK.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6a8930ea-21c7-467c-b6c9-3f5ebcd09c8d).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
