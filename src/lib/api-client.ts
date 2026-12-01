import type { CustomRequest, Order, OrderStatus, Product, RequestStatus, SiteSettings, User } from "./catalog";

const TOKEN_KEY = "botforge_token";
const ADMIN_TOKEN_KEY = "botforge_admin_token";

export function getAdminToken(): string | null {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  else window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
}

export function getApiBaseUrl(): string {
  const url = import.meta.env["VITE_API_URL"];
  return typeof url === "string" ? url.replace(/\/+$/, "") : "";
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}, admin = false): Promise<T> {
  const base = getApiBaseUrl();
  if (!base) {
    throw new Error("Server URL (VITE_API_URL) is not configured yet.");
  }
  // Admin calls use the environment-admin session when present, otherwise the signed-in
  // customer token (the server allows it only when that account has the admin role).
  const token = admin ? getAdminToken() ?? getStoredToken() : getStoredToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${base}${path}`, { ...init, headers, cache: "no-store", signal: init.signal ?? AbortSignal.timeout(path === "/api/admin/emails/send" ? 300_000 : 30_000) });
  const data = (await res.json().catch(() => {
    throw new Error("The server returned an invalid response. Please try again.");
  })) as { error?: string } & T;
  if (!res.ok) {
    if (admin && res.status === 401 && path !== "/api/admin/login") {
      setAdminToken(null);
      window.dispatchEvent(new Event("botforge-admin-expired"));
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export interface AuthResponse {
  token: string;
  user: User;
  isAdmin: boolean;
}

export interface RegistrationStart {
  verificationId: string;
  email: string;
}

export interface CustomerRow {
  id: string;
  name: string;
  email: string;
  joinedAt: string;
  isAdmin: boolean;
  banned: boolean;
  banReason: string;
  orderCount: number;
  totalPaid: number;
  lastOrderAt: string | null;
}

export interface UserNotification {
  id: string;
  kind: "warning" | "notice";
  message: string;
  seen: boolean;
  createdAt: string;
}

export type EmailTemplateId = "plan_expiry" | "announcement";
export type EmailAudience = "one" | "all" | "expiring";

export interface ExpiringSubscription {
  userId: string;
  name: string;
  email: string;
  orderId: string;
  productName: string;
  planName: string;
  price: number;
  expiresAt: string;
}

export interface AdminEmailInput {
  template: EmailTemplateId;
  audience: EmailAudience;
  userId?: string;
  days?: number;
  subject?: string;
  message?: string;
}

export interface AdminEmailResult {
  total: number;
  sent: number;
  failed: number;
  failures: { email: string; error: string }[];
}

export const apiClient = {
  getExpiringSubscriptions: (days: number) =>
    request<{ subscriptions: ExpiringSubscription[] }>(`/api/admin/emails/expiring?days=${days}`, {}, true),
  sendAdminEmail: (input: AdminEmailInput) =>
    request<AdminEmailResult>("/api/admin/emails/send", { method: "POST", body: JSON.stringify(input) }, true),
  sendNotification: (userId: string, kind: UserNotification["kind"], message: string) =>
    request<{ ok: true }>(
      `/api/admin/users/${userId}/notifications`,
      { method: "POST", body: JSON.stringify({ kind, message }) },
      true,
    ),
  getNotifications: () => request<{ notifications: UserNotification[] }>("/api/notifications"),
  markNotificationSeen: (id: string) => request<{ ok: true }>(`/api/notifications/${id}/seen`, { method: "POST" }),
  deleteNotification: (id: string) => request<{ ok: true }>(`/api/notifications/${id}`, { method: "DELETE" }),
  clearNotifications: () => request<{ ok: true }>("/api/notifications", { method: "DELETE" }),
  getPublic: () => request<{ products: Product[]; settings: SiteSettings | null }>("/api/public"),
  getCustomers: () => request<{ customers: CustomerRow[] }>("/api/admin/customers", {}, true),
  markOrderPaid: (id: string, note: string) =>
    request<{ ok: true }>(`/api/admin/orders/${id}/mark-paid`, { method: "POST", body: JSON.stringify({ note }) }, true),
  setAdminRole: (userId: string, admin: boolean) =>
    request<{ ok: true }>(`/api/admin/users/${userId}/admin`, { method: admin ? "POST" : "DELETE" }, true),
  setBan: (userId: string, banned: boolean, reason = "") =>
    request<{ ok: true }>(
      `/api/admin/users/${userId}/ban`,
      banned ? { method: "POST", body: JSON.stringify({ reason }) } : { method: "DELETE" },
      true,
    ),
  adminLogin: (input: { username: string; password: string }) =>
    request<{ token: string }>("/api/admin/login", { method: "POST", body: JSON.stringify(input) }, true),
  adminMe: () => request<{ isAdmin: boolean }>("/api/admin/me", {}, true),
  getAdminOrders: () => request<{ orders: Order[] }>("/api/admin/orders", {}, true),
  getAdminRequests: () => request<{ requests: CustomRequest[] }>("/api/admin/requests", {}, true),
  register: (input: { name: string; email: string; password: string }) =>
    request<RegistrationStart>("/api/auth/register", { method: "POST", body: JSON.stringify(input) }),
  verifyRegistration: (input: { verificationId: string; code: string }) =>
    request<AuthResponse>("/api/auth/register/verify", { method: "POST", body: JSON.stringify(input) }),
  resendRegistration: (verificationId: string) =>
    request<{ ok: true }>("/api/auth/register/resend", { method: "POST", body: JSON.stringify({ verificationId }) }),
  requestPasswordReset: (email: string) =>
    request<{ verificationId: string }>("/api/auth/password/forgot", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (input: { verificationId: string; code: string; password: string }) =>
    request<{ ok: true }>("/api/auth/password/reset", { method: "POST", body: JSON.stringify(input) }),
  resendPasswordReset: (verificationId: string) =>
    request<{ ok: true }>("/api/auth/password/resend", { method: "POST", body: JSON.stringify({ verificationId }) }),
  login: (input: { email: string; password: string }) =>
    request<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(input) }),
  me: () => request<{ user: User; isAdmin: boolean }>("/api/auth/me"),
  getOrders: () => request<{ orders: Order[] }>("/api/orders"),
  placeOrder: (input: { productId: string; planName: string; projectName: string; telegram: string }) =>
    request<{ order: Order; checkoutUrl: string | null }>("/api/orders", { method: "POST", body: JSON.stringify(input) }),
  payOrder: (id: string) => request<{ checkoutUrl: string | null }>(`/api/orders/${id}/pay`, { method: "POST" }),
  checkPayment: (id: string) => request<{ order: Order }>(`/api/orders/${id}/payment-check`, { method: "POST" }),
  setOrderStatus: (id: string, status: OrderStatus) =>
    request<{ ok: boolean }>(`/api/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }, true),
  setBotToken: (orderId: string, token: string) =>
    request<{ hint: string }>(`/api/orders/${orderId}/bot-token`, { method: "POST", body: JSON.stringify({ token }) }),
  getBotToken: (orderId: string) => request<{ token: string }>(`/api/orders/${orderId}/bot-token`, {}, true),
  getRequests: () => request<{ requests: CustomRequest[] }>("/api/requests"),
  submitRequest: (input: { type: string; title: string; details: string; budget: string; telegram: string }) =>
    request<{ request: CustomRequest }>("/api/requests", { method: "POST", body: JSON.stringify(input) }),
  setRequestStatus: (id: string, status: RequestStatus) =>
    request<{ ok: boolean }>(`/api/requests/${id}/status`, { method: "PATCH", body: JSON.stringify({ status }) }, true),
  getAdminProducts: () => request<{ products: Product[] }>("/api/admin/products", {}, true),
  saveProduct: (product: Product, sortOrder: number) =>
    request<{ ok: boolean }>(`/api/admin/products/${product.id}`, {
      method: "PUT",
      body: JSON.stringify({ ...product, sortOrder }),
    }, true),
  deleteProduct: (id: string) => request<{ ok: boolean }>(`/api/admin/products/${id}`, { method: "DELETE" }, true),
  updateSettings: (patch: Partial<SiteSettings>) =>
    request<{ ok: boolean }>("/api/admin/settings", { method: "PATCH", body: JSON.stringify(patch) }, true),
};