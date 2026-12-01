import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { spawn } from "node:child_process";
import http from "node:http";
import jwt from "jsonwebtoken";
import pg from "pg";

const enabled = Boolean(process.env.TEST_DATABASE_URL);
const fixture = {
  ADMIN_USERNAME: "fixture-owner",
  ADMIN_PASSWORD: "fixture-password-not-for-use",
  JWT_SECRET: "test-only-signing-key-not-for-deployment",
  BREVO_API_KEY: "fixture-brevo-key-not-for-use",
  BREVO_SENDER_EMAIL: "sender@example.test",
};
const base = "http://127.0.0.1:4107";
const sentEmails = [];
let child;
let pool;
let brevo;

before(async () => {
  if (!enabled) return;
  sentEmails.length = 0;
  brevo = http.createServer(async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    sentEmails.push(JSON.parse(body));
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ messageId: "fixture-message" }));
  });
  brevo.listen(0, "127.0.0.1");
  await new Promise((resolve) => brevo.once("listening", resolve));
  const brevoPort = brevo.address().port;

  pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  child = spawn(process.execPath, ["index.js"], {
    cwd: new URL(".", import.meta.url),
    env: {
      ...process.env,
      ...fixture,
      BREVO_API_URL: `http://127.0.0.1:${brevoPort}/v3/smtp/email`,
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      PORT: "4107",
      NODE_ENV: "test",
    },
    stdio: "ignore",
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    try { if ((await fetch(`${base}/health`)).ok) return; } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Test API did not start");
});

after(async () => {
  if (child) {
    const ended = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await ended;
  }
  if (brevo) await new Promise((resolve) => brevo.close(resolve));
  await pool?.end();
});

async function request(path, method = "GET", token, body) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${base}${path}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) });
}

async function registerAndVerify(name, email, password) {
  const started = await request("/api/auth/register", "POST", null, { name, email, password });
  assert.equal(started.status, 202);
  const { verificationId } = await started.json();
  const message = sentEmails.find((item) => item.to[0].email === email);
  assert.ok(message, "Brevo received the transactional OTP email");
  const code = message.textContent.match(/code is (\d{6})/)[1];
  const verified = await request("/api/auth/register/verify", "POST", null, { verificationId, code });
  assert.equal(verified.status, 201);
  return verified.json();
}

test("Brevo OTP is required before the customer account is created", { skip: !enabled }, async () => {
  const email = "otp-check@example.test";
  const started = await request("/api/auth/register", "POST", null, { name: "OTP Check", email, password: "fixture-password" });
  assert.equal(started.status, 202);
  const { verificationId } = await started.json();
  assert.equal((await pool.query("SELECT id FROM users WHERE email = $1", [email])).rowCount, 0);
  const { rows } = await pool.query("SELECT expires_at FROM email_verifications WHERE id = $1", [verificationId]);
  const ttlSeconds = (new Date(rows[0].expires_at).getTime() - Date.now()) / 1000;
  assert.ok(ttlSeconds > 570 && ttlSeconds <= 600, "OTP expires in ten minutes");

  const message = sentEmails.find((item) => item.to[0].email === email);
  const code = message.textContent.match(/code is (\d{6})/)[1];
  const wrongCode = code === "000000" ? "000001" : "000000";
  assert.equal((await request("/api/auth/register/verify", "POST", null, { verificationId, code: wrongCode })).status, 401);
  assert.equal((await pool.query("SELECT id FROM users WHERE email = $1", [email])).rowCount, 0);

  const verified = await request("/api/auth/register/verify", "POST", null, { verificationId, code });
  assert.equal(verified.status, 201);
  const customer = await verified.json();
  assert.equal(customer.isAdmin, false);
  assert.equal((await pool.query("SELECT id FROM users WHERE email = $1", [email])).rowCount, 1);
});

test("forgot password requires a Brevo OTP and replaces the old password", { skip: !enabled }, async () => {
  const email = "reset-check@example.test";
  await registerAndVerify("Reset Check", email, "old-fixture-password");
  const requested = await request("/api/auth/password/forgot", "POST", null, { email });
  assert.equal(requested.status, 202);
  const { verificationId } = await requested.json();
  const message = sentEmails.find((item) => item.to[0].email === email && item.subject.includes("password reset"));
  assert.ok(message, "Brevo received the password reset email");
  const code = message.textContent.match(/code is (\d{6})/)[1];
  const wrongCode = code === "000000" ? "000001" : "000000";
  assert.equal((await request("/api/auth/password/reset", "POST", null, { verificationId, code: wrongCode, password: "new-fixture-password" })).status, 401);
  assert.equal((await request("/api/auth/password/reset", "POST", null, { verificationId, code, password: "new-fixture-password" })).status, 200);
  assert.equal((await request("/api/auth/login", "POST", null, { email, password: "old-fixture-password" })).status, 401);
  assert.equal((await request("/api/auth/login", "POST", null, { email, password: "new-fixture-password" })).status, 200);
});

