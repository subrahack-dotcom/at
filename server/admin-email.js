import express from "express";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EFFECTIVE_EXPIRY = "COALESCE(o.expires_at, COALESCE(o.paid_at, o.created_at) + interval '1 month')";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizedDays(value) {
  const days = Number(value ?? 7);
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    throw httpError(400, "Expiring-plan window must be a whole number from 1 to 90 days.");
  }
  return days;
}

export function normalizeAdminEmailInput(body = {}) {
  const data = body && typeof body === "object" ? body : {};
  const template = String(data.template || "");
  const audience = String(data.audience || "");
  if (!["plan_expiry", "announcement"].includes(template)) {
    throw httpError(400, "Choose a valid email template.");
  }
  if (!["one", "all", "expiring"].includes(audience)) {
    throw httpError(400, "Choose one user, all users, or expiring plans.");
  }

  const userId = String(data.userId || "").trim();
  if (audience === "one" && !UUID_PATTERN.test(userId)) {
    throw httpError(400, "Choose a valid customer.");
  }

  const input = {
    template,
    audience,
    userId,
    days: audience === "expiring" ? normalizedDays(data.days) : 7,
    subject: "",
    message: "",
  };
  if (template === "announcement") {
    input.subject = String(data.subject || "").trim();
    input.message = String(data.message || "").trim();
    if (input.subject.length < 2 || input.subject.length > 160) {
      throw httpError(400, "Email subject must be between 2 and 160 characters.");
    }
    if (!input.message || input.message.length > 5000) {
      throw httpError(400, "Email message must be between 1 and 5000 characters.");
    }
  }
  return input;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function paragraphs(value) {
  return escapeHtml(value)
    .split(/\n{2,}/)
    .map((paragraph) => `<p style="margin:0 0 16px;line-height:1.6">${paragraph.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function dashboardUrl(env) {
  const base = String(env.FRONTEND_URL || "").trim().replace(/\/+$/, "");
  return /^https?:\/\//.test(base) ? `${base}/dashboard` : "";
}

export function buildAdminEmail(input, recipient, env = process.env) {
  const name = recipient.name || "there";
  const senderName = env.BREVO_SENDER_NAME || "ApnaTech";
  const dashboard = dashboardUrl(env);

  if (input.template === "announcement") {
    const text = `Hi ${name},\n\n${input.message}\n\n— ${senderName}${dashboard ? `\n${dashboard}` : ""}`;
    return {
      subject: input.subject,
      text,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#172033"><h1 style="font-size:22px;margin:0 0 20px">${escapeHtml(input.subject)}</h1><p style="line-height:1.6">Hi ${escapeHtml(name)},</p>${paragraphs(input.message)}<p style="line-height:1.6">— ${escapeHtml(senderName)}</p>${dashboard ? `<p><a href="${escapeHtml(dashboard)}" style="color:#0f766e">Open your ApnaTech dashboard</a></p>` : ""}</div>`,
    };
  }

  const expiry = new Date(recipient.expires_at);
  if (Number.isNaN(expiry.getTime())) throw httpError(500, "A plan has an invalid expiry date.");
  const expired = expiry.getTime() < Date.now();
  const date = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(expiry);
  const price = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(recipient.price) || 0);
  const product = recipient.product_name || "ApnaTech";
  const plan = recipient.plan_name || "Subscription";
  const subject = expired ? `Your ${product} plan has expired` : `Your ${product} plan expires on ${date}`;
  const timing = expired ? `expired on ${date}` : `will expire on ${date}`;
  const text = `Hi ${name},\n\nYour ${product} (${plan}) plan ${timing}.\nPlan price: ${price}.\n\n${expired ? "Please renew the plan to continue your service." : "Please renew before the expiry date to avoid an interruption."}${dashboard ? `\n\nManage your plan: ${dashboard}` : ""}\n\n— ${senderName}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#172033"><h1 style="font-size:22px;margin:0 0 20px">${escapeHtml(subject)}</h1><p style="line-height:1.6">Hi ${escapeHtml(name)},</p><p style="line-height:1.6">Your <strong>${escapeHtml(product)}</strong> (${escapeHtml(plan)}) plan ${escapeHtml(timing)}.</p><div style="border:1px solid #dbe3ec;border-radius:12px;padding:16px;margin:20px 0"><p style="margin:0 0 8px"><strong>Plan:</strong> ${escapeHtml(plan)}</p><p style="margin:0 0 8px"><strong>Expiry:</strong> ${escapeHtml(date)}</p><p style="margin:0"><strong>Price:</strong> ${escapeHtml(price)}</p></div><p style="line-height:1.6">${expired ? "Please renew the plan to continue your service." : "Please renew before the expiry date to avoid an interruption."}</p>${dashboard ? `<p><a href="${escapeHtml(dashboard)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:12px 18px;border-radius:10px">Manage your plan</a></p>` : ""}<p style="line-height:1.6">— ${escapeHtml(senderName)}</p></div>`;
  return { subject, text, html };
}

export async function sendBrevoEmail(env, { email, name, subject, text, html }) {
  if (!env.BREVO_API_KEY || !env.BREVO_SENDER_EMAIL) {
    throw httpError(503, "Brevo email delivery is not configured on the Railway server.");
  }
  const response = await fetch(env.BREVO_API_URL || "https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": env.BREVO_API_KEY,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      sender: { email: env.BREVO_SENDER_EMAIL, name: env.BREVO_SENDER_NAME || "ApnaTech" },
      to: [{ email, ...(name ? { name } : {}) }],
      subject,
      textContent: text,
      htmlContent: html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const body = (await response.text()).slice(0, 500);
    console.error(`Brevo admin email failed [${response.status}]: ${body}`);
    throw httpError(502, `Brevo request failed [${response.status}]: ${body}`);
  }
}

async function loadRecipients(pool, input) {
  let result;
  if (input.audience === "one" && input.template === "plan_expiry") {
    result = await pool.query(
      `SELECT u.id, u.name, u.email, o.id AS order_id, o.product_name, o.plan_name, o.price,
              ${EFFECTIVE_EXPIRY} AS expires_at
         FROM users u JOIN orders o ON o.user_id = u.id
        WHERE u.id = $1 AND o.payment_status = 'paid' AND o.status <> 'Cancelled'
        ORDER BY (expires_at >= now()) DESC, expires_at ASC LIMIT 1`,
      [input.userId],
    );
  } else if (input.audience === "one") {
    result = await pool.query("SELECT id, name, email FROM users WHERE id = $1", [input.userId]);
  } else if (input.audience === "all" && input.template === "plan_expiry") {
    result = await pool.query(
      `SELECT DISTINCT ON (u.id) u.id, u.name, u.email, o.id AS order_id, o.product_name, o.plan_name, o.price,
              ${EFFECTIVE_EXPIRY} AS expires_at
         FROM users u JOIN orders o ON o.user_id = u.id
        WHERE o.payment_status = 'paid' AND o.status <> 'Cancelled'
        ORDER BY u.id, (expires_at >= now()) DESC, expires_at ASC`,
    );
  } else if (input.audience === "all") {
    result = await pool.query("SELECT id, name, email FROM users ORDER BY created_at ASC");
  } else {
    result = await pool.query(
      `SELECT u.id, u.name, u.email, o.id AS order_id, o.product_name, o.plan_name, o.price,
              ${EFFECTIVE_EXPIRY} AS expires_at
         FROM users u JOIN orders o ON o.user_id = u.id
        WHERE o.payment_status = 'paid' AND o.status <> 'Cancelled'
          AND ${EFFECTIVE_EXPIRY} >= now()
          AND ${EFFECTIVE_EXPIRY} < now() + ($1::int * interval '1 day')
        ORDER BY expires_at ASC`,
      [input.days],
    );
  }

  if (input.template === "plan_expiry") return result.rows;
  const seen = new Set();
  return result.rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export async function sendAdminEmailBatch({ pool, input, env = process.env, send = sendBrevoEmail }) {
  const recipients = await loadRecipients(pool, input);
  if (!recipients.length && input.audience === "one") {
    throw httpError(
      input.template === "plan_expiry" ? 400 : 404,
      input.template === "plan_expiry" ? "This customer has no paid plan for an expiry email." : "Customer not found.",
    );
  }

  const result = { total: recipients.length, sent: 0, failed: 0, failures: [] };
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < recipients.length) {
      const recipient = recipients[nextIndex++];
      try {
        const email = buildAdminEmail(input, recipient, env);
        await send(env, { email: recipient.email, name: recipient.name, ...email });
        result.sent += 1;
      } catch (error) {
        result.failed += 1;
        result.failures.push({
          email: recipient.email,
          error: String(error?.message || "Email could not be sent.").slice(0, 600),
        });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, recipients.length) }, () => worker()));
  return result;
}

export function createAdminEmailRoutes({ pool, requireAdmin, env = process.env }) {
  const router = express.Router();
  router.use(requireAdmin);

  router.get("/expiring", async (req, res) => {
    try {
      const days = normalizedDays(req.query.days);
      const recipients = await loadRecipients(pool, { template: "plan_expiry", audience: "expiring", days });
      res.json({
        subscriptions: recipients.map((row) => ({
          userId: row.id,
          name: row.name,
          email: row.email,
          orderId: row.order_id,
          productName: row.product_name,
          planName: row.plan_name,
          price: Number(row.price) || 0,
          expiresAt: row.expires_at,
        })),
      });
    } catch (error) {
      console.error(error);
      res.status(error.status || 500).json({ error: error.status ? error.message : "Could not load expiring plans." });
    }
  });

  router.post("/send", async (req, res) => {
    try {
      const input = normalizeAdminEmailInput(req.body);
      const result = await sendAdminEmailBatch({ pool, input, env });
      if (input.audience === "one" && result.failed) {
        return res.status(502).json({ error: result.failures[0]?.error || "Email could not be sent.", ...result });
      }
      res.json(result);
    } catch (error) {
      console.error(error);
      res.status(error.status || 500).json({ error: error.status ? error.message : "Could not send emails. Please try again." });
    }
  });

  return router;
}
