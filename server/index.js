import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pg from "pg";
import { createAdminAuth } from "./admin-auth.js";
import { createEmailVerificationRoutes } from "./email-verification.js";
import { createPasswordResetRoutes } from "./password-reset.js";
import { createFamGateway } from "./famgateway.js";
import { createAdminEmailRoutes } from "./admin-email.js";
import { asyncRoute, apiErrorHandler, createAttemptLimiter, productionConfigErrors } from "./production-safety.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error("Missing JWT_SECRET environment variable.");
  process.exit(1);
}

const configErrors = productionConfigErrors(process.env);
if (configErrors.length) {
  console.error("Production configuration incomplete:", configErrors.join(" "));
  process.exit(1);
}

const pool = new pg.Pool({
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
  max: 10,
  connectionString: process.env.DATABASE_URL,
  ssl:
    process.env.DATABASE_URL?.includes("railway") || process.env.NODE_ENV === "production"
      ? { rejectUnauthorized: false }
      : false,
});

pool.on("error", (error) => console.error("Idle database connection failed", { code: error.code }));

const BOT_TOKEN_PATTERN = /^[0-9]{5,15}:[A-Za-z0-9_-]{30,50}$/;
const ORDER_STATUSES = new Set(["Pending", "Setting up", "Live", "Cancelled"]);
const REQUEST_STATUSES = new Set(["New", "Reviewing", "Quoted", "Closed"]);

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
const { login: adminLogin, requireAdmin: requireEnvAdmin } = createAdminAuth(JWT_SECRET);
// Allowed browser origins: FRONTEND_URL plus any extra CORS_ORIGIN entries (comma separated).
// Localhost is allowed only outside production so local development works.
const allowedOrigins = [process.env.FRONTEND_URL, ...(process.env.CORS_ORIGIN || "").split(",")]
  .map((s) => (s || "").trim().replace(/\/+$/, ""))
  .filter(Boolean);
const allowAll = allowedOrigins.includes("*");
const isLocal = (o) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);

app.set("trust proxy", 1);
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowAll || allowedOrigins.includes(origin)) return cb(null, true);
      if (process.env.NODE_ENV !== "production" && isLocal(origin)) return cb(null, true);
      cb(null, false);
    },
  }),
);
app.use(express.json({ limit: "1mb", verify: (req, _res, buf) => { req.rawBody = buf.toString("utf8"); } }));

const famgateway = createFamGateway(process.env.FAMGATEWAY_API_KEY);
const FRONTEND_URL = (process.env.FRONTEND_URL || "").replace(/\/+$/, "");
const PUBLIC_SERVER_URL = (process.env.PUBLIC_SERVER_URL || "").replace(/\/+$/, "");

async function startCheckout(order) {
  if (!famgateway.enabled || order.payment_status === "paid" || !(order.price > 0)) return null;
  const fg = await famgateway.createOrder({
    amount: order.price,
    redirectUrl: FRONTEND_URL ? `${FRONTEND_URL}/dashboard?paid=${order.id}` : "",
    webhookUrl: PUBLIC_SERVER_URL ? `${PUBLIC_SERVER_URL}/api/payments/famgateway/webhook` : "",
    customerName: order.customer_name,
    customerEmail: order.customer_email,
  });
  await pool.query("UPDATE orders SET payment_ref = $1 WHERE id = $2", [fg.orderId, order.id]);
  return fg.checkoutUrl;
}

async function markPaid(paymentRef, utr) {
  await pool.query(
    `UPDATE orders SET payment_status = 'paid', payment_utr = COALESCE($2, payment_utr), paid_at = COALESCE(paid_at, now()),
       expires_at = COALESCE(expires_at, now() + interval '1 month')
     WHERE payment_ref = $1`,
    [paymentRef, utr || null],
  );
}

function cleanImageUrl(value) {
  const url = String(value ?? "").trim();
  if (!url) return "";
  return /^https:\/\/[^\s"'<>]+$/.test(url) && url.length <= 1000 ? url : "";
}

const signToken = (u) => jwt.sign({ sub: u.id, email: u.email, role: u.role }, JWT_SECRET, { expiresIn: "30d" });

const toProduct = (r) => ({
  id: r.id,
  slug: r.slug,
  kind: r.kind,
  name: r.name,
  tagline: r.tagline,
  description: r.description,
  icon: r.icon,
  hue: r.hue,
  features: r.features ?? [],
  plans: r.plans ?? [],
  delivery: r.delivery,
  popular: r.popular,
  active: r.active,
  imageUrl: r.image_url ?? "",
});

const toSettings = (r) => ({
  brandName: r.brand_name,
  announcement: r.announcement,
  heroTitle: r.hero_title,
  heroHighlight: r.hero_highlight,
  heroSubtitle: r.hero_subtitle,
  supportTelegram: r.support_telegram,
  themeMode: r.theme_mode === "fixed" ? "fixed" : "auto",
  themeFixed: r.theme_fixed ?? "",
  cloudinaryCloudName: r.cloudinary_cloud_name ?? "",
  cloudinaryUploadPreset: r.cloudinary_upload_preset ?? "",
});

const toOrder = (r) => ({
  id: r.id,
  userId: r.user_id,
  productId: r.product_id,
  productName: r.product_name,
  planName: r.plan_name,
  price: r.price,
  projectName: r.project_name,
  telegram: r.telegram,
  customerName: r.customer_name,
  customerEmail: r.customer_email,
  status: r.status,
  botTokenHint: r.bot_token_hint,
  paymentStatus: r.payment_status === "paid" ? "paid" : "unpaid",
  paymentNote: r.payment_note ?? "",
  paidAt: r.paid_at ?? null,
  expiresAt: r.expires_at ?? null,
  createdAt: r.created_at,
});

// Shown to a banned customer at login and on every signed-in request.
const banMessage = (reason) =>
  reason ? `Your account has been banned. Reason: ${reason}` : "Your account has been banned. Please contact support.";

const toRequest = (r) => ({
  id: r.id,
  type: r.type,
  title: r.title,
  details: r.details,
  budget: r.budget,
  telegram: r.telegram,
  customerName: r.customer_name,
  customerEmail: r.customer_email,
  status: r.status,
  createdAt: r.created_at,
});

async function requireAuth(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Not signed in" });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof payload !== "object" || payload.type === "admin") return res.status(401).json({ error: "Customer login required" });
    const { rows } = await pool.query("SELECT id, name, email, role, banned_at, ban_reason FROM users WHERE id = $1", [payload.sub]);
    if (!rows[0]) return res.status(401).json({ error: "Account not found" });
    if (rows[0].banned_at) return res.status(403).json({ error: banMessage(rows[0].ban_reason), banned: true });
    // Customer routes always act as the customer; admin rights are only used by requireAdmin.
    req.user = { ...rows[0], role: "user", isAdmin: rows[0].role === "admin" };
    next();
  } catch {
    res.status(401).json({ error: "Session expired" });
  }
}

// Admin access: either the environment admin (ADMIN_USERNAME/ADMIN_PASSWORD login) or a
// signed-in customer whose users.role is 'admin' in the database (checked on every request).
async function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  let payload = null;
  try {
    payload = token ? jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] }) : null;
  } catch {
    payload = null;
  }
  if (payload && typeof payload === "object" && payload.type !== "admin" && payload.sub) {
    try {
      const { rows } = await pool.query("SELECT id, role, banned_at FROM users WHERE id = $1", [payload.sub]);
      if (rows[0]?.role === "admin" && !rows[0].banned_at) {
        req.adminUserId = rows[0].id;
        return next();
      }
      return res.status(403).json({ error: "This account does not have admin access." });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Could not check admin access" });
    }
  }
  return requireEnvAdmin(req, res, next);
}

app.post("/api/admin/login", adminLogin);
app.get("/api/admin/me", requireAdmin, (_req, res) => res.json({ isAdmin: true }));
app.get("/api/admin/orders", requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM orders ORDER BY created_at DESC");
  res.json({ orders: rows.map(toOrder) });
}));
app.get("/api/admin/requests", requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM custom_requests ORDER BY created_at DESC");
  res.json({ requests: rows.map(toRequest) });
}));
app.use("/api/admin/emails", createAdminEmailRoutes({ pool, requireAdmin }));

app.get("/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
}));

app.get("/api/public", asyncRoute(async (_req, res) => {
  const [p, s] = await Promise.all([
    pool.query("SELECT * FROM products WHERE active = true ORDER BY sort_order, created_at"),
    pool.query("SELECT * FROM site_settings WHERE id = 1"),
  ]);
  res.json({ products: p.rows.map(toProduct), settings: s.rows[0] ? toSettings(s.rows[0]) : null });
}));

