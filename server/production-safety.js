/** Railway-only helpers: never import this module from the browser. */
export const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve().then(() => handler(req, res, next)).catch(next);

export function productionConfigErrors(env) {
  if (env.NODE_ENV !== "production") return [];
  const errors = [];
  if (!env.DATABASE_URL) errors.push("DATABASE_URL is required.");
  if ((env.JWT_SECRET || "").length < 64) errors.push("JWT_SECRET must contain at least 64 characters.");
  for (const key of ["FRONTEND_URL", "PUBLIC_SERVER_URL"]) {
    try {
      const url = new URL(env[key] || "");
      if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error();
    } catch {
      errors.push(`${key} must be a public HTTPS origin without a path.`);
    }
  }
  if ((env.CORS_ORIGIN || "").split(",").some((origin) => origin.trim() === "*")) errors.push("CORS_ORIGIN must list explicit origins, not *.");
  return errors;
}

export function apiErrorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.type === "entity.too.large" ? 413
    : error.type === "entity.parse.failed" || error.code === "22P02" ? 400 : 500;
  if (status === 500) console.error("API request failed", { code: error.code, name: error.name });
  res.status(status).json({ error: status === 413 ? "Request is too large."
    : status === 400 ? "Invalid request. Please check the information entered."
    : "The server could not complete this request. Please try again." });
}

/** Counts failed attempts per key in memory; a key is blocked after `max` failures until the window ends. */
export function createAttemptLimiter({ max, windowMs, maxKeys = 10_000, now = Date.now }) {
  const attempts = new Map();
  const sweep = () => {
    const t = now();
    for (const [key, entry] of attempts) if (entry.until <= t) attempts.delete(key);
  };
  return {
    blocked(key) {
      sweep();
      return (attempts.get(key)?.count ?? 0) >= max;
    },
    fail(key) {
      sweep();
      const entry = attempts.get(key) ?? { count: 0, until: now() + windowMs };
      entry.count += 1;
      if (attempts.size < maxKeys || attempts.has(key)) attempts.set(key, entry);
    },
    reset(key) {
      attempts.delete(key);
    },
  };
}
