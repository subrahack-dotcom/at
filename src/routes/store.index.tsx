import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAppStore } from "@/lib/app-store";
import { lowestPrice, type Kind } from "@/lib/catalog";
import { cn } from "@/lib/utils";

type Sort = "low" | "high";

interface StoreSearch {
  type?: Kind;
  q?: string;
  sort?: Sort;
}

export const Route = createFileRoute("/store/")({
  validateSearch: (search: Record<string, unknown>): StoreSearch => {
    const type = search["type"];
    const q = search["q"];
    const sort = search["sort"];
    return {
      ...(sort === "low" || sort === "high" ? { sort } : {}),
      ...(type === "bot" || type === "website" ? { type } : {}),
      ...(typeof q === "string" && q ? { q: q.slice(0, 60) } : {}),
    };
  },
  head: () => ({
    meta: [
      { title: "Store — Telegram bots & websites | ApnaTech" },
      {
        name: "description",
        content: "Browse ready-made Telegram bots and websites. Every plan includes deployment, hosting and updates.",
      },
      { property: "og:title", content: "Store — Telegram bots & websites | ApnaTech" },
      { property: "og:description", content: "Browse ready-made Telegram bots and websites on low-price managed plans." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StorePage,
});

const TABS: { label: string; type?: Kind }[] = [
  { label: "All" },
  { label: "Telegram bots", type: "bot" },
  { label: "Websites", type: "website" },
];

function StorePage() {
  const { products } = useAppStore();
  const { type, q = "", sort } = Route.useSearch();
  const navigate = Route.useNavigate();
  const term = q.trim().toLowerCase();
  const matches = products.filter(
    (p) =>
      p.active &&
      (!type || p.kind === type) &&
      (!term || `${p.name} ${p.tagline} ${p.description}`.toLowerCase().includes(term)),
  );
  // Default order: popular items first, otherwise the order set in the admin panel.
  const list = [...matches].sort((a, b) =>
    sort === "low"
      ? lowestPrice(a) - lowestPrice(b)
      : sort === "high"
        ? lowestPrice(b) - lowestPrice(a)
        : Number(b.popular) - Number(a.popular),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 md:pt-12">
      <div className="fade-up">
        <h1 className="text-3xl font-extrabold sm:text-5xl">
          The <span className="text-gradient">store</span>
        </h1>
        <p className="mt-2 max-w-xl text-muted-foreground">
          Pick what you need. Every plan includes deployment, hosting and updates.
        </p>
      </div>

      <div className="sticky top-16 z-30 -mx-4 mt-6 px-4 py-3 backdrop-blur-xl md:static md:mx-0 md:px-0 md:backdrop-blur-none">
        <div className="grid gap-3 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">
          <div className="flex gap-2 overflow-x-auto" role="tablist" aria-label="Product type">
            {TABS.map((t) => {
              const selected = type === t.type;
              return (
                <Link
                  key={t.label}
                  to="/store"
                  search={{ ...(t.type ? { type: t.type } : {}), ...(q ? { q } : {}), ...(sort ? { sort } : {}) }}
                  replace
                  role="tab"
                  aria-selected={selected}
                  className={cn(
                    "rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors",
                    selected ? "bg-brand text-primary-foreground" : "glass text-muted-foreground",
                  )}
                >
                  {t.label}
                </Link>
              );
            })}
          </div>
          <div className="relative md:ml-auto md:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              aria-label="Search the store"
              placeholder="Search bots and websites"
              value={q}
              onChange={(e) => {
                const value = e.target.value;
                void navigate({
                  to: ".",
                  replace: true,
                  search: { ...(type ? { type } : {}), ...(value ? { q: value } : {}), ...(sort ? { sort } : {}) },
                });
              }}
              className="h-11 rounded-full bg-card pl-10"
            />
          </div>
        </div>
      </div>

      {list.length ? (
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {list.length} {list.length === 1 ? "result" : "results"}
          </p>
          <Select
            value={sort ?? "popular"}
            onValueChange={(value) =>
              void navigate({
                to: ".",
                replace: true,
                search: {
                  ...(type ? { type } : {}),
                  ...(q ? { q } : {}),
                  ...(value === "low" || value === "high" ? { sort: value } : {}),
                },
              })
            }
          >
            <SelectTrigger aria-label="Sort" className="h-10 w-auto gap-2 rounded-full bg-card px-4 text-sm font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="popular">Popular first</SelectItem>
              <SelectItem value="low">Price: low to high</SelectItem>
              <SelectItem value="high">Price: high to low</SelectItem>
            </SelectContent>
          </Select>
        </div>
      ) : null}

      {list.length ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <div className="glass mt-6 rounded-3xl p-8 text-center">
          <h2 className="text-xl font-bold">Nothing matches that yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Tell us what you need and we&apos;ll build it for you.</p>
          <Button asChild variant="brand" className="mt-5 rounded-full">
            <Link to="/custom-order">Submit a custom order</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