app.use("/api/auth", createEmailVerificationRoutes({ pool, signToken, secret: JWT_SECRET }));
app.use("/api/auth/password", createPasswordResetRoutes({ pool, secret: JWT_SECRET }));

// Slows password guessing: 10 wrong passwords per email and address lock sign-in for 15 minutes.
const loginLimiter = createAttemptLimiter({ max: 10, windowMs: 15 * 60 * 1000 });
app.post("/api/auth/login", asyncRoute(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase().slice(0, 254);
  const password = String(req.body?.password || "");
  const attemptKey = `${req.ip}|${email}`;
  if (loginLimiter.blocked(attemptKey)) return res.status(429).json({ error: "Too many attempts. Please try again later." });
  const { rows } = await pool.query("SELECT id, name, email, password_hash, role, banned_at, ban_reason FROM users WHERE email = $1", [email]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) {
    loginLimiter.fail(attemptKey);
    return res.status(401).json({ error: "Wrong email or password" });
  }
  loginLimiter.reset(attemptKey);
  if (u.banned_at) return res.status(403).json({ error: banMessage(u.ban_reason), banned: true });
  res.json({
    token: signToken(u),
    user: { id: u.id, name: u.name, email: u.email },
    isAdmin: u.role === "admin",
  });
}));

app.get("/api/auth/me", requireAuth, (req, res) => {
  const u = req.user;
  res.json({ user: { id: u.id, name: u.name, email: u.email }, isAdmin: u.isAdmin });
});

app.get("/api/orders", requireAuth, asyncRoute(async (req, res) => {
  const isAdmin = req.user.role === "admin";
  const { rows } = isAdmin
    ? await pool.query("SELECT * FROM orders ORDER BY created_at DESC")
    : await pool.query("SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC", [req.user.id]);
  res.json({ orders: rows.map(toOrder) });
}));

