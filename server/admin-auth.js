import { createHash, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";

const digest = (value) => createHash("sha256").update(value).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));

// Only Railway imports this Node module; never include it in the frontend.
export function createAdminAuth(secret, env = process.env) {
  const configured = () => Boolean(env.ADMIN_USERNAME && env.ADMIN_PASSWORD);
  const version = () => createHash("sha256")
    .update(JSON.stringify([env.ADMIN_USERNAME, env.ADMIN_PASSWORD]))
    .digest("hex");
  // The credential version stays server-side: derive a signing key instead of
  // exposing a password-derived value in the readable JWT payload.
  const signingKey = () => `${secret}:${version()}`;
  const attempts = new Map();

  function login(req, res) {
    if (!configured()) return res.status(503).json({ error: "Admin login is not configured on the server." });
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
    const key = req.ip;
    const entry = attempts.get(key) ?? { count: 0, until: now + 15 * 60 * 1000 };
    if (entry.count >= 10) return res.status(429).json({ error: "Too many attempts. Please try again later." });
    const username = typeof req.body?.username === "string" ? req.body.username : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const validUsername = equal(username, env.ADMIN_USERNAME);
    const validPassword = equal(password, env.ADMIN_PASSWORD);
    if (!validUsername || !validPassword) {
      entry.count += 1;
      if (attempts.size < 10000 || attempts.has(key)) attempts.set(key, entry);
      return res.status(401).json({ error: "Wrong admin username or password" });
    }
    attempts.delete(key);
    res.json({ token: jwt.sign({ sub: "environment-admin", type: "admin" }, signingKey(), {
      expiresIn: "8h", algorithm: "HS256", audience: "botforge-admin", issuer: "botforge-server",
    }) });
  }

  function requireAdmin(req, res, next) {
    if (!configured()) return res.status(503).json({ error: "Admin login is not configured on the server." });
    const auth = req.headers.authorization || "";
    if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Admin login required" });
    try {
      const payload = jwt.verify(auth.slice(7), signingKey(), {
        algorithms: ["HS256"], audience: "botforge-admin", issuer: "botforge-server",
      });
      if (payload.type !== "admin" || payload.sub !== "environment-admin") throw new Error("Invalid session");
      next();
    } catch {
      res.status(401).json({ error: "Admin session expired. Please sign in again." });
    }
  }
  return { login, requireAdmin };
}