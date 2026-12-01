import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, QrCode } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import { formatINR, type Order } from "@/lib/catalog";

export function OrderPayment({ order }: { order: Order }) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const checked = useRef(false);
  const paid = order.paymentStatus === "paid";

  useEffect(() => {
    if (paid || checked.current || typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("paid") !== order.id) return;
    checked.current = true;
    void apiClient.checkPayment(order.id)
      .then(({ order: fresh }) => {
        if (fresh.paymentStatus === "paid") toast.success("Payment received — thank you!");
        return queryClient.invalidateQueries({ queryKey: ["mine", "orders"] });
      })
      .catch(() => undefined);
  }, [order.id, paid, queryClient]);

  if (paid) {
    return (
      <p className="mt-3 inline-flex items-center gap-1.5 rounded-2xl bg-secondary px-3 py-2 text-xs font-semibold text-primary">
        <BadgeCheck className="size-4" aria-hidden="true" /> Paid
      </p>
    );
  }

  async function pay() {
    setBusy(true);
    try {
      const { checkoutUrl } = await apiClient.payOrder(order.id);
      if (checkoutUrl) window.location.assign(checkoutUrl);
      else toast.error("Online payment is not available right now");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start payment");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" variant="brand" className="mt-3 w-full" disabled={busy} onClick={() => void pay()}>
      <QrCode className="size-4" aria-hidden="true" /> Pay {formatINR(order.price)} via UPI
    </Button>
  );
}
