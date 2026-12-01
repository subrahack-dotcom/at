import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Check, Clock, RefreshCw, Rocket, Server, Headset } from "lucide-react";
import { toast } from "sonner";

import { ProductCard } from "@/components/product-card";
import { ProductIcon, hueStyle } from "@/components/product-icon";
import { SwipeItem, SwipeRow } from "@/components/swipe-row";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/lib/app-store";
import { formatINR, optimizedImage, type Product } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/store/$slug")({
  head: ({ params, matches }) => {
    const root = (matches as ReadonlyArray<{ routeId: string; loaderData?: unknown }>).find((m) => m.routeId === "__root__")?.loaderData as { products?: Product[] } | undefined;
    const seed = root?.products?.find((p) => p.slug === params.slug);
    const title = seed ? `${seed.name} — plans & pricing | ApnaTech` : "Product details | ApnaTech";
    const description = seed
      ? `${seed.tagline}. Fully managed: deployment, hosting and updates included.`
      : "A fully managed Telegram bot or website from ApnaTech.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(seed?.imageUrl.startsWith("https://") ? [
          { property: "og:image", content: optimizedImage(seed.imageUrl, 1200) },
          { name: "twitter:image", content: optimizedImage(seed.imageUrl, 1200) },
        ] : []),
      ],
    };
  },
  component: ProductPage,
});

const INCLUDED = [
  { icon: Rocket, label: "Deployment" },
  { icon: Server, label: "Hosting" },
  { icon: RefreshCw, label: "Updates" },
  { icon: Headset, label: "Support" },
];

