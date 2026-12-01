import assert from "node:assert/strict";
import { test } from "node:test";
import { asyncRoute, apiErrorHandler, createAttemptLimiter, productionConfigErrors } from "./production-safety.js";

test("sign-in is blocked after 10 wrong passwords and opens again after 15 minutes", () => {
  let clock = 0;
  const limiter = createAttemptLimiter({ max: 10, windowMs: 15 * 60 * 1000, now: () => clock });
  for (let i = 0; i < 9; i += 1) limiter.fail("ip|a@example.test");
  assert.equal(limiter.blocked("ip|a@example.test"), false);
  limiter.fail("ip|a@example.test");
  assert.equal(limiter.blocked("ip|a@example.test"), true);
  assert.equal(limiter.blocked("ip|b@example.test"), false, "other accounts are not affected");
  clock = 15 * 60 * 1000;
  assert.equal(limiter.blocked("ip|a@example.test"), false);
  limiter.fail("ip|a@example.test");
  limiter.reset("ip|a@example.test");
  assert.equal(limiter.blocked("ip|a@example.test"), false);
});

test("async route failures reach error middleware rather than becoming unhandled rejections", async () => {
  const error = new Error("database unavailable");
  let received;
  await asyncRoute(async () => { throw error; })({}, {}, (value) => { received = value; });
  assert.equal(received, error);
});

test("API errors do not disclose query text or credentials", () => {
  let status, body;
  const response = { status(value) { status = value; return this; }, json(value) { body = value; } };
  apiErrorHandler({ code: "22P02", message: "private query contents" }, {}, response, () => {});
  assert.equal(status, 400);
  assert.equal(JSON.stringify(body).includes("private query"), false);
});

test("production requires configured HTTPS origins, database and a 64-character signing secret", () => {
  const configured = { NODE_ENV: "production", DATABASE_URL: "postgres://fixture", JWT_SECRET: "x".repeat(64), FRONTEND_URL: "https://shop.example", PUBLIC_SERVER_URL: "https://api.example" };
  assert.deepEqual(productionConfigErrors(configured), []);
  assert.ok(productionConfigErrors({ ...configured, JWT_SECRET: "x".repeat(63) }).some((e) => e.includes("JWT_SECRET")));
  assert.ok(productionConfigErrors({ ...configured, CORS_ORIGIN: "*" }).some((e) => e.includes("CORS_ORIGIN")));
  assert.ok(productionConfigErrors({ ...configured, FRONTEND_URL: "http://shop.example" }).some((e) => e.includes("FRONTEND_URL")));
  assert.ok(productionConfigErrors({ ...configured, DATABASE_URL: "" }).some((e) => e.includes("DATABASE_URL")));
});