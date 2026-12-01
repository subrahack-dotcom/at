import { randomUUID } from "node:crypto";
import express from "express";
import bcrypt from "bcryptjs";
import { newCode, otpDigest, sendWithBrevo, validEmail, validOtp } from "./email-verification.js";

const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;
const SEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;

export function createPasswordResetRoutes({ pool, secret, env = process.env }) {
  const router = express.Router();
  const sends = new Map();

  function allowSend(key) {
    const now = Date.now();
    const recent = (sends.get(key) || []).filter((time) => now - time < SEND_WINDOW_MS);
    if (recent.length >= MAX_SENDS_PER_WINDOW) return false;
    recent.push(now);
    sends.set(key, recent);
    if (sends.size > 1_000) {
      for (const [entry, times] of sends) {
        if (!times.some((time) => now - time < SEND_WINDOW_MS)) sends.delete(entry);
      }
    }
    return true;
  }

  router.post("/forgot", async (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
    if (!allowSend(`${req.ip}:${email}`)) return res.status(429).json({ error: "Too many emails requested. Please try again later." });

    const resetId = randomUUID();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT id FROM users WHERE email = $1", [email]);
      const user = rows[0];
      if (!user) {
        await client.query("ROLLBACK");
        return res.status(202).json({ verificationId: resetId });
      }
      const code = newCode();
      await client.query("DELETE FROM password_resets WHERE user_id = $1 AND consumed_at IS NULL", [user.id]);
      await client.query(
        `INSERT INTO password_resets (id, user_id, otp_hash, expires_at)
         VALUES ($1, $2, $3, now() + interval '10 minutes')`,
        [resetId, user.id, otpDigest(secret, resetId, code).toString("hex")],
      );
      await sendWithBrevo(env, email, code, "reset");
      await client.query("COMMIT");
      res.status(202).json({ verificationId: resetId });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err.message);
      res.status(err.status || 500).json({ error: "Could not send the password reset email. Please try again." });
    } finally {
      client.release();
    }
  });

  router.post("/resend", async (req, res) => {
    const resetId = String(req.body?.verificationId || "");
    if (!/^[0-9a-f-]{36}$/i.test(resetId)) return res.status(400).json({ error: "Invalid password reset request." });
    if (!allowSend(`${req.ip}:${resetId}`)) return res.status(429).json({ error: "Too many emails requested. Please try again later." });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT password_resets.*, users.email FROM password_resets
         JOIN users ON users.id = password_resets.user_id WHERE password_resets.id = $1 FOR UPDATE`,
        [resetId],
      );
      const pending = rows[0];
      if (!pending || pending.consumed_at) {
        await client.query("ROLLBACK");
        return res.json({ ok: true });
      }
      if (Date.now() - new Date(pending.last_sent_at).getTime() < RESEND_COOLDOWN_MS) {
        await client.query("ROLLBACK");
        return res.status(429).json({ error: "Please wait a minute before requesting another code." });
      }
      const code = newCode();
      await client.query(
        `UPDATE password_resets SET otp_hash = $2, expires_at = now() + interval '10 minutes', attempts = 0, last_sent_at = now()
         WHERE id = $1`,
        [resetId, otpDigest(secret, resetId, code).toString("hex")],
      );
      await sendWithBrevo(env, pending.email, code, "reset");
      await client.query("COMMIT");
      res.json({ ok: true });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err.message);
      res.status(err.status || 500).json({ error: "Could not resend the password reset code. Please try again." });
    } finally {
      client.release();
    }
  });

  router.post("/reset", async (req, res) => {
    const resetId = String(req.body?.verificationId || "");
    const code = String(req.body?.code || "").trim();
    const password = String(req.body?.password || "");
    if (!/^[0-9a-f-]{36}$/i.test(resetId) || !/^\d{6}$/.test(code) || password.length < 8 || password.length > 72) {
      return res.status(400).json({ error: "Enter the 6-digit code and a new password (8–72 chars)." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT * FROM password_resets WHERE id = $1 FOR UPDATE", [resetId]);
      const pending = rows[0];
      if (!pending || pending.consumed_at || new Date(pending.expires_at).getTime() <= Date.now() || pending.attempts >= MAX_ATTEMPTS) {
        await client.query("ROLLBACK");
        return res.status(401).json({ error: "This code is invalid or expired. Please request a new code." });
      }
      if (!validOtp(secret, resetId, code, pending.otp_hash)) {
        await client.query("UPDATE password_resets SET attempts = attempts + 1 WHERE id = $1", [resetId]);
        await client.query("COMMIT");
        return res.status(401).json({ error: "Wrong verification code. Please try again." });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      await client.query("UPDATE users SET password_hash = $2 WHERE id = $1", [pending.user_id, passwordHash]);
      await client.query("UPDATE password_resets SET consumed_at = now() WHERE id = $1", [resetId]);
      await client.query("COMMIT");
      res.json({ ok: true });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err);
      res.status(500).json({ error: "Could not reset the password. Please try again." });
    } finally {
      client.release();
    }
  });

  return router;
}
