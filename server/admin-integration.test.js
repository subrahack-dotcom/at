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
    ["/api/admin/customers", "GET"], [`/api/admin/orders/${order.id}/mark-paid`, "POST"],
    [`/api/admin/users/${customer.user.id}/admin`, "POST"], [`/api/orders/${order.id}/bot-token`, "GET"],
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

  assert.equal((await request(`/api/admin/users/${customer.user.id}/admin`, "POST", token)).status, 200);
  assert.equal((await (await request("/api/auth/me", "GET", customer.token)).json()).isAdmin, true);
  assert.equal((await request("/api/admin/orders", "GET", customer.token)).status, 200);
  assert.equal((await request(`/api/admin/users/${customer.user.id}/admin`, "DELETE", customer.token)).status, 400, "cannot remove own admin");
  assert.equal((await request(`/api/admin/users/${customer.user.id}/admin`, "DELETE", token)).status, 200);
  assert.equal((await request("/api/admin/orders", "GET", customer.token)).status, 403);
  assert.equal((await request("/api/orders", "GET", token)).status, 401);
});