test("customers get admin access only when an admin grants the database role", { skip: !enabled }, async () => {
  const customer = await registerAndVerify("Fixture Buyer", "fixture-buyer@example.test", "fixture-buyer-password");
  assert.equal(customer.isAdmin, false);
  const { rows } = await pool.query("SELECT role FROM users WHERE id = $1", [customer.user.id]);
  assert.equal(rows[0].role, "user");
  await pool.query(
    `INSERT INTO products (id, slug, kind, name, plans) VALUES ('p-shopbot', 'shop-bot', 'bot', 'Shop Bot', '[{"name":"Starter","price":199}]')
     ON CONFLICT (id) DO NOTHING`,
  );
  const orderResponse = await request("/api/orders", "POST", customer.token, { productId: "p-shopbot", planName: "Starter", projectName: "Fixture Store", telegram: "@fixture" });
  assert.equal(orderResponse.status, 201);
  const { order } = await orderResponse.json();

  const endpoints = [
    ["/api/admin/me", "GET"], ["/api/admin/products", "GET"], ["/api/admin/orders", "GET"], ["/api/admin/requests", "GET"],
    ["/api/admin/customers", "GET"], ["/api/admin/emails/expiring", "GET"], ["/api/admin/emails/send", "POST"],
    [`/api/admin/orders/${order.id}/mark-paid`, "POST"], [`/api/admin/users/${customer.user.id}/admin`, "POST"],
    [`/api/orders/${order.id}/bot-token`, "GET"],
  ];
  for (const [path, method] of endpoints) {
    assert.equal((await request(path, method)).status, 401, `${method} ${path} signed out`);
    assert.equal((await request(path, method, customer.token)).status, 403, `${method} ${path} customer`);
  }

  const login = await request("/api/admin/login", "POST", null, { username: fixture.ADMIN_USERNAME, password: fixture.ADMIN_PASSWORD });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  const list = await (await request("/api/admin/customers", "GET", token)).json();
  const row = list.customers.find((c) => c.id === customer.user.id);
  assert.equal(row.orderCount, 1);
  assert.equal(row.totalPaid, 0);

  assert.equal((await request(`/api/admin/orders/${order.id}/mark-paid`, "POST", token, { note: "UTR 123456789012" })).status, 200);
  const paid = (await (await request("/api/admin/orders", "GET", token)).json()).orders.find((o) => o.id === order.id);
  assert.equal(paid.paymentStatus, "paid");
  assert.equal(paid.paymentNote, "UTR 123456789012");
  const { rows: subscriptionRows } = await pool.query("SELECT paid_at, expires_at FROM orders WHERE id = $1", [order.id]);
  assert.ok(subscriptionRows[0].paid_at);
  assert.ok(subscriptionRows[0].expires_at);
  const subscriptionDays = (new Date(subscriptionRows[0].expires_at) - new Date(subscriptionRows[0].paid_at)) / 86_400_000;
  assert.ok(subscriptionDays >= 28 && subscriptionDays <= 31, "a paid monthly plan expires one month after payment");

  assert.equal((await request(`/api/admin/users/${customer.user.id}/admin`, "POST", token)).status, 200);
  assert.equal((await (await request("/api/auth/me", "GET", customer.token)).json()).isAdmin, true);
  assert.equal((await request("/api/admin/orders", "GET", customer.token)).status, 200);
  assert.equal((await request(`/api/admin/users/${customer.user.id}/admin`, "DELETE", customer.token)).status, 400, "cannot remove own admin");
  assert.equal((await request(`/api/admin/users/${customer.user.id}/admin`, "DELETE", token)).status, 200);
  assert.equal((await request("/api/admin/orders", "GET", customer.token)).status, 403);
  assert.equal((await request("/api/orders", "GET", token)).status, 401);
});

test("a banned customer cannot sign in or use their account until unbanned", { skip: !enabled }, async () => {
  const email = "ban-check@example.test";
  const password = "ban-fixture-password";
  const customer = await registerAndVerify("Ban Check", email, password);
  const { token } = await (await request("/api/admin/login", "POST", null, { username: fixture.ADMIN_USERNAME, password: fixture.ADMIN_PASSWORD })).json();

  assert.equal((await request(`/api/admin/users/${customer.user.id}/ban`, "POST", customer.token, { reason: "x" })).status, 403, "customers cannot ban");
  assert.equal((await request(`/api/admin/users/${customer.user.id}/ban`, "POST", token, { reason: "Spam orders" })).status, 200);

  const login = await request("/api/auth/login", "POST", null, { email, password });
  assert.equal(login.status, 403);
  assert.match((await login.json()).error, /banned.*Spam orders/);
  assert.equal((await request("/api/auth/me", "GET", customer.token)).status, 403);
  assert.equal((await request("/api/orders", "GET", customer.token)).status, 403);
  const row = (await (await request("/api/admin/customers", "GET", token)).json()).customers.find((c) => c.id === customer.user.id);
  assert.equal(row.banned, true);
  assert.equal(row.banReason, "Spam orders");

  assert.equal((await request(`/api/admin/users/${customer.user.id}/ban`, "DELETE", token)).status, 200);
  assert.equal((await request("/api/auth/login", "POST", null, { email, password })).status, 200);
  assert.equal((await request("/api/auth/me", "GET", customer.token)).status, 200);
});

test("an admin warning reaches only that customer and stays unseen until they close it", { skip: !enabled }, async () => {
  const customer = await registerAndVerify("Warn Check", "warn-check@example.test", "warn-fixture-password");
  const other = await registerAndVerify("Warn Other", "warn-other@example.test", "warn-fixture-password");
  const { token } = await (await request("/api/admin/login", "POST", null, { username: fixture.ADMIN_USERNAME, password: fixture.ADMIN_PASSWORD })).json();
  const path = `/api/admin/users/${customer.user.id}/notifications`;

  assert.equal((await request(path, "POST", customer.token, { kind: "warning", message: "x" })).status, 403, "customers cannot send");
  assert.equal((await request(path, "POST", token, { kind: "warning", message: "  " })).status, 400);
  assert.equal((await request(path, "POST", token, { kind: "warning", message: "Stop sharing your bot" })).status, 200);

  const list = async (t) => (await (await request("/api/notifications", "GET", t)).json()).notifications;
  const [first] = await list(customer.token);
  assert.equal(first.kind, "warning");
  assert.equal(first.message, "Stop sharing your bot");
  assert.equal(first.seen, false);
  assert.deepEqual(await list(other.token), []);

  assert.equal((await request(`/api/notifications/${first.id}/seen`, "POST", other.token)).status, 404, "others cannot close it");
  assert.equal((await request(`/api/notifications/${first.id}/seen`, "POST", customer.token)).status, 200);
  const after = await list(customer.token);
  assert.equal(after.length, 1);
  assert.equal(after[0].seen, true);
});

test("a seen notification is deleted after 2 hours, and the customer can delete one or clear all", { skip: !enabled }, async () => {
  const customer = await registerAndVerify("Clear Check", "clear-check@example.test", "clear-fixture-password");
  const other = await registerAndVerify("Clear Other", "clear-other@example.test", "clear-fixture-password");
  const { token } = await (await request("/api/admin/login", "POST", null, { username: fixture.ADMIN_USERNAME, password: fixture.ADMIN_PASSWORD })).json();
  const send = (userId, message) => request(`/api/admin/users/${userId}/notifications`, "POST", token, { kind: "notice", message });
  const list = async (t) => (await (await request("/api/notifications", "GET", t)).json()).notifications;
  const byMessage = (items, message) => items.find((n) => n.message === message);

  for (const m of ["old seen", "fresh seen", "old unseen", "to delete"]) assert.equal((await send(customer.user.id, m)).status, 200);
  assert.equal((await send(other.user.id, "other's message")).status, 200);
  let items = await list(customer.token);
  for (const m of ["old seen", "fresh seen"]) {
    assert.equal((await request(`/api/notifications/${byMessage(items, m).id}/seen`, "POST", customer.token)).status, 200);
  }
  await pool.query("UPDATE user_notifications SET seen_at = now() - interval '2 hours 1 minute' WHERE id = $1", [byMessage(items, "old seen").id]);
  await pool.query("UPDATE user_notifications SET created_at = now() - interval '3 days' WHERE id = $1", [byMessage(items, "old unseen").id]);

  items = await list(customer.token);
  assert.deepEqual(items.map((n) => n.message).sort(), ["fresh seen", "old unseen", "to delete"], "only the one seen over 2 hours ago is gone");

  const target = byMessage(items, "to delete");
  assert.equal((await request(`/api/notifications/${target.id}`, "DELETE", other.token)).status, 404, "others cannot delete it");
  assert.equal((await request(`/api/notifications/${target.id}`, "DELETE", customer.token)).status, 200);
  assert.equal((await list(customer.token)).length, 2);

  assert.equal((await request("/api/notifications", "DELETE", customer.token)).status, 200);
  assert.deepEqual(await list(customer.token), []);
  assert.equal((await list(other.token)).length, 1, "clear all only clears your own");
});

