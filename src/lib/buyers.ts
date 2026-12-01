import type { Order } from "./catalog";

/** A paid plan counts as "expiring soon" when it ends within this many days. */
export const EXPIRING_SOON_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type BuyerStatus = "active" | "expiring" | "expired";
export type BuyerSort = "expiry-soonest" | "expiry-latest" | "paid-newest";

export interface BuyerFilters {
  search: string;
  /** Product name, or "all". */
  product: string;
  /** Plan name, or "all". */
  plan: string;
  status: "all" | BuyerStatus;
  sort: BuyerSort;
}

export const DEFAULT_BUYER_FILTERS: BuyerFilters = {
  search: "",
  product: "all",
  plan: "all",
  status: "all",
  sort: "expiry-soonest",
};

const time = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Whole days until the plan ends (negative once it has ended); null when no expiry is recorded. */
export const daysLeft = (order: Order, now: number): number | null => {
  const end = time(order.expiresAt);
  return end === null ? null : Math.ceil((end - now) / DAY_MS);
};

export const buyerStatus = (order: Order, now: number): BuyerStatus => {
  const end = time(order.expiresAt);
  if (end === null) return "active";
  if (end <= now) return "expired";
  return end - now <= EXPIRING_SOON_DAYS * DAY_MS ? "expiring" : "active";
};

/** Only orders the customer has paid for. */
export const paidOrders = (orders: Order[]) => orders.filter((o) => o.paymentStatus === "paid");

const unique = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
export const buyerProducts = (orders: Order[]) => unique(paidOrders(orders).map((o) => o.productName));
export const buyerPlans = (orders: Order[]) => unique(paidOrders(orders).map((o) => o.planName));

/** Paid orders matching the filters, in the chosen order. Plans without an expiry date go last. */
export function listBuyers(orders: Order[], filters: BuyerFilters, now: number): Order[] {
  const term = filters.search.trim().toLowerCase();
  const rows = paidOrders(orders).filter(
    (o) =>
      (filters.product === "all" || o.productName === filters.product) &&
      (filters.plan === "all" || o.planName === filters.plan) &&
      (filters.status === "all" || buyerStatus(o, now) === filters.status) &&
      (!term ||
        [o.customerName, o.customerEmail, o.projectName, o.telegram].some((v) => v.toLowerCase().includes(term))),
  );
  const byExpiry = (a: Order, b: Order, direction: 1 | -1) => {
    const ea = time(a.expiresAt);
    const eb = time(b.expiresAt);
    if (ea === null || eb === null) return ea === eb ? 0 : ea === null ? 1 : -1;
    return (ea - eb) * direction;
  };
  return rows.sort((a, b) => {
    if (filters.sort === "paid-newest") return (time(b.paidAt) ?? 0) - (time(a.paidAt) ?? 0);
    return byExpiry(a, b, filters.sort === "expiry-soonest" ? 1 : -1);
  });
}
