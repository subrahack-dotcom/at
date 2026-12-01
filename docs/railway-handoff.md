# Handoff status

Supabase/Lovable Cloud has been removed. The frontend talks only to the Express API in `server/` via `VITE_API_URL` (JWT in the Authorization header).
Done: products.image_url, site_settings theme/Cloudinary columns, orders.payment_note, admin mark-paid, customers list, make/remove admin (DB role).
Deploy: see `deploy-railway.md` and `deploy-vercel.md`.
