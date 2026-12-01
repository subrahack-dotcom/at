import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeAdminEmailInput, sendAdminEmailBatch } from "./admin-email.js";

const firstId = "11111111-1111-4111-8111-111111111111";
const secondId = "22222222-2222-4222-8222-222222222222";
const env = { BREVO_API_KEY: "test-key", BREVO_SENDER_EMAIL: "sender@example.test", BREVO_SENDER_NAME: "ApnaTech" };

function poolReturning(rows, calls = []) {
  return {
    calls,
    async query(text, params) {
      calls.push({ text, params });
      return { rows };
    },
  };
}

test("announcement requires a subject and message", () => {
  assert.throws(
    () => normalizeAdminEmailInput({ template: "announcement", audience: "all", subject: "", message: "" }),
    (error) => error.status === 400,
  );
});

test("one-user expiry email uses the customer's actual plan, price and expiry", async () => {
  const pool = poolReturning([{
    id: firstId,
    name: "Asha",
    email: "asha@example.test",
    product_name: "Shop Bot",
    plan_name: "Growth",
    price: 399,
    expires_at: "2026-12-10T00:00:00.000Z",
  }]);
  const sent = [];
  const input = normalizeAdminEmailInput({ template: "plan_expiry", audience: "one", userId: firstId });
  const result = await sendAdminEmailBatch({ pool, input, env, send: async (_env, email) => sent.push(email) });

  assert.equal(result.sent, 1);
  assert.equal(sent[0].email, "asha@example.test");
  assert.match(sent[0].text, /Growth/);
  assert.match(sent[0].text, /10 December 2026/);
  assert.match(sent[0].text, /₹399/);
});

test("all-user announcement sends a separate email to every user", async () => {
  const pool = poolReturning([
    { id: firstId, name: "Asha", email: "asha@example.test" },
    { id: secondId, name: "Ravi", email: "ravi@example.test" },
  ]);
  const sent = [];
  const input = normalizeAdminEmailInput({ template: "announcement", audience: "all", subject: "Maintenance", message: "The store will be unavailable briefly." });
  const result = await sendAdminEmailBatch({ pool, input, env, send: async (_env, email) => sent.push(email) });

  assert.equal(result.total, 2);
  assert.equal(result.sent, 2);
  assert.deepEqual(sent.map((email) => email.email).sort(), ["asha@example.test", "ravi@example.test"]);
});

test("one provider failure does not stop the remaining bulk emails", async () => {
  const pool = poolReturning([
    { id: firstId, name: "Asha", email: "asha@example.test" },
    { id: secondId, name: "Ravi", email: "ravi@example.test" },
  ]);
  const input = normalizeAdminEmailInput({ template: "announcement", audience: "all", subject: "Maintenance", message: "Scheduled maintenance." });
  const result = await sendAdminEmailBatch({
    pool,
    input,
    env,
    send: async (_env, email) => {
      if (email.email === "asha@example.test") throw new Error("Provider unavailable");
    },
  });

  assert.equal(result.sent, 1);
  assert.equal(result.failed, 1);
  assert.equal(result.failures[0].email, "asha@example.test");
});

test("one-user expiry email is rejected when the customer has no paid plan", async () => {
  const pool = poolReturning([]);
  const input = normalizeAdminEmailInput({ template: "plan_expiry", audience: "one", userId: firstId });
  await assert.rejects(
    sendAdminEmailBatch({ pool, input, env, send: async () => assert.fail("No email should be sent") }),
    (error) => error.status === 400,
  );
});
