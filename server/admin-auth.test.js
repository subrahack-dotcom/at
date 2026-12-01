import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import { createAdminAuth } from "./admin-auth.js";

// Deliberately fake credentials used only by this isolated test server.
const secret = "test-only-signing-key-not-for-deployment";
const env = { ADMIN_USERNAME: "fixture-owner", ADMIN_PASSWORD: "fixture-password-not-for-use" };
let server;
let base;
before(async () => {
  const app = express();
  app.use(express.json());
  const auth = createAdminAuth(secret, env);
  app.post("/login", auth.login);
  app.get("/private", auth.requireAdmin, (_req, res) => res.json({ allowed: true }));
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => new Promise((resolve) => server.close(resolve)));
const login = (body) => fetch(`${base}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const read = (token) => fetch(`${base}/private`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

test("admin accepts only the username and password supplied through environment variables", async () => {
  assert.equal((await login({ username: env.ADMIN_USERNAME, password: "wrong" })).status, 401);
  assert.equal((await login({ username: "wrong", password: env.ADMIN_PASSWORD })).status, 401);
  const response = await login({ username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD });
  assert.equal(response.status, 200);
  const { token } = await response.json();
  assert.equal((await read(token)).status, 200);
});

test("a customer token, even with a legacy admin role, cannot authorize the separate admin login", async () => {
  const customerToken = jwt.sign({ sub: "customer-id", role: "admin" }, secret);
  assert.equal((await read(customerToken)).status, 401);
  assert.equal((await read()).status, 401);
});

test("missing environment credentials disable admin access rather than falling back to a default", async () => {
  const saved = env.ADMIN_PASSWORD;
  delete env.ADMIN_PASSWORD;
  try {
    assert.equal((await login({ username: env.ADMIN_USERNAME, password: saved })).status, 503);
    assert.equal((await read()).status, 503);
  } finally { env.ADMIN_PASSWORD = saved; }
});

test("changing configured credentials invalidates previous admin sessions", async () => {
  const { token } = await (await login({ username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD })).json();
  const saved = env.ADMIN_PASSWORD;
  env.ADMIN_PASSWORD = "replacement-fixture-only";
  try { assert.equal((await read(token)).status, 401); }
  finally { env.ADMIN_PASSWORD = saved; }
});

test("repeated failed admin passwords are throttled", async () => {
  for (let i = 0; i < 10; i++) {
    assert.equal((await login({ username: env.ADMIN_USERNAME, password: "wrong" })).status, 401);
  }
  assert.equal((await login({ username: env.ADMIN_USERNAME, password: "wrong" })).status, 429);
});