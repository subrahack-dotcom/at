import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createFamGateway } from "./famgateway.js";

test("accepts only webhooks signed with the API key", () => {
  const fg = createFamGateway("secret-key");
  const body = JSON.stringify({ event: "payment.success", order_id: "fg_1" });
  const good = crypto.createHmac("sha256", "secret-key").update(body).digest("hex");
  assert.equal(fg.verifySignature(body, good), true);
  assert.equal(fg.verifySignature(body, "bad"), false);
  assert.equal(fg.verifySignature(body + " ", good), false);
});
