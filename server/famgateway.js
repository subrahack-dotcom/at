import crypto from "node:crypto";

const BASE_URL = "https://famgateway.in";

/** FamGateway UPI payments: create checkout, verify webhook signature, poll status. */
export function createFamGateway(apiKey) {
  const key = String(apiKey || "").trim();

  async function call(pathname, params) {
    const url = new URL(pathname, BASE_URL);
    url.search = new URLSearchParams({ api_key: key, ...params }).toString();
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`FamGateway request failed (${res.status})`);
    return { ok: res.ok, data };
  }

  return {
    enabled: Boolean(key),

    async createOrder({ amount, redirectUrl, webhookUrl, customerName, customerEmail }) {
      const params = { amount: String(amount) };
      if (redirectUrl) params.redirect_url = redirectUrl;
      if (webhookUrl) params.webhook_url = webhookUrl;
      if (customerName) params.customer_name = customerName;
      if (customerEmail) params.customer_email = customerEmail;
      const { data } = await call("/api/qr.php", params);
      if (data?.status !== "success" || !data?.data?.order_id) {
        throw new Error(`FamGateway: ${data?.message || "order creation failed"}`);
      }
      const checkoutUrl = String(data.data.checkout_url || "");
      if (!checkoutUrl.startsWith("https://")) throw new Error("FamGateway returned an invalid checkout link");
      return { orderId: String(data.data.order_id), checkoutUrl };
    },

    /** Returns true when FamGateway reports the order as paid. */
    async isPaid(gatewayOrderId) {
      const { data } = await call("/api/verify-order.php", { order_id: gatewayOrderId });
      const s = String(data?.data?.status ?? data?.order_status ?? data?.status ?? "").toLowerCase();
      return ["paid", "success", "captured"].includes(s) && data?.status !== "error";
    },

    verifySignature(rawBody, signature) {
      if (!key || !rawBody || !signature) return false;
      const expected = crypto.createHmac("sha256", key).update(rawBody).digest("hex");
      const a = Buffer.from(expected);
      const b = Buffer.from(String(signature).trim());
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },
  };
}
