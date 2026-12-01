# Deploy the API on Railway (Express + Postgres)

1. Railway → New project → **Add Service → Database → PostgreSQL**.
2. **Add Service → GitHub Repo** → pick this repo → Settings → **Root Directory: `server`**.
   Start command: `npm start` (Railway detects Node from `server/package.json`).
3. Server service → **Variables** (values only in Railway, never in the repo):

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
| `JWT_SECRET` | long random string (64+ chars) |
| `ADMIN_USERNAME` | main admin username |
| `ADMIN_PASSWORD` | main admin password (strong) |
| `BREVO_API_KEY` | Brevo → SMTP & API → API keys |
| `BREVO_SENDER_EMAIL` | sender verified in Brevo |
| `BREVO_SENDER_NAME` | optional, e.g. `ApnaTech` |
| `FAMGATEWAY_API_KEY` | FamGateway dashboard API key |
| `FRONTEND_URL` | your Vercel URL, e.g. `https://apnatech.vercel.app` (no trailing slash) |
| `PUBLIC_SERVER_URL` | this Railway service's public URL (used for the FamGateway webhook) |
| `CORS_ORIGIN` | optional extra allowed origins, comma separated (e.g. a custom domain) |
| `NODE_ENV` | `production` |

4. Settings → Networking → **Generate Domain**. Put that URL in `PUBLIC_SERVER_URL` and in Vercel's `VITE_API_URL`.
5. On every boot the server runs `schema.sql` (all `CREATE ... IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS`), so new columns are added automatically without touching data.
6. FamGateway dashboard → webhook URL: `https://<railway-domain>/api/payments/famgateway/webhook`.
7. Check `https://<railway-domain>/health` returns `{"ok":true}`.

## Admin access
- Main admin: log in at `/admin` with `ADMIN_USERNAME` + `ADMIN_PASSWORD`.
- Extra admins: in Admin → Customers press **Make admin** on a customer. That person logs in at `/admin` (or normal login) with their own email + password. **Remove admin** takes it away. An admin cannot remove their own access.

## Payments
An order becomes paid only by: the signed FamGateway webhook, the server-side status check after the customer returns, or an admin using **Mark as paid** (with a UTR note).

## CORS
Only `FRONTEND_URL` and `CORS_ORIGIN` entries may call the API from a browser. Localhost is allowed only when `NODE_ENV` is not `production`.

## Tests
`cd server && npm install && TEST_DATABASE_URL=postgres://... npm test` (use an empty throwaway database — the integration test wipes it).
