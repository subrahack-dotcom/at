# Railway + Vercel migration (handoff for next agent)
User rule: NO Lovable Cloud / Supabase. Backend = Express in server/ on Railway; frontend = Vercel SPA via VITE_API_URL.

- [x] Supabase removed from frontend; app-store, admin, payment, auth use src/lib/api-client.ts
- [x] Server: image_url, theme/Cloudinary settings, payment_note, mark-paid, customers, make/remove admin (DB role) + env admin
- [x] Server tests pass (9/9, run against pglite-server with -e pgcrypto -m 10); app tests 17/17; typecheck OK
- [x] docs/deploy-railway.md, docs/deploy-vercel.md
- [x] Browser check (store loads from API, env admin login, Customers tab): run pglite + `node server/index.js` on :4000 and a second vite with VITE_API_URL=http://localhost:4000; test admin login, Customers tab, mark paid, product save
- [x] Verify `bun run build` produces Vercel-ready output (nitro auto-detects Vercel preset)
- [x] Cloudinary: docs/cloudinary.md (setup: cloud name + unsigned preset in Admin → Theme), browser check of the whole upload flow (POST to api.cloudinary.com with upload_preset + file, returned URL saved, photo renders in editor and store with f_auto,q_auto,c_limit,w_*)
- [ ] Optional: move frontend into client/ (user asked for ApnaTech/client + server; kept at root because Lovable preview needs root)
- [ ] User: set Railway env vars and Vercel VITE_API_URL, then deploy

## Import into Lovable (Dec 2026)
- [x] Frontend, server/ and docs imported; missing src/lib/home-path.ts recreated
- [x] Keep the Railway backend; never move this project to Lovable Cloud
- [ ] Set VITE_API_URL to the live Railway server URL so products, login and orders load

## Admin customer emails
- [x] Keep the existing Railway Express/Postgres backend and Brevo sender; no Lovable Cloud
- [x] Add one-user, all-user and expiring-plan audiences with plan-expiry and announcement templates
- [x] Add one-month expiry tracking when an order is marked paid
- [x] Run server tests and verify the admin email flow end to end

## Direct admin product photos
- [x] Make device photo selection the primary action; keep links optional
- [x] Show upload errors and prevent saving products during photo upload
- [x] Keep Cloudinary configuration exclusively in the existing admin settings; remove account-specific code defaults
- [ ] Verify against the user's live Cloudinary account (needs a real product photo and connected Railway admin session)

## Production readiness
- [x] Tab icons: /favicon.ico added (browsers and crawlers ask for it), web manifest with 192/512 icons, theme colour
- [x] Fix false save-success feedback (product delete now confirms and reports failure) and API failure handling
- [x] Railway startup checks, async error handling, private-response headers and graceful shutdown (already in server/index.js)
- [x] Customer sign-in throttled (10 wrong passwords per email + address / 15 min)
- [x] Fixed a hook called after an early return on the product page; stable store references to stop needless re-renders; header logos shrunk
- [x] Tests (app + server against Postgres), typecheck and production build pass
- [ ] Live verification of login, real email, photo uploads and payments (blocked by live Railway URL and deployment access)

## Admin plans, notifications, buyers (Dec 2026)
- [x] Add / remove plans per product (1–6), with a trial-plan shortcut; plan names must be unique
- [x] Notifications: deleted 2 hours after being seen, swipe right or ✕ to delete, Clear all
- [x] Buyers tab: paid customers only, filter by plan / product / expiry status, sort by expiry
