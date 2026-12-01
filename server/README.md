See ../docs/deploy-railway.md for the full, current deploy guide.

# ApnaTech Backend Server (Railway + PostgreSQL)

## Deploy on Railway

1. Create a new project on [Railway](https://railway.app).
2. Click **Add Service → Database → PostgreSQL**.
3. Click **Add Service → GitHub Repo** (select your repo) and set **Root Directory** to `server`.
4. In the server service **Variables** tab, add:
   - `DATABASE_URL` → `${{Postgres.DATABASE_URL}}`
   - `JWT_SECRET` → any long random string (e.g. 64 hex chars)
   - `CORS_ORIGIN` → your frontend URL (e.g. `https://your-site.lovable.app`)
   - `ADMIN_USERNAME` → your chosen, separate admin username
   - `ADMIN_PASSWORD` → your strong, separate admin password
   - `BREVO_API_KEY` → a transactional email API key from Brevo
   - `BREVO_SENDER_EMAIL` → a sender email verified in your Brevo account
   - `BREVO_SENDER_NAME` → optional display name, such as `ApnaTech`
5. Generate a public domain for the server service in Railway (**Settings → Networking → Generate Domain**).
6. The server automatically runs `schema.sql` on first boot (creates tables and starter products).
7. Open `/admin` and enter `ADMIN_USERNAME` and `ADMIN_PASSWORD`. Customer registration never grants admin access. The main admin can give or remove admin access for any customer from Admin → Customers; those admins sign in with their own email and password.

## Customer email verification

New customers must enter a 6-digit code sent through Brevo before their account is created. Normal login remains email + password without OTP. Forgot-password also uses a Brevo 6-digit code before accepting a new password. Codes expire after 10 minutes, allow five wrong attempts, and can be resent after a 60-second cooldown. Pending registrations and password resets store only bcrypt password hashes and HMAC-hashed OTPs, never plain passwords or plain OTPs.

Keep `BREVO_API_KEY` and the sender settings in Railway Variables only. Never prefix them with `VITE_` or commit them. The signup form shows a delivery error and does not create an account if Brevo is not configured or rejects the send.

## Admin security

Credentials are read only by the Railway server, not stored in the users table or shipped to the browser. Do not prefix them with `VITE_`, commit them, or put them in the frontend environment. If either variable is missing, admin login is disabled. Customer login remains separate.

Admin sessions last eight hours and are kept separately in the browser tab's session storage. Use **Admin logout** to clear the session; closing the tab also clears it. Updating either credential in Railway and redeploying invalidates existing admin sessions. Failed login attempts are limited per IP. Protect the Railway domain with HTTPS.

## Connect Frontend

Set `VITE_API_URL=https://<your-railway-domain>.up.railway.app` in your frontend environment, and the app will use your Railway server for auth, orders, custom requests, products, and settings.
## FamGateway UPI payments

Add these Railway Variables, then redeploy:
- `FAMGATEWAY_API_KEY` → your API key from the FamGateway dashboard
- `FRONTEND_URL` → your website address (customers return here after paying)
- `PUBLIC_SERVER_URL` → this server's public Railway address (used for the payment webhook)

Orders are marked paid only by the signed webhook (`/api/payments/famgateway/webhook`) or a status check against FamGateway, never by the browser.