app.post("/api/orders", requireAuth, asyncRoute(async (req, res) => {
  const { productId, planName, projectName, telegram } = req.body || {};
  const { rows: pRows } = await pool.query("SELECT * FROM products WHERE id = $1 AND active = true", [productId]);
  const product = pRows[0];
  if (!product) return res.status(400).json({ error: "This item is not available" });
  const plan = (product.plans || []).find((pl) => pl.name === planName);
  if (!plan) return res.status(400).json({ error: "This plan is not available" });
  const { rows } = await pool.query(
    `INSERT INTO orders (user_id, product_id, product_name, plan_name, price, project_name, telegram, customer_name, customer_email)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [req.user.id, product.id, product.name, plan.name, Number(plan.price), String(projectName || "").trim(), String(telegram || "").trim(), req.user.name, req.user.email],
  );
  let checkoutUrl = null;
  try {
    checkoutUrl = await startCheckout(rows[0]);
  } catch (err) {
    console.error(err);
  }
  res.status(201).json({ order: toOrder(rows[0]), checkoutUrl });
}));

app.post("/api/orders/:id/pay", requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
  const order = rows[0];
  if (!order) return res.status(404).json({ error: "Order not found" });
  if (order.payment_status === "paid") return res.status(400).json({ error: "Already paid" });
  if (!famgateway.enabled) return res.status(503).json({ error: "Online payment is not available right now" });
  try {
    const checkoutUrl = await startCheckout(order);
    res.json({ checkoutUrl });
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Could not start payment. Please try again." });
  }
}));

app.post("/api/orders/:id/payment-check", requireAuth, asyncRoute(async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM orders WHERE id = $1 AND user_id = $2", [req.params.id, req.user.id]);
  const order = rows[0];
  if (!order) return res.status(404).json({ error: "Order not found" });
  if (order.payment_status !== "paid" && order.payment_ref && famgateway.enabled) {
    try {
      if (await famgateway.isPaid(order.payment_ref)) await markPaid(order.payment_ref, null);
    } catch (err) {
      console.error(err);
    }
  }
  const { rows: fresh } = await pool.query("SELECT * FROM orders WHERE id = $1", [order.id]);
  res.json({ order: toOrder(fresh[0]) });
}));

app.post("/api/payments/famgateway/webhook", asyncRoute(async (req, res) => {
  if (!famgateway.verifySignature(req.rawBody, req.get("x-famgateway-signature"))) {
    return res.status(403).send("Invalid signature");
  }
  const { event, order_id: ref, amount, transaction_id: utr } = req.body || {};
  if (event === "payment.success" && ref) {
    const { rows } = await pool.query("SELECT price FROM orders WHERE payment_ref = $1", [String(ref)]);
    if (rows[0] && Number(amount) >= Number(rows[0].price)) await markPaid(String(ref), utr ? String(utr) : null);
  }
  res.send("ok");
}));

app.patch("/api/orders/:id/status", requireAdmin, asyncRoute(async (req, res) => {
  const status = String(req.body?.status || "");
  if (!ORDER_STATUSES.has(status)) return res.status(400).json({ error: "Invalid status" });
  await pool.query("UPDATE orders SET status = $1 WHERE id = $2", [status, req.params.id]);
  res.json({ ok: true });
}));

app.post("/api/orders/:id/bot-token", requireAuth, asyncRoute(async (req, res) => {
  const token = String(req.body?.token || "").trim();
  if (!BOT_TOKEN_PATTERN.test(token)) {
    return res.status(400).json({ error: "This does not look like a bot token from BotFather" });
  }
  const { rows } = await pool.query(
    "SELECT id FROM orders WHERE id = $1 AND user_id = $2 AND status <> 'Cancelled'",
    [req.params.id, req.user.id],
  );
  if (!rows[0]) return res.status(404).json({ error: "Order not found" });
  const hint = `${token.split(":")[0]}:…${token.slice(-4)}`;
  await pool.query(
    "INSERT INTO bot_tokens (order_id, token) VALUES ($1, $2) ON CONFLICT (order_id) DO UPDATE SET token = EXCLUDED.token, updated_at = now()",
    [req.params.id, token],
  );
  await pool.query("UPDATE orders SET bot_token_hint = $1 WHERE id = $2", [hint, req.params.id]);
  res.json({ hint });
}));

app.get("/api/orders/:id/bot-token", requireAdmin, asyncRoute(async (req, res) => {
  const { rows } = await pool.query("SELECT token FROM bot_tokens WHERE order_id = $1", [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: "Token not found" });
  res.json({ token: rows[0].token });
}));

app.get("/api/requests", requireAuth, asyncRoute(async (req, res) => {
  const isAdmin = req.user.role === "admin";
  const { rows } = isAdmin
    ? await pool.query("SELECT * FROM custom_requests ORDER BY created_at DESC")
    : await pool.query("SELECT * FROM custom_requests WHERE user_id = $1 ORDER BY created_at DESC", [req.user.id]);
  res.json({ requests: rows.map(toRequest) });
}));

app.post("/api/requests", requireAuth, asyncRoute(async (req, res) => {
  const { type, title, details, budget, telegram } = req.body || {};
  const { rows } = await pool.query(
    `INSERT INTO custom_requests (user_id, type, title, details, budget, telegram, customer_name, customer_email)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [req.user.id, String(type || ""), String(title || ""), String(details || ""), String(budget || ""), String(telegram || ""), req.user.name, req.user.email],
  );
  res.status(201).json({ request: toRequest(rows[0]) });
}));

app.patch("/api/requests/:id/status", requireAdmin, asyncRoute(async (req, res) => {
  const status = String(req.body?.status || "");
  if (!REQUEST_STATUSES.has(status)) return res.status(400).json({ error: "Invalid status" });
  await pool.query("UPDATE custom_requests SET status = $1 WHERE id = $2", [status, req.params.id]);
  res.json({ ok: true });
}));

app.get("/api/admin/products", requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM products ORDER BY sort_order, created_at");
  res.json({ products: rows.map(toProduct) });
}));

app.put("/api/admin/products/:id", requireAdmin, asyncRoute(async (req, res) => {
  const p = req.body || {};
  try {
    await pool.query(
      `INSERT INTO products (id, slug, kind, name, tagline, description, icon, hue, features, plans, delivery, popular, active, sort_order, image_url)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (id) DO UPDATE SET
         slug=EXCLUDED.slug, kind=EXCLUDED.kind, name=EXCLUDED.name, tagline=EXCLUDED.tagline,
         description=EXCLUDED.description, icon=EXCLUDED.icon, hue=EXCLUDED.hue,
         features=EXCLUDED.features, plans=EXCLUDED.plans, delivery=EXCLUDED.delivery,
         popular=EXCLUDED.popular, active=EXCLUDED.active, sort_order=EXCLUDED.sort_order,
         image_url=EXCLUDED.image_url`,
      [
        req.params.id, p.slug, p.kind, p.name, p.tagline ?? "", p.description ?? "",
        p.icon ?? "bot", p.hue ?? "cyan", JSON.stringify(p.features ?? []), JSON.stringify(p.plans ?? []),
        p.delivery ?? "", Boolean(p.popular), Boolean(p.active), Number(p.sortOrder ?? 0),
        cleanImageUrl(p.imageUrl),
      ],
    );
    res.json({ ok: true });
  } catch (err) {
    if (err.code === "23505") return res.status(409).json({ error: "That link name is already used." });
    console.error(err);
    res.status(500).json({ error: "Could not save the product." });
  }
}));

app.delete("/api/admin/products/:id", requireAdmin, asyncRoute(async (req, res) => {
  await pool.query("DELETE FROM products WHERE id = $1", [req.params.id]);
  res.json({ ok: true });
}));

app.patch("/api/admin/settings", requireAdmin, asyncRoute(async (req, res) => {
  const s = req.body || {};
  const fields = [];
  const values = [];
  const map = {
    brandName: "brand_name",
    announcement: "announcement",
    heroTitle: "hero_title",
    heroHighlight: "hero_highlight",
    heroSubtitle: "hero_subtitle",
    supportTelegram: "support_telegram",
    themeMode: "theme_mode",
    themeFixed: "theme_fixed",
    cloudinaryCloudName: "cloudinary_cloud_name",
    cloudinaryUploadPreset: "cloudinary_upload_preset",
  };
  if (s.themeMode !== undefined && s.themeMode !== "auto" && s.themeMode !== "fixed") {
    return res.status(400).json({ error: "Theme mode must be auto or fixed" });
  }
  for (const [k, col] of Object.entries(map)) {
    if (s[k] !== undefined) {
      values.push(s[k]);
      fields.push(`${col} = $${values.length}`);
    }
  }
  if (fields.length > 0) {
    await pool.query(`UPDATE site_settings SET ${fields.join(", ")} WHERE id = 1`, values);
  }
  res.json({ ok: true });
}));

// Admin: mark an order paid by hand (e.g. after checking a UPI UTR in the bank app).
app.post("/api/admin/orders/:id/mark-paid", requireAdmin, asyncRoute(async (req, res) => {
  const note = String(req.body?.note ?? "").trim().slice(0, 200) || "Marked paid by admin";
  const { rowCount } = await pool.query(
    `UPDATE orders SET payment_status = 'paid', paid_at = COALESCE(paid_at, now()),
       expires_at = COALESCE(expires_at, now() + interval '1 month'), payment_note = $2
     WHERE id = $1`,
    [req.params.id, note],
  ).catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Order not found" });
  res.json({ ok: true });
}));

