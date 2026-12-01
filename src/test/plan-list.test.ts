import { describe, expect, it } from "vitest";
import { MAX_PLANS, canAddPlan, canRemovePlan, newPlan, planListError, type Plan } from "@/lib/catalog";

const plan = (name: string, price = 199): Plan => ({ ...newPlan("p-1", name, price) });

describe("plan list rules", () => {
  it("lets the admin go beyond three plans, up to the limit", () => {
    const four = ["Trial", "Starter", "Growth", "Pro"].map((n) => plan(n));
    expect(canAddPlan(four)).toBe(true);
    expect(planListError(four)).toBeNull();
    const full = Array.from({ length: MAX_PLANS }, (_, i) => plan(`Plan ${i + 1}`));
    expect(canAddPlan(full)).toBe(false);
  });

  it("lets the admin remove plans but always keeps one", () => {
    expect(canRemovePlan([plan("Starter"), plan("Pro")])).toBe(true);
    expect(canRemovePlan([plan("Starter")])).toBe(false);
    expect(planListError([])).toBe("Add at least one plan");
  });

  it("rejects two plans with the same name, and a plan without a price", () => {
    expect(planListError([plan("Trial"), plan(" trial ")])).toBe("Each plan needs a different name");
    expect(planListError([plan("Trial", 0)])).toBe("Every plan needs a name and a price above 0");
  });

  it("gives every new plan its own id", () => {
    expect(newPlan("p-1").id).not.toBe(newPlan("p-1").id);
  });
});