function ProductPage() {
  const { slug } = Route.useParams();
  const { products, user, setReturnTo, placeOrder } = useAppStore();
  const navigate = useNavigate();
  const product = products.find((p) => p.slug === slug && p.active);
  const [planId, setPlanId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [placed, setPlaced] = useState<{ projectName: string; telegram: string; planName: string } | null>(null);
  // Leave for the dashboard only once the drawer has finished closing, so the new page opens at the top.
  const [leaving, setLeaving] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => void navigate({ to: "/dashboard" }), 500);
    return () => clearTimeout(t);
  }, [leaving, navigate]);

  if (!product) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">This item is not available</h1>
        <p className="mt-2 text-muted-foreground">It may have been removed from the store.</p>
        <Button asChild variant="brand" className="mt-6 rounded-full">
          <Link to="/store">Back to the store</Link>
        </Button>
      </div>
    );
  }

  const plan =
    product.plans.find((p) => p.id === planId) ?? product.plans.find((p) => p.highlight) ?? product.plans[0];
  const noun = product.kind === "bot" ? "bot" : "website";
  const related = products.filter((p) => p.active && p.kind === product.kind && p.id !== product.id).slice(0, 3);

  function startCheckout() {
    if (!user) {
      setReturnTo(slug);
      toast("Please login or create an account to continue");
      void navigate({ to: "/login" });
      return;
    }
    setPlaced(null);
    setOpen(true);
  }

  async function confirm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!product || !plan) return;
    const form = new FormData(e.currentTarget);
    const projectName = String(form.get("projectName") ?? "").trim().slice(0, 80);
    const telegram = String(form.get("telegram") ?? "").trim().replace(/^@/, "").slice(0, 40);
    if (!projectName || !telegram) {
      toast.error("Please fill in both fields");
      return;
    }
    setSaving(true);
    const ok = await placeOrder({ productId: product.id, planName: plan.name, projectName, telegram });
    setSaving(false);
    if (!ok) return;
    setPlaced({ projectName, telegram, planName: plan.name });
  }

  return (
    <div style={hueStyle(product.hue)} className="mx-auto max-w-4xl px-4 pt-6 md:pt-10">
      <Link to="/store" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" /> Store
      </Link>

      <header className="fade-up glass relative mt-4 overflow-hidden rounded-[2rem] p-6 sm:p-8">
        {product.imageUrl ? (
          <img
            src={optimizedImage(product.imageUrl, 1200)}
            alt={product.name}
            width={1200}
            height={675}
            decoding="async"
            className="relative -mx-6 -mt-6 mb-6 aspect-video w-[calc(100%_+_3rem)] max-w-none object-cover sm:-mx-8 sm:-mt-8 sm:w-[calc(100%_+_4rem)]"
          />
        ) : null}
        <span aria-hidden="true" className="tile-glow orb pointer-events-none absolute -top-28 -right-28 size-96 rounded-full" />
        <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
          <ProductIcon icon={product.icon} hue={product.hue} className="size-16 rounded-3xl sm:size-20" />
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">
              {product.kind === "bot" ? "Telegram bot" : "Website"}
            </p>
            <h1 className="text-2xl font-extrabold sm:text-4xl">{product.name}</h1>
          </div>
        </div>
        <p className="relative mt-4 text-lg font-semibold">{product.tagline}</p>
        <p className="relative mt-2 text-muted-foreground">{product.description}</p>
        <p className="relative mt-4 inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold">
          <Clock className="size-3.5 text-primary" aria-hidden="true" /> {product.delivery}
        </p>
      </header>

      <section className="mt-8 grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="text-xl font-bold">What it does</h2>
          <ul className="mt-4 space-y-3">
            {product.features.map((f) => (
              <li key={f} className="flex items-start gap-3">
                <span className="tile mt-0.5 grid size-5 shrink-0 place-items-center rounded-full">
                  <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                </span>
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-xl font-bold">Handled by us</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            This is a managed service. You don&apos;t receive code; you get a working {noun} that we run for you.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {INCLUDED.map((i) => (
              <div key={i.label} className="glass flex items-center gap-2.5 rounded-2xl p-3 text-sm font-semibold">
                <i.icon className="size-4 shrink-0 text-primary" aria-hidden="true" /> {i.label}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold">Choose your plan</h2>
        {plan ? (
          <div className="mt-4 md:hidden">
            <div
              role="radiogroup"
              aria-label="Plan"
              className="glass grid gap-1 rounded-2xl p-1"
              style={{ gridTemplateColumns: `repeat(${Math.min(product.plans.length, 3)}, minmax(0, 1fr))` }}
            >
              {product.plans.map((p) => {
                const selected = plan.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPlanId(p.id)}
                    className={cn(
                      "rounded-xl px-2 py-2.5 text-center transition-colors duration-200",
                      selected ? "bg-brand text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    <span className="block truncate text-sm font-bold">{p.name}</span>
                    <span className="block text-xs font-semibold opacity-80">{formatINR(p.price)}</span>
                  </button>
                );
              })}
            </div>
            <div key={plan.id} className="swap-in glass mt-3 rounded-3xl p-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {plan.highlight ? (
                  <span className="rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">
                    Best value
                  </span>
                ) : null}
              </div>
              <p className="mt-1 font-display text-4xl font-extrabold">
                {formatINR(plan.price)}
                <span className="text-sm font-medium text-muted-foreground"> /month</span>
              </p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
        <div role="radiogroup" aria-label="Plan" className="mt-4 hidden gap-3 md:grid md:grid-cols-3">
          {product.plans.map((p) => {
            const selected = plan?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setPlanId(p.id)}
                className={cn(
                  "glass relative rounded-3xl p-5 text-left transition-all duration-200",
                  selected ? "border-primary shadow-glow md:-translate-y-1" : "opacity-85",
                )}
              >
                {p.highlight ? (
                  <span className="absolute -top-2.5 right-4 rounded-full bg-gold px-2.5 py-0.5 text-[11px] font-bold text-primary-foreground">
                    Best value
                  </span>
                ) : null}
                <span className="flex items-center justify-between gap-3">
                  <span className="font-display text-lg font-bold">{p.name}</span>
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full border-2",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                    )}
                  >
                    {selected ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : null}
                  </span>
                </span>
                <span className="mt-2 block font-display text-3xl font-extrabold">
                  {formatINR(p.price)}
                  <span className="text-sm font-medium text-muted-foreground"> /month</span>
                </span>
                <span className="mt-4 block space-y-2 text-sm text-muted-foreground">
                  {p.features.map((f) => (
                    <span key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" /> {f}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {related.length ? (
        <section className="mt-10">
          <h2 className="text-xl font-bold">You may also like</h2>
          <SwipeRow className="mt-3">
            {related.map((p) => (
              <SwipeItem key={p.id}>
                <ProductCard product={p} />
              </SwipeItem>
            ))}
          </SwipeRow>
        </section>
      ) : null}

      {plan ? (
        <div className="sticky bottom-24 z-20 mt-6 md:bottom-4">
          <div className="glass grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-3xl p-3 pl-5 shadow-glow">
            <div className="min-w-0">
              <p className="truncate text-xs text-muted-foreground">{plan.name} plan</p>
              <p className="font-display text-xl font-bold">
                {formatINR(plan.price)}
                <span className="text-sm font-medium text-muted-foreground">/mo</span>
              </p>
            </div>
            <Button variant="brand" size="xl" className="rounded-2xl" onClick={startCheckout}>
              Get this plan
            </Button>
          </div>
        </div>
      ) : null}

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md px-4 pb-8">
            {placed ? (
              <div className="swap-in pt-6 text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-full bg-success/15 text-success">
                  <Check className="size-8" strokeWidth={3} aria-hidden="true" />
                </span>
                <DrawerTitle className="mt-4 text-2xl">Order placed</DrawerTitle>
                <DrawerDescription className="mt-1">
                  {placed.projectName} · {product.name} · {placed.planName} plan
                </DrawerDescription>
                <ol className="glass mt-5 space-y-3 rounded-2xl p-4 text-left text-sm">
                  {[
                    `We message @${placed.telegram} on Telegram with payment details.`,
                    `We set up your ${noun} with your name and details.`,
                    "It goes live, and we keep it running and updated.",
                  ].map((step, i) => (
                    <li key={step} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
                      <span className="grid size-6 place-items-center rounded-full bg-secondary text-xs font-bold text-primary">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 grid gap-2">
                  <Button
                    variant="brand"
                    size="xl"
                    onClick={() => {
                      setOpen(false);
                      setLeaving(true);
                    }}
                  >
                    View my services
                  </Button>
                  <Button variant="ghost" onClick={() => setOpen(false)}>
                    Keep browsing
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <DrawerHeader className="px-0 text-left">
                  <DrawerTitle className="text-xl">Confirm your order</DrawerTitle>
                  <DrawerDescription>Check the details, then tell us where to reach you.</DrawerDescription>
                </DrawerHeader>
                <div className="glass mb-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl p-3">
                  <ProductIcon icon={product.icon} hue={product.hue} className="size-11" />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{product.name}</p>
                    <p className="text-xs text-muted-foreground">{plan?.name} plan · fully managed</p>
                  </div>
                  <p className="font-display text-lg font-bold">
                    {plan ? formatINR(plan.price) : ""}
                    <span className="text-xs font-medium text-muted-foreground">/mo</span>
                  </p>
                </div>
                <form onSubmit={confirm} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="projectName">Name for your {noun}</Label>
                    <Input id="projectName" name="projectName" maxLength={80} placeholder={product.kind === "bot" ? "e.g. Riya Store Bot" : "e.g. Sharma Dental Clinic"} className="h-12 rounded-xl" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="telegram">Your Telegram username</Label>
                    <Input id="telegram" name="telegram" maxLength={40} placeholder="@username" className="h-12 rounded-xl" />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    No payment is taken now. We&apos;ll message you on Telegram with payment details and start the setup.
                  </p>
                  <Button type="submit" variant="brand" size="xl" className="w-full" disabled={saving}>
                    Place order
                  </Button>
                </form>
              </>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