app.get("/api/admin/customers", requireAdmin, asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.role, u.created_at, u.banned_at, u.ban_reason,
            COUNT(o.id)::int AS order_count,
            COALESCE(SUM(o.price) FILTER (WHERE o.payment_status = 'paid'), 0)::int AS total_paid,
            MAX(o.created_at) AS last_order_at
       FROM users u LEFT JOIN orders o ON o.user_id = u.id
      GROUP BY u.id ORDER BY u.created_at DESC LIMIT 2000`,
  );
  res.json({
    customers: rows.map((r) => ({
      id: r.id, name: r.name, email: r.email, joinedAt: r.created_at, isAdmin: r.role === "admin",
      banned: Boolean(r.banned_at), banReason: r.ban_reason || "",
      orderCount: r.order_count, totalPaid: r.total_paid, lastOrderAt: r.last_order_at,
    })),
  });
}));

async function setRole(req, res, role) {
  if (role === "user" && req.adminUserId && req.adminUserId === req.params.id) {
    return res.status(400).json({ error: "You can't remove your own admin access" });
  }
  const { rowCount } = await pool.query("UPDATE users SET role = $2 WHERE id = $1", [req.params.id, role])
    .catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Customer not found" });
  res.json({ ok: true });
}
app.post("/api/admin/users/:id/admin", requireAdmin, asyncRoute((req, res) => setRole(req, res, "admin")));
app.delete("/api/admin/users/:id/admin", requireAdmin, asyncRoute((req, res) => setRole(req, res, "user")));

// Ban / unban a customer. A banned customer cannot sign in or use any signed-in page.
app.post("/api/admin/users/:id/ban", requireAdmin, asyncRoute(async (req, res) => {
  if (req.adminUserId && req.adminUserId === req.params.id) {
    return res.status(400).json({ error: "You can't ban your own account" });
  }
  const reason = String(req.body?.reason || "").trim().slice(0, 300);
  const { rowCount } = await pool.query("UPDATE users SET banned_at = now(), ban_reason = $2 WHERE id = $1", [req.params.id, reason])
    .catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Customer not found" });
  res.json({ ok: true });
}));
app.delete("/api/admin/users/:id/ban", requireAdmin, asyncRoute(async (req, res) => {
  const { rowCount } = await pool.query("UPDATE users SET banned_at = NULL, ban_reason = '' WHERE id = $1", [req.params.id])
    .catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Customer not found" });
  res.json({ ok: true });
}));

// Warning or message from the admin to one customer. It pops up for the customer until they
// close it once (seen_at), then stays in their notification list for 2 hours and is deleted.
// The customer can also delete one, or clear them all, at any time.
app.post("/api/admin/users/:id/notifications", requireAdmin, asyncRoute(async (req, res) => {
  const message = String(req.body?.message || "").trim().slice(0, 1000);
  const kind = req.body?.kind === "warning" ? "warning" : "notice";
  if (!message) return res.status(400).json({ error: "Please write a message" });
  const { rowCount } = await pool.query(
    "INSERT INTO user_notifications (user_id, kind, message) SELECT id, $2, $3 FROM users WHERE id = $1",
    [req.params.id, kind, message],
  ).catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Customer not found" });
  res.json({ ok: true });
}));
app.get("/api/notifications", requireAuth, asyncRoute(async (req, res) => {
  await pool.query(
    "DELETE FROM user_notifications WHERE user_id = $1 AND seen_at IS NOT NULL AND seen_at < now() - interval '2 hours'",
    [req.user.id],
  );
  const { rows } = await pool.query(
    "SELECT id, kind, message, seen_at, created_at FROM user_notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50",
    [req.user.id],
  );
  res.json({
    notifications: rows.map((r) => ({ id: r.id, kind: r.kind, message: r.message, seen: Boolean(r.seen_at), createdAt: r.created_at })),
  });
}));
app.post("/api/notifications/:id/seen", requireAuth, asyncRoute(async (req, res) => {
  const { rowCount } = await pool.query(
    "UPDATE user_notifications SET seen_at = COALESCE(seen_at, now()) WHERE id = $1 AND user_id = $2",
    [req.params.id, req.user.id],
  ).catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Notification not found" });
  res.json({ ok: true });
}));
app.delete("/api/notifications", requireAuth, asyncRoute(async (req, res) => {
  await pool.query("DELETE FROM user_notifications WHERE user_id = $1", [req.user.id]);
  res.json({ ok: true });
}));
app.delete("/api/notifications/:id", requireAuth, asyncRoute(async (req, res) => {
  const { rowCount } = await pool.query(
    "DELETE FROM user_notifications WHERE id = $1 AND user_id = $2",
    [req.params.id, req.user.id],
  ).catch(() => ({ rowCount: 0 }));
  if (!rowCount) return res.status(404).json({ error: "Notification not found" });
  res.json({ ok: true });
}));

app.use((_req, res) => res.status(404).json({ error: "Endpoint not found." }));
app.use(apiErrorHandler);

async function start() {
  const schemaSql = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  await pool.query(schemaSql);
  const server = app.listen(PORT, () => console.log(`ApnaTech API server listening on port ${PORT}`));
  server.on("error", (error) => { console.error("API server failed to listen", { code: error.code }); process.exit(1); });
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => process.exit(1), 10_000);
    deadline.unref();
    server.close(async () => {
      try { await pool.end(); process.exit(0); } catch { process.exit(1); }
    });
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});