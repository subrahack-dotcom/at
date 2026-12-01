import { Check } from "lucide-react";

import type { OrderStatus } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: "Pending", label: "Order received" },
  { status: "Setting up", label: "Setting up" },
  { status: "Live", label: "Live" },
];

/** Three-step tracker showing how far an order has come. */
export function OrderProgress({ status }: { status: OrderStatus }) {
  if (status === "Cancelled") {
    return <p className="text-sm text-muted-foreground">This order was cancelled.</p>;
  }
  const current = STEPS.findIndex((s) => s.status === status);
  return (
    <ol aria-label="Order progress" className="grid grid-cols-3 gap-2">
      {STEPS.map((s, i) => {
        const done = i <= current;
        return (
          <li key={s.status} aria-current={i === current ? "step" : undefined}>
            <span className={cn("block h-1.5 rounded-full", done ? "bg-brand" : "bg-secondary")} />
            <span
              className={cn(
                "mt-2 flex items-center gap-1 text-xs font-semibold",
                done ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {i < current ? <Check className="size-3.5 shrink-0 text-success" strokeWidth={3} aria-hidden="true" /> : null}
              {s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