test("a paid order tells the admin when it was paid and when the month ends", { skip: !enabled }, async () => {
  const buyer = await registerAndVerify("Buyer Check", "buyer-check@example.test", "buyer-fixture-password");
  const { token } = await (await request("/api/admin/login", "POST", null, { username: fixture.ADMIN_USERNAME, password: fixture.ADMIN_PASSWORD })).json();
  await pool.query(
    `INSERT INTO products (id, slug, kind, name, plans) VALUES ('p-buyerbot', 'buyer-bot', 'bot', 'Buyer Bot', '[{"name":"Trial","price":49}]')
     ON CONFLICT (id) DO NOTHING`,
  );
  const placed = await request("/api/orders", "POST", buyer.token, { productId: "p-buyerbot", planName: "Trial", projectName: "Buyer project", telegram: "buyer" });
  assert.equal(placed.status, 201);
  const mine = async () => (await (await request("/api/admin/orders", "GET", token)).json()).orders.find((o) => o.userId === buyer.user.id);
  const before = await mine();
  assert.equal(before.paymentStatus, "unpaid");
  assert.equal(before.expiresAt, null);
  assert.equal((await request(`/api/admin/orders/${before.id}/mark-paid`, "POST", token, { note: "UTR 1" })).status, 200);
  const paid = await mine();
  assert.equal(paid.paymentStatus, "paid");
  const days = (new Date(paid.expiresAt) - new Date(paid.paidAt)) / 86_400_000;
  assert.ok(days >= 28 && days <= 31, "the plan runs for one month from payment");
});

test("admin can send one plan expiry email and a separate announcement to every user", { skip: !enabled }, async () => {
  const first = await registerAndVerify("Expiry Buyer", "expiry-buyer@example.test", "expiry-fixture-password");
  const second = await registerAndVerify("Announcement Buyer", "announcement-buyer@example.test", "announcement-fixture-password");
  const { token } = await (await request("/api/admin/login", "POST", null, { username: fixture.ADMIN_USERNAME, password: fixture.ADMIN_PASSWORD })).json();
  await pool.query(
    `INSERT INTO products (id, slug, kind, name, plans) VALUES ('p-emailbot', 'email-bot', 'bot', 'Email Bot', '[{"name":"Growth","price":399}]')
     ON CONFLICT (id) DO NOTHING`,
  );
  const orderResponse = await request("/api/orders", "POST", first.token, { productId: "p-emailbot", planName: "Growth", projectName: "Expiry Store", telegram: "@expiry" });
  const { order } = await orderResponse.json();
  assert.equal((await request(`/api/admin/orders/${order.id}/mark-paid`, "POST", token, { note: "Paid" })).status, 200);

  const expiring = await request("/api/admin/emails/expiring?days=45", "GET", token);
  assert.equal(expiring.status, 200);
  const matching = (await expiring.json()).subscriptions;
  assert.ok(matching.some((item) => item.orderId === order.id && item.userId === first.user.id));

  const single = await request("/api/admin/emails/send", "POST", token, { template: "plan_expiry", audience: "one", userId: first.user.id });
  assert.equal(single.status, 200);
  assert.equal((await single.json()).sent, 1);
  assert.ok(sentEmails.some((item) => item.to[0].email === "expiry-buyer@example.test" && item.subject.includes("Email Bot")));

  const bulk = await request("/api/admin/emails/send", "POST", token, {
    template: "announcement", audience: "all", subject: "Scheduled maintenance", message: "The store will be unavailable briefly.",
  });
  assert.equal(bulk.status, 200);
  const result = await bulk.json();
  assert.equal(result.failed, 0);
  assert.ok(result.sent >= 2);
  for (const email of [first.user.email, second.user.email]) {
    assert.ok(sentEmails.some((item) => item.to[0].email === email && item.subject === "Scheduled maintenance"));
  }
});
