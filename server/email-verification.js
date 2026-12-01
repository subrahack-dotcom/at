import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import express from "express";
import bcrypt from "bcryptjs";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const SEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS_PER_WINDOW = 5;

export function otpDigest(secret, id, code) {
  return createHmac("sha256", secret).update(`${id}:${code}`).digest();
}

export function validOtp(secret, id, code, storedHex) {
  const expected = otpDigest(secret, id, code);
  const stored = Buffer.from(storedHex, "hex");
  return stored.length === expected.length && timingSafeEqual(stored, expected);
}

export function newCode() {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export async function sendWithBrevo(env, email, code, purpose = "verify") {
  const apiKey = env.BREVO_API_KEY;
  const senderEmail = env.BREVO_SENDER_EMAIL;
  if (!apiKey || !senderEmail) {
    const error = new Error("Brevo email delivery is not configured.");
    error.status = 503;
    throw error;
  }

  const resetting = purpose === "reset";
  const apiUrl = env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email";
  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { email: senderEmail, name: env.BREVO_SENDER_NAME || "ApnaTech" },
      to: [{ email }],
      subject: resetting ? "Your ApnaTech password reset code" : "Your ApnaTech verification code",
      textContent: resetting
        ? `Your ApnaTech password reset code is ${code}. It expires in 10 minutes. If you did not request this code, ignore this email.`
        : `Your ApnaTech verification code is ${code}. It expires in 10 minutes. If you did not request this code, ignore this email.`,
      htmlContent: resetting
        ? `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px"><h2>Reset your password</h2><p>Use this code to choose a new ApnaTech password:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`
        : `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px"><h2>Verify your email</h2><p>Use this code to finish creating your ApnaTech account:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:24px 0">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Brevo email failed [${response.status}]: ${body}`);
    const error = new Error("Brevo could not deliver the verification email.");
    error.status = 502;
    throw error;
  }
}

export function validEmail(email) {
  return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createEmailVerificationRoutes({ pool, signToken, secret, env = process.env }) {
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

  async function sendTransaction(req, res, mode) {
    const isStart = mode === "start";
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const verificationId = isStart ? randomUUID() : String(req.body?.verificationId || "");

    if (isStart && (name.length < 2 || name.length > 60 || !validEmail(email) || password.length < 8 || password.length > 72)) {
      return res.status(400).json({ error: "Please provide a valid name, email, and password (8–72 chars)." });
    }
    if (!isStart && !/^[0-9a-f-]{36}$/i.test(verificationId)) {
      return res.status(400).json({ error: "Invalid verification request." });
    }
    if (!allowSend(`${req.ip}:${isStart ? email : verificationId}`)) {
      return res.status(429).json({ error: "Too many emails requested. Please try again later." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const code = newCode();
      const hash = await (isStart ? bcrypt.hash(password, 10) : Promise.resolve(null));
      let recipient = email;

      if (isStart) {
        const existing = await client.query("SELECT id FROM users WHERE email = $1", [email]);
        if (existing.rows[0]) {
          await client.query("ROLLBACK");
          return res.status(409).json({ error: "An account with this email already exists." });
        }
        await client.query("DELETE FROM email_verifications WHERE email = $1 AND consumed_at IS NULL", [email]);
        await client.query(
          `INSERT INTO email_verifications (id, name, email, password_hash, otp_hash, expires_at)
           VALUES ($1, $2, $3, $4, $5, now() + interval '10 minutes')`,
          [verificationId, name, email, hash, otpDigest(secret, verificationId, code).toString("hex")],
        );
      } else {
        const { rows } = await client.query("SELECT * FROM email_verifications WHERE id = $1 FOR UPDATE", [verificationId]);
        const pending = rows[0];
        if (!pending || pending.consumed_at) {
          await client.query("ROLLBACK");
          return res.status(400).json({ error: "This verification request is no longer available. Please register again." });
        }
        if (Date.now() - new Date(pending.last_sent_at).getTime() < RESEND_COOLDOWN_MS) {
          await client.query("ROLLBACK");
          return res.status(429).json({ error: "Please wait a minute before requesting another code." });
        }
        recipient = pending.email;
        await client.query(
          `UPDATE email_verifications
           SET otp_hash = $2, expires_at = now() + interval '10 minutes', attempts = 0, last_sent_at = now()
           WHERE id = $1`,
          [verificationId, otpDigest(secret, verificationId, code).toString("hex")],
        );
      }

      await sendWithBrevo(env, recipient, code);
      await client.query("COMMIT");
      res.status(isStart ? 202 : 200).json(isStart ? { verificationId, email } : { ok: true });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err.message);
      res.status(err.status || 500).json({
        error: err.status
          ? "Could not send the verification email. Please check the email setup or try again."
          : "Could not start email verification. Please try again.",
      });
    } finally {
      client.release();
    }
  }

  router.post("/register", (req, res) => sendTransaction(req, res, "start"));
  router.post("/register/resend", (req, res) => sendTransaction(req, res, "resend"));

  router.post("/register/verify", async (req, res) => {
    const verificationId = String(req.body?.verificationId || "");
    const code = String(req.body?.code || "").trim();
    if (!/^[0-9a-f-]{36}$/i.test(verificationId) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: "Enter the 6-digit verification code." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT * FROM email_verifications WHERE id = $1 FOR UPDATE", [verificationId]);
      const pending = rows[0];
      if (!pending || pending.consumed_at || new Date(pending.expires_at).getTime() <= Date.now() || pending.attempts >= MAX_ATTEMPTS) {
        await client.query("ROLLBACK");
        return res.status(401).json({ error: "This code is invalid or expired. Please request a new code." });
      }
      if (!validOtp(secret, verificationId, code, pending.otp_hash)) {
        await client.query("UPDATE email_verifications SET attempts = attempts + 1 WHERE id = $1", [verificationId]);
        await client.query("COMMIT");
        return res.status(401).json({ error: "Wrong verification code. Please try again." });
      }

      const existing = await client.query("SELECT id FROM users WHERE email = $1", [pending.email]);
      if (existing.rows[0]) {
        await client.query("ROLLBACK");
        return res.status(409).json({ error: "An account with this email already exists." });
      }
      const { rows: users } = await client.query(
        "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'user') RETURNING id, name, email, role",
        [pending.name, pending.email, pending.password_hash],
      );
      await client.query("UPDATE email_verifications SET consumed_at = now() WHERE id = $1", [verificationId]);
      await client.query("COMMIT");
      const user = users[0];
      res.status(201).json({
        token: signToken(user),
        user: { id: user.id, name: user.name, email: user.email },
        isAdmin: false,
      });
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(err);
      res.status(500).json({ error: "Could not verify the email. Please try again." });
    } finally {
      client.release();
    }
  });

  return router;
}
