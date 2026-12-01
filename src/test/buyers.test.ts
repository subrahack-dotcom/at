import { describe, expect, it } from "vitest";
import { DEFAULT_BUYER_FILTERS, buyerPlans, buyerStatus, daysLeft, listBuyers } from "@/lib/buyers";
import type { Order } from "@/lib/catalog";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const inDays = (d: number) => new Date(NOW + d * 86_400_000).toISOString();
const order = (id: string, patch: Partial<Order>): Order => ({
  id,
  userId: `u-${id}`,
  productId: "p-1",
  productName: "Shop Bot",
  planName: "Starter",
  price: 199,
  projectName: `Project ${id}`,
  telegram: "someone",
  customerName: `Customer ${id}`,
  customerEmail: `${id}@example.test`,
  status: "Live",
  botTokenHint: null,
  paymentStatus: "paid",
  paidAt: inDays(-10),
  expiresAt: inDays(20),
  createdAt: inDays(-11),
  ...patch,
});

const orders = [
  order("a", { planName: "Pro", expiresAt: inDays(20) }),
  order("b", { planName: "Starter", expiresAt: inDays(3), paidAt: inDays(-1) }),
  order("c", { planName: "Trial", expiresAt: inDays(-2) }),
  order("d", { paymentStatus: "unpaid", paidAt: null, expiresAt: null }),
  order("e", { planName: "Pro", productName: "News Site", expiresAt: inDays(9) }),
];
const ids = (list: Order[]) => list.map((o) => o.id);

describe("buyers list", () => {
  it("shows only customers who have paid, soonest expiry first", () => {
    expect(ids(listBuyers(orders, DEFAULT_BUYER_FILTERS, NOW))).toEqual(["c", "b", "e", "a"]);
  });

  it("filters by plan", () => {
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, plan: "Pro" }, NOW))).toEqual(["e", "a"]);
    expect(buyerPlans(orders)).toEqual(["Pro", "Starter", "Trial"]);
  });

  it("filters by product, status and search text", () => {
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, product: "News Site" }, NOW))).toEqual(["e"]);
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, status: "expiring" }, NOW))).toEqual(["b"]);
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, status: "expired" }, NOW))).toEqual(["c"]);
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, search: "A@EXAMPLE" }, NOW))).toEqual(["a"]);
  });

  it("can sort by latest expiry or newest payment", () => {
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, sort: "expiry-latest" }, NOW))).toEqual(["a", "e", "b", "c"]);
    expect(ids(listBuyers(orders, { ...DEFAULT_BUYER_FILTERS, sort: "paid-newest" }, NOW))[0]).toBe("b");
  });

  it("marks plans ending within 7 days as expiring soon", () => {
    expect(buyerStatus(order("x", { expiresAt: inDays(7) }), NOW)).toBe("expiring");
    expect(buyerStatus(order("x", { expiresAt: inDays(8) }), NOW)).toBe("active");
    expect(buyerStatus(order("x", { expiresAt: inDays(0) }), NOW)).toBe("expired");
    expect(daysLeft(order("x", { expiresAt: inDays(3) }), NOW)).toBe(3);
  });
});
