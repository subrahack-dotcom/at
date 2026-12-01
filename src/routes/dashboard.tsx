import { createFileRoute, Link } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { LockKeyhole, PackageOpen } from "lucide-react";

import { BotConnect } from "@/components/bot-connect";
import { OrderPayment } from "@/components/order-payment";
import { OrderProgress } from "@/components/order-progress";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/app-store";
import { formatINR } from "@/lib/catalog";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "My services | ApnaTech" },
      { name: "description", content: "Track your ApnaTech bots, websites and custom requests." },
      { property: "og:title", content: "My services | ApnaTech" },
      { property: "og:description", content: "Track your ApnaTech bots, websites and custom requests." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: DashboardPage,
});

const day = (iso: string) => format(parseISO(iso), "d MMM yyyy");

function DashboardPage() {
  const { user, authReady, orders, requests, products } = useAppStore();

  if (!authReady) {
    return <div className="mx-auto min-h-[60vh] max-w-3xl px-4 pt-12" aria-busy="true" />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="glass rounded-3xl p-8">
          <LockKeyhole className="mx-auto size-12 text-primary" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold">Login to see your services</h1>
          <p className="mt-2 text-muted-foreground">Your bots, websites and requests appear here.</p>
          <div className="mt-6 grid gap-3">
            <Button asChild variant="brand" size="xl">
              <Link to="/login">Login</Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/register">Create account</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const myOrders = orders.filter((o) => o.userId === user.id);
  const myRequests = requests.filter((r) => r.customerEmail === user.email);
  const isBot = (productId: string) => products.find((p) => p.id === productId)?.kind !== "website";

  return (
    <div className="mx-auto max-w-3xl px-4 pt-8 md:pt-12">
      <div className="fade-up">
        <p className="text-sm text-muted-foreground">Hello, {user.name}</p>
        <h1 className="text-3xl font-extrabold sm:text-4xl">My services</h1>
      </div>

      {myOrders.length ? (
        <dl className="glass mt-6 grid grid-cols-3 divide-x divide-border rounded-3xl py-4 text-center">
          {[
            { label: "Live", value: myOrders.filter((o) => o.status === "Live").length },
            {
              label: "In progress",
              value: myOrders.filter((o) => o.status === "Pending" || o.status === "Setting up").length,
            },
            { label: "Requests", value: myRequests.length },
          ].map((t) => (
            <div key={t.label} className="flex flex-col-reverse px-2">
              <dt className="text-xs text-muted-foreground">{t.label}</dt>
              <dd className="font-display text-2xl font-extrabold">{t.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      <section className="mt-4">
        {myOrders.length ? (
          <ul className="space-y-3">
            {myOrders.map((o) => (
              <li key={o.id} className="glass rounded-3xl p-5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold">{o.projectName}</h2>
                    <p className="text-sm text-muted-foreground">
                      {o.productName} · {o.planName} plan
                    </p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                <div className="mt-4">
                  <OrderProgress status={o.status} />
                </div>
                {isBot(o.productId) && o.status !== "Cancelled" ? <BotConnect order={o} /> : null}
                {o.status !== "Cancelled" ? <OrderPayment order={o} /> : null}
                <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-sm">
                  <span className="text-muted-foreground">Ordered {day(o.createdAt)}</span>
                  <span className="font-display font-bold">{formatINR(o.price)}/mo</span>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="glass rounded-3xl p-8 text-center">
            <PackageOpen className="mx-auto size-12 text-muted-foreground" aria-hidden="true" />
            <h2 className="mt-3 text-xl font-bold">No services yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">Pick a bot or website and it will show up here.</p>
            <Button asChild variant="brand" className="mt-5 rounded-full">
              <Link to="/store">Browse the store</Link>
            </Button>
          </div>
        )}
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Custom requests</h2>
          <Button asChild variant="ghost" size="sm" className="rounded-full text-primary">
            <Link to="/custom-order">New request</Link>
          </Button>
        </div>
        {myRequests.length ? (
          <ul className="mt-4 space-y-3">
            {myRequests.map((r) => (
              <li key={r.id} className="glass rounded-3xl p-5">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate font-bold">{r.title}</h3>
                    <p className="text-sm text-muted-foreground">
                      {r.type} · {day(r.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{r.details}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">You haven&apos;t sent any custom requests yet.</p>
        )}
      </section>
    </div>
  );
}
