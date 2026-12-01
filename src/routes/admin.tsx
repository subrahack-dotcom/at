import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { format, parseISO } from "date-fns";
import { BadgeCheck, Ban, Bell, TriangleAlert, Mail, Palette, Search, ShieldCheck, Users, Copy, Eye, EyeOff, KeyRound, LockKeyhole, ClipboardList, IndianRupee, Inbox, Package, Pencil, Plus, Trash2, Type } from "lucide-react";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { apiClient } from "@/lib/api-client";
import { THEME_IDS, dailyTheme } from "@/lib/daily-theme";
import { THEME_LOGOS } from "@/lib/theme-logos";

import { ProductIcon, hueStyle } from "@/components/product-icon";
import { AdminEmailCenter } from "@/components/admin-email-center";
import { ProductPhotoField } from "@/components/product-photo-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAppStore } from "@/lib/app-store";
import {
  DEFAULT_BUYER_FILTERS,
  buyerPlans,
  buyerProducts,
  buyerStatus,
  daysLeft,
  listBuyers,
  paidOrders,
  type BuyerFilters,
  type BuyerSort,
  type BuyerStatus,
} from "@/lib/buyers";
import {
  HUES,
  ICON_KEYS,
  ORDER_STATUSES,
  REQUEST_STATUSES,
  canAddPlan,
  canRemovePlan,
  formatINR,
  lowestPrice,
  newPlan,
  planListError,
  optimizedImage,
  slugify,
  type Hue,
  type IconKey,
  type Kind,
  type Order,
  type OrderStatus,
  type Plan,
  type Product,
  type RequestStatus,
} from "@/lib/catalog";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin panel | ApnaTech" },
      { name: "description", content: "Manage ApnaTech products, plans, orders, customer emails and site text." },
      { property: "og:title", content: "Admin panel | ApnaTech" },
      { property: "og:description", content: "Manage ApnaTech products, plans, orders, customer emails and site text." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

const day = (iso: string) => format(parseISO(iso), "d MMM yyyy");
const lines = (text: string) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function blankProduct(): Product {
  const id = `p-${Date.now().toString(36)}`;
  const plan = (name: string, price: number, highlight: boolean): Plan => ({
    id: `${id}-${name.toLowerCase()}`,
    name,
    price,
    features: ["Deployment by us", "Hosting included"],
    highlight,
  });
  return {
    id,
    slug: "",
    kind: "bot",
    name: "",
    tagline: "",
    description: "",
    icon: "bot",
    hue: "cyan",
    features: [],
    plans: [plan("Starter", 199, false), plan("Growth", 399, true), plan("Pro", 699, false)],
    delivery: "Live in 1–2 days",
    popular: false,
    active: true,
    imageUrl: "",
  };
}

function BotTokenCell({ orderId, hint }: { orderId: string; hint: string | null }) {
  const { revealBotToken } = useAppStore();
  const [token, setToken] = useState<string | null>(null);
  if (!hint) return <p className="mt-1 text-xs text-muted-foreground">Bot token: not added yet</p>;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      <KeyRound className="size-3.5 text-success" aria-hidden="true" />
      <span className="min-w-0 break-all font-mono">{token ?? hint}</span>
      {token ? (
        <>
          <Button size="sm" variant="ghost" className="h-7 rounded-full px-2" onClick={() => void navigator.clipboard.writeText(token).then(() => toast.success("Token copied"))}>
            <Copy /> Copy
          </Button>
          <Button size="sm" variant="ghost" className="h-7 rounded-full px-2" onClick={() => setToken(null)}>
            <EyeOff /> Hide
          </Button>
        </>
      ) : (
        <Button size="sm" variant="ghost" className="h-7 rounded-full px-2" onClick={() => void revealBotToken(orderId).then(setToken)}>
          <Eye /> Show
        </Button>
      )}
    </div>
  );
}

function AdminPage() {
  const store = useAppStore();
  if (!store.adminReady) return <div className="mx-auto min-h-[60vh] max-w-5xl px-4 pt-12" aria-busy="true" />;
  if (!store.isAdmin) return <AdminLogin />;
  return <AdminPanel />;
}

function AdminLogin() {
  const { adminLogin } = useAppStore();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const result = await adminLogin(username, password);
    setPassword("");
    setError(result);
    setBusy(false);
  }
  return (
    <div className="mx-auto min-h-[60vh] max-w-sm px-4 py-12 sm:py-16">
      <LockKeyhole className="size-10 text-primary" aria-hidden="true" />
      <h1 className="mt-4 text-3xl font-bold">Admin login</h1>
      <p className="mt-2 text-sm text-muted-foreground">Use the main admin username, or the email of an account that has admin access.</p>
      <form onSubmit={submit} className="mt-8 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="admin-username">Admin username or email</Label>
          <Input id="admin-username" type="text" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} disabled={busy} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="admin-password">Admin password</Label>
          <Input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} />
        </div>
        {error ? <p role="alert" className="text-sm text-destructive break-words">{error}</p> : null}
        <Button type="submit" variant="brand" size="lg" className="w-full" disabled={busy}>
          <LockKeyhole />{busy ? "Signing in…" : "Sign in as admin"}
        </Button>
      </form>
    </div>
  );
}

function AdminPanel() {
  const appStore = useAppStore();
  const store = { ...appStore, orders: appStore.adminOrders, requests: appStore.adminRequests };
  // The sheet keeps its last product while it animates closed.
  const [editing, setEditingProduct] = useState<Product | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const setEditing = (p: Product | null) => {
    if (p) setEditingProduct(p);
    setSheetOpen(p !== null);
  };
  const liveOrders = store.orders.filter((o) => o.status === "Live" || o.status === "Setting up");
  const monthly = liveOrders.reduce((sum, o) => sum + o.price, 0);
  const newRequests = store.requests.filter((r) => r.status === "New").length;
  const stats = [
    { label: "Products", value: String(store.products.length), icon: Package, hue: "cyan" as Hue },
    { label: "Orders", value: String(store.orders.length), icon: ClipboardList, hue: "violet" as Hue },
    { label: "New requests", value: String(newRequests), icon: Inbox, hue: "rose" as Hue },
    { label: "Monthly income", value: formatINR(monthly), icon: IndianRupee, hue: "emerald" as Hue },
  ];
  const tabs = [
    { value: "products", label: "Products", icon: Package, count: store.products.length },
    { value: "orders", label: "Orders", icon: ClipboardList, count: store.orders.length },
    { value: "requests", label: "Requests", icon: Inbox, count: newRequests },
    { value: "buyers", label: "Buyers", icon: BadgeCheck, count: paidOrders(store.orders).length },
    { value: "customers", label: "Customers", icon: Users, count: 0 },
    { value: "emails", label: "Emails", icon: Mail, count: 0 },
    { value: "theme", label: "Theme", icon: Palette, count: 0 },
    { value: "site", label: "Site text", icon: Type, count: 0 },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8 md:pt-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold sm:text-4xl">Admin panel</h1>
        <Button variant="outline" onClick={store.adminSignOut}><LockKeyhole />Admin logout</Button>
      </div>
      <p className="mt-1 text-muted-foreground">Everything customers see is controlled from here.</p>

      <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="stat-card rounded-3xl p-4" style={hueStyle(s.hue)}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
              <dt className="min-w-0 text-xs font-semibold text-muted-foreground">{s.label}</dt>
              <span className="tile-soft grid size-8 shrink-0 place-items-center rounded-xl">
                <s.icon className="size-4" aria-hidden="true" />
              </span>
            </div>
            <dd className="mt-2 truncate font-display text-2xl font-extrabold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <Tabs defaultValue="products" className="mt-6">
        <div className="sticky top-16 z-30 -mx-4 px-4 py-2">
          <TabsList className="glass-blur no-scrollbar h-auto w-full justify-start overflow-x-auto rounded-2xl p-1.5">
            {tabs.map((t) => (
              <TabsTrigger
                key={t.value}
                value={t.value}
                className="shrink-0 gap-2 rounded-xl px-4 py-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                <t.icon className="size-4" aria-hidden="true" />
                {t.label}
                {t.count > 0 && (
                  <span className="rounded-full bg-foreground/10 px-1.5 text-[11px] font-bold tabular-nums">{t.count}</span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="products" className="mt-4 space-y-3">
          <Button variant="brand" className="w-full rounded-2xl sm:w-auto" onClick={() => setEditing(blankProduct())}>
            <Plus /> Add product
          </Button>
          <ul className="space-y-3">
            {store.products.map((p) => (
              <li key={p.id} className="glass lift grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 rounded-3xl p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                <ProductIcon icon={p.icon} hue={p.hue} />
                <div className="min-w-0">
                  <h2 className="truncate font-bold">{p.name}</h2>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.kind === "bot" ? "Telegram bot" : "Website"} · from {formatINR(lowestPrice(p))}/mo
                  </p>
                </div>
                <div className="col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:justify-end">
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Switch
                      checked={p.active}
                      onCheckedChange={(active) => store.saveProduct({ ...p, active })}
                      aria-label={`Show ${p.name} in store`}
                    />
                    {p.active ? "Visible" : "Hidden"}
                  </label>
                  <div className="flex gap-1">
                    <Button variant="secondary" size="icon" className="rounded-xl" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                      <Pencil />
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="rounded-xl text-destructive"
                      aria-label={`Delete ${p.name}`}
                      onClick={() => {
                        if (!window.confirm(`Delete ${p.name}? Customers will no longer see it in the store.`)) return;
                        void store.deleteProduct(p.id).then((ok) => {
                          if (ok) toast.success(`${p.name} deleted`);
                        });
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="orders" className="mt-4">
          {store.orders.length ? (
            <ul className="space-y-3">
              {store.orders.map((o) => (
                <li key={o.id} className="glass lift rounded-3xl p-4">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <h2 className="truncate font-bold">{o.projectName}</h2>
                      <p className="text-sm text-muted-foreground">
                        {o.productName} · {o.planName} · {formatINR(o.price)}/mo
                      </p>
                      <p className="mt-1 truncate text-sm text-muted-foreground">
                        {o.customerName} · {o.customerEmail} · @{o.telegram} · {day(o.createdAt)}
                      </p>
                      <BotTokenCell orderId={o.id} hint={o.botTokenHint} />
                      <PaymentCell orderId={o.id} paid={o.paymentStatus === "paid"} note={o.paymentNote ?? ""} />
                    </div>
                    <Select value={o.status} onValueChange={(v) => store.setOrderStatus(o.id, v as OrderStatus)}>
                      <SelectTrigger className="h-11 rounded-xl sm:w-40" aria-label={`Status of ${o.projectName}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ORDER_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No orders yet.</p>
          )}
        </TabsContent>

        <TabsContent value="requests" className="mt-4">
          {store.requests.length ? (
            <ul className="space-y-3">
              {store.requests.map((r) => (
                <li key={r.id} className="glass lift rounded-3xl p-4">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <div className="min-w-0">
                      <h2 className="font-bold">{r.title}</h2>
                      <p className="text-sm text-muted-foreground">
                        {r.type} · {r.budget} · {day(r.createdAt)}
                      </p>
                      <p className="mt-2 text-sm">{r.details}</p>
                      <p className="mt-2 truncate text-sm text-muted-foreground">
                        {r.customerName} · {r.customerEmail} · @{r.telegram}
                      </p>
                    </div>
                    <Select value={r.status} onValueChange={(v) => store.setRequestStatus(r.id, v as RequestStatus)}>
                      <SelectTrigger className="h-11 rounded-xl sm:w-40" aria-label={`Status of ${r.title}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {REQUEST_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No custom requests yet.</p>
          )}
        </TabsContent>

        <TabsContent value="buyers" className="mt-4">
          <BuyersTab orders={store.orders} />
        </TabsContent>

        <TabsContent value="customers" className="mt-4">
          <CustomersTab orders={store.orders} />
        </TabsContent>

        <TabsContent value="emails" className="mt-4">
          <AdminEmailCenter />
        </TabsContent>

        <TabsContent value="theme" className="mt-4 space-y-4">
          <ThemeForm />
          <CloudinaryForm />
        </TabsContent>

        <TabsContent value="site" className="mt-4">
          <SiteTextForm />
        </TabsContent>
      </Tabs>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-3xl">
          <div className="mx-auto w-full max-w-2xl">
            <SheetHeader className="text-left">
              <SheetTitle>{editing?.name ? `Edit ${editing.name}` : "New product"}</SheetTitle>
              <SheetDescription>Changes appear in the store straight away.</SheetDescription>
            </SheetHeader>
            {editing ? (
              <ProductForm
                key={editing.id}
                initial={editing}
                saving={savingProduct}
                onSave={async (p) => {
                  if (savingProduct) return;
                  setSavingProduct(true);
                  try {
                    if (await store.saveProduct(p)) {
                      setEditing(null);
                      toast.success(`${p.name} saved`);
                    }
                  } finally { setSavingProduct(false); }
                }}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function SiteTextForm() {
  const { settings, updateSettings } = useAppStore();

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
    const brandName = get("brandName", 40);
    if (!brandName) {
      toast.error("Brand name can't be empty");
      return;
    }
    const saved = await updateSettings({
      brandName,
      announcement: get("announcement", 140),
      heroTitle: get("heroTitle", 80),
      heroHighlight: get("heroHighlight", 60),
      heroSubtitle: get("heroSubtitle", 300),
      supportTelegram: get("supportTelegram", 40).replace(/^@/, ""),
    });
    if (saved) toast.success("Site text updated");
  }

  const field = "h-12 rounded-xl";
  return (
    <form onSubmit={onSubmit} className="glass space-y-4 rounded-3xl p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="brandName">Brand name</Label>
          <Input id="brandName" name="brandName" defaultValue={settings.brandName} className={field} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="supportTelegram">Support Telegram username</Label>
          <Input id="supportTelegram" name="supportTelegram" defaultValue={settings.supportTelegram} className={field} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="announcement">Top announcement (leave empty to hide)</Label>
        <Input id="announcement" name="announcement" defaultValue={settings.announcement} className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="heroTitle">Home headline</Label>
          <Input id="heroTitle" name="heroTitle" defaultValue={settings.heroTitle} className={field} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="heroHighlight">Headline highlight</Label>
          <Input id="heroHighlight" name="heroHighlight" defaultValue={settings.heroHighlight} className={field} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="heroSubtitle">Home intro text</Label>
        <Textarea id="heroSubtitle" name="heroSubtitle" rows={3} defaultValue={settings.heroSubtitle} className="rounded-xl" />
      </div>
      <Button type="submit" variant="brand" size="xl" className="w-full sm:w-auto">
        Save site text
      </Button>
    </form>
  );
}

function ProductForm({ initial, onSave, saving }: { initial: Product; onSave: (p: Product) => void; saving: boolean }) {
  const { settings } = useAppStore();
  const [photoUploading, setPhotoUploading] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [featuresText, setFeaturesText] = useState(initial.features.join("\n"));
  const [planFeatures, setPlanFeatures] = useState(initial.plans.map((p) => p.features.join("\n")));
  const set = (patch: Partial<Product>) => setDraft((d) => ({ ...d, ...patch }));
  const setPlan = (i: number, patch: Partial<Plan>) =>
    setDraft((d) => ({ ...d, plans: d.plans.map((p, idx) => (idx === i ? { ...p, ...patch } : p)) }));
  const addPlan = (name?: string, price?: number) => {
    if (!canAddPlan(draft.plans)) return;
    const plan = newPlan(draft.id, name, price);
    setDraft((d) => ({ ...d, plans: [...d.plans, plan] }));
    setPlanFeatures((prev) => [...prev, plan.features.join("\n")]);
  };
  const removePlan = (i: number) => {
    if (!canRemovePlan(draft.plans)) return;
    setDraft((d) => ({ ...d, plans: d.plans.filter((_, idx) => idx !== i) }));
    setPlanFeatures((prev) => prev.filter((_, idx) => idx !== i));
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (photoUploading || saving) return;
    const name = draft.name.trim();
    if (name.length < 2) {
      toast.error("Please enter a product name");
      return;
    }
    const planError = planListError(draft.plans);
    if (planError) {
      toast.error(planError);
      return;
    }
    onSave({
      ...draft,
      name,
      slug: draft.slug || slugify(name) || draft.id,
      features: lines(featuresText),
      plans: draft.plans.map((p, i) => ({ ...p, name: p.name.trim(), features: lines(planFeatures[i] ?? "") })),
    });
  }

  const field = "h-11 rounded-xl";
  return (
    <form onSubmit={onSubmit} className="mt-4 space-y-4 pb-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="p-name">Name</Label>
          <Input id="p-name" value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} className={field} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-kind">Type</Label>
          <Select value={draft.kind} onValueChange={(v) => set({ kind: v as Kind })}>
            <SelectTrigger id="p-kind" className={field}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="bot">Telegram bot</SelectItem>
              <SelectItem value="website">Website</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-tagline">One-line summary</Label>
        <Input id="p-tagline" value={draft.tagline} maxLength={100} onChange={(e) => set({ tagline: e.target.value })} className={field} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-description">Description</Label>
        <Textarea id="p-description" rows={3} maxLength={600} value={draft.description} onChange={(e) => set({ description: e.target.value })} className="rounded-xl" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="p-features">What it does (one per line)</Label>
        <Textarea id="p-features" rows={4} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} className="rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="p-icon">Icon</Label>
          <Select value={draft.icon} onValueChange={(v) => set({ icon: v as IconKey })}>
            <SelectTrigger id="p-icon" className={`${field} capitalize`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ICON_KEYS.map((k) => (
                <SelectItem key={k} value={k} className="capitalize">
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="p-hue">Colour</Label>
          <Select value={draft.hue} onValueChange={(v) => set({ hue: v as Hue })}>
            <SelectTrigger id="p-hue" className={`${field} capitalize`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HUES.map((h) => (
                <SelectItem key={h} value={h} className="capitalize">
                  {h}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="col-span-2 space-y-1.5 sm:col-span-1">
          <Label htmlFor="p-delivery">Setup time</Label>
          <Input id="p-delivery" value={draft.delivery} maxLength={40} onChange={(e) => set({ delivery: e.target.value })} className={field} />
        </div>
      </div>
      <ProductPhotoField value={draft.imageUrl} cloudName={settings.cloudinaryCloudName} uploadPreset={settings.cloudinaryUploadPreset} onChange={(imageUrl) => set({ imageUrl })} onBusyChange={setPhotoUploading} />
      <div className="flex flex-wrap gap-6">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={draft.popular} onCheckedChange={(popular) => set({ popular })} /> Show as popular
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={draft.active} onCheckedChange={(active) => set({ active })} /> Visible in store
        </label>
      </div>

      <fieldset className="space-y-3">
        <legend className="font-display text-lg font-bold">Plans</legend>
        {draft.plans.map((p, i) => (
          <div key={p.id} className="space-y-3 rounded-2xl border border-border p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-bold">Plan {i + 1}</p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive"
                disabled={!canRemovePlan(draft.plans)}
                onClick={() => removePlan(i)}
                aria-label={`Remove plan ${i + 1}`}
              >
                <Trash2 className="size-4" aria-hidden="true" /> Remove
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor={`plan-name-${i}`}>Plan {i + 1} name</Label>
                <Input id={`plan-name-${i}`} value={p.name} maxLength={30} onChange={(e) => setPlan(i, { name: e.target.value })} className={field} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`plan-price-${i}`}>Price per month (₹)</Label>
                <Input
                  id={`plan-price-${i}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={p.price || ""}
                  onChange={(e) => setPlan(i, { price: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                  className={field}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`plan-features-${i}`}>Included (one per line)</Label>
              <Textarea
                id={`plan-features-${i}`}
                rows={3}
                value={planFeatures[i] ?? ""}
                onChange={(e) => setPlanFeatures((prev) => prev.map((t, idx) => (idx === i ? e.target.value : t)))}
                className="rounded-xl"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Switch
                checked={p.highlight}
                onCheckedChange={(on) =>
                  setDraft((d) => ({ ...d, plans: d.plans.map((pl, idx) => ({ ...pl, highlight: on && idx === i })) }))
                }
              />
              Mark as best value
            </label>
          </div>
        ))}
        {canAddPlan(draft.plans) ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => addPlan()}>
              <Plus className="size-4" aria-hidden="true" /> Add plan
            </Button>
            <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={() => addPlan("Trial", 49)}>
              <Plus className="size-4" aria-hidden="true" /> Add trial plan
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">This product has the maximum number of plans.</p>
        )}
      </fieldset>

      <Button type="submit" variant="brand" size="xl" className="w-full" disabled={photoUploading || saving}>
        {saving ? "Saving…" : "Save product"}
      </Button>
    </form>
  );
}

function PaymentCell({ orderId, paid, note }: { orderId: string; paid: boolean; note: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [utr, setUtr] = useState("");
  const m = useMutation({
    mutationFn: () => apiClient.markOrderPaid(orderId, utr.trim()),
    onSuccess: async () => {
      toast.success("Order marked as paid");
      setOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin"] }),
        queryClient.invalidateQueries({ queryKey: ["mine", "orders"] }),
      ]);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not mark as paid"),
  });
  if (paid)
    return (
      <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-success">
        <BadgeCheck className="size-3.5" aria-hidden="true" /> Paid{note ? <span className="font-normal text-muted-foreground">· {note}</span> : null}
      </p>
    );
  if (!open)
    return (
      <div className="mt-2 flex items-center gap-2 text-xs">
        <span className="text-muted-foreground">Payment: unpaid</span>
        <Button size="sm" variant="secondary" className="h-7 rounded-full px-3" onClick={() => setOpen(true)}>
          <BadgeCheck /> Mark as paid
        </Button>
      </div>
    );
  return (
    <form
      className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        m.mutate();
      }}
    >
      <Input aria-label="UTR or payment note" placeholder="UTR / note (optional)" value={utr} maxLength={200} onChange={(e) => setUtr(e.target.value)} className="h-9 rounded-xl" />
      <Button type="submit" size="sm" variant="brand" disabled={m.isPending}>{m.isPending ? "Saving…" : "Confirm paid"}</Button>
      <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}

const BUYER_STATUS_LABEL: Record<BuyerStatus, { label: string; tone: string }> = {
  active: { label: "Active", tone: "bg-success/15 text-success" },
  expiring: { label: "Expiring soon", tone: "bg-gold/15 text-gold" },
  expired: { label: "Expired", tone: "bg-destructive/15 text-destructive" },
};

/** Customers who have paid for a plan, with filters by product, plan and expiry. */
function BuyersTab({ orders }: { orders: Order[] }) {
  const [filters, setFilters] = useState<BuyerFilters>(DEFAULT_BUYER_FILTERS);
  // Read once per mount so the list does not reshuffle while the admin is looking at it.
  const [now] = useState(() => Date.now());
  const set = (patch: Partial<BuyerFilters>) => setFilters((f) => ({ ...f, ...patch }));
  const rows = listBuyers(orders, filters, now);
  const total = paidOrders(orders).length;
  const trigger = "h-11 rounded-xl";
  const filtered = JSON.stringify(filters) !== JSON.stringify(DEFAULT_BUYER_FILTERS);

  if (!total) return <p className="text-muted-foreground">No customer has paid for a plan yet.</p>;
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          aria-label="Search buyers"
          placeholder="Search by name, email, project or Telegram"
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          className="h-11 rounded-xl pl-9"
        />
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Select value={filters.plan} onValueChange={(plan) => set({ plan })}>
          <SelectTrigger aria-label="Plan" className={trigger}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All plans</SelectItem>
            {buyerPlans(orders).map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.product} onValueChange={(product) => set({ product })}>
          <SelectTrigger aria-label="Product" className={trigger}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All products</SelectItem>
            {buyerProducts(orders).map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filters.status} onValueChange={(status) => set({ status: status as BuyerFilters["status"] })}>
          <SelectTrigger aria-label="Expiry status" className={trigger}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any expiry</SelectItem>
            <SelectItem value="expiring">Expiring in 7 days</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="active">Active</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filters.sort} onValueChange={(sort) => set({ sort: sort as BuyerSort })}>
          <SelectTrigger aria-label="Sort buyers" className={trigger}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="expiry-soonest">Expiry: soonest first</SelectItem>
            <SelectItem value="expiry-latest">Expiry: latest first</SelectItem>
            <SelectItem value="paid-newest">Paid: newest first</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <p>Showing {rows.length} of {total} paid plans</p>
        {filtered ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setFilters(DEFAULT_BUYER_FILTERS)}>Clear filters</Button>
        ) : null}
      </div>
      {rows.length ? (
        <ul className="space-y-3">
          {rows.map((o) => {
            const status = BUYER_STATUS_LABEL[buyerStatus(o, now)];
            const left = daysLeft(o, now);
            return (
              <li key={o.id} className="glass rounded-3xl p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-bold">{o.customerName || "No name"}</h2>
                    <p className="truncate text-sm text-muted-foreground">{o.customerEmail} · @{o.telegram}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${status.tone}`}>{status.label}</span>
                </div>
                <p className="mt-2 text-sm">
                  <span className="font-semibold">{o.planName}</span> plan · {o.productName} · {formatINR(o.price)}/mo
                </p>
                <p className="mt-1 truncate text-sm text-muted-foreground">Project: {o.projectName}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {o.paidAt ? `Paid ${day(o.paidAt)}` : "Paid"}
                  {o.expiresAt
                    ? ` · ${left !== null && left <= 0 ? "Expired" : "Expires"} ${day(o.expiresAt)}${left !== null && left > 0 ? ` (${left} ${left === 1 ? "day" : "days"} left)` : ""}`
                    : " · No expiry date"}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground">No buyers match these filters.</p>
      )}
    </div>
  );
}

function CustomersTab({ orders }: { orders: { userId: string; productName: string; planName: string; price: number; paymentStatus?: string; createdAt: string; id: string }[] }) {
  const { user } = useAppStore();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "customers"], queryFn: async () => (await apiClient.getCustomers()).customers });
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const role = useMutation({
    mutationFn: (v: { userId: string; admin: boolean }) => apiClient.setAdminRole(v.userId, v.admin),
    onSuccess: async () => {
      toast.success("Access updated");
      await queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update access"),
  });
  const ban = useMutation({
    mutationFn: (v: { userId: string; banned: boolean; reason: string }) => apiClient.setBan(v.userId, v.banned, v.reason),
    onSuccess: async (_d, v) => {
      toast.success(v.banned ? "Customer banned" : "Customer unbanned");
      await queryClient.invalidateQueries({ queryKey: ["admin", "customers"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not update the ban"),
  });
  const notify = useMutation({
    mutationFn: (v: { userId: string; kind: "warning" | "notice"; message: string }) =>
      apiClient.sendNotification(v.userId, v.kind, v.message),
    onSuccess: (_d, v) => toast.success(v.kind === "warning" ? "Warning sent" : "Message sent"),
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not send"),
  });
  function sendNotification(c: { id: string; name: string; email: string }, kind: "warning" | "notice") {
    const message = window.prompt(
      `${kind === "warning" ? "Warning" : "Message"} for ${c.name || c.email}.\n\nThey will see it as a popup the next time they open the site, then in their notifications:`,
      "",
    );
    if (!message?.trim()) return;
    notify.mutate({ userId: c.id, kind, message: message.trim() });
  }
  function toggleBan(c: { id: string; name: string; email: string; banned: boolean }) {
    if (c.banned) {
      ban.mutate({ userId: c.id, banned: false, reason: "" });
      return;
    }
    const reason = window.prompt(`Ban ${c.name || c.email}? They will not be able to sign in.\n\nReason (the customer will see this, optional):`, "");
    if (reason === null) return;
    ban.mutate({ userId: c.id, banned: true, reason: reason.trim() });
  }
  const term = search.trim().toLowerCase();
  const rows = (q.data ?? []).filter((c) => !term || c.name.toLowerCase().includes(term) || c.email.toLowerCase().includes(term));
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input aria-label="Search customers" placeholder="Search by name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="h-11 rounded-xl pl-9" />
      </div>
      {q.isLoading ? <p className="text-muted-foreground">Loading customers…</p> : null}
      {q.isError ? <p className="text-destructive">Could not load customers.</p> : null}
      {q.data && !rows.length ? <p className="text-muted-foreground">No customers found.</p> : null}
      <ul className="space-y-3">
        {rows.map((c) => {
          const theirs = orders.filter((o) => o.userId === c.id);
          return (
            <li key={c.id} className="glass rounded-3xl p-4">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <button type="button" className="min-w-0 text-left" onClick={() => setOpenId(openId === c.id ? null : c.id)} aria-expanded={openId === c.id}>
                  <h2 className="flex items-center gap-2 truncate font-bold">
                    <span className="truncate">{c.name || "No name"}</span>
                    {c.isAdmin ? <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold text-primary">Admin</span> : null}
                    {c.banned ? <span className="shrink-0 rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-bold text-destructive">Banned</span> : null}
                  </h2>
                  <p className="truncate text-sm text-muted-foreground">{c.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Joined {day(c.joinedAt)} · {c.orderCount} orders · {formatINR(c.totalPaid)} paid
                    {c.lastOrderAt ? ` · last order ${day(c.lastOrderAt)}` : ""}
                  </p>
                  {c.banned && c.banReason ? <p className="mt-1 truncate text-xs text-destructive">Ban reason: {c.banReason}</p> : null}
                </button>
                {c.id !== user?.id ? (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" className="rounded-xl" disabled={role.isPending} onClick={() => role.mutate({ userId: c.id, admin: !c.isAdmin })}>
                      <ShieldCheck /> {c.isAdmin ? "Remove admin" : "Make admin"}
                    </Button>
                    <Button size="sm" variant="secondary" className="rounded-xl" disabled={notify.isPending} onClick={() => sendNotification(c, "warning")}>
                      <TriangleAlert /> Warn
                    </Button>
                    <Button size="sm" variant="secondary" className="rounded-xl" disabled={notify.isPending} onClick={() => sendNotification(c, "notice")}>
                      <Bell /> Message
                    </Button>
                    <Button size="sm" variant={c.banned ? "secondary" : "destructive"} className="rounded-xl" disabled={ban.isPending} onClick={() => toggleBan(c)}>
                      <Ban /> {c.banned ? "Unban" : "Ban"}
                    </Button>
                  </div>
                ) : null}
              </div>
              {openId === c.id ? (
                <ul className="mt-3 space-y-1 border-t border-border pt-3 text-sm">
                  {theirs.length ? (
                    theirs.map((o) => (
                      <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                        <span className="truncate">{o.productName} · {o.planName} · {day(o.createdAt)}</span>
                        <span className={o.paymentStatus === "paid" ? "text-success" : "text-muted-foreground"}>
                          {formatINR(o.price)} {o.paymentStatus === "paid" ? "paid" : "unpaid"}
                        </span>
                      </li>
                    ))
                  ) : (
                    <li className="text-muted-foreground">No orders yet.</li>
                  )}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ThemeForm() {
  const { settings, updateSettings } = useAppStore();
  const router = useRouter();
  const [mode, setMode] = useState(settings.themeMode);
  const [fixed, setFixed] = useState(settings.themeFixed);
  const today = dailyTheme(Date.now());
  async function save() {
    if (!await updateSettings({ themeMode: mode, themeFixed: fixed })) return;
    await router.invalidate();
    toast.success(mode === "auto" ? "Daily theme switched on" : `Theme fixed to ${fixed}`);
  }
  return (
    <section className="glass space-y-4 rounded-3xl p-5">
      <h2 className="font-display text-lg font-bold">Theme & logo</h2>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant={mode === "auto" ? "brand" : "secondary"} onClick={() => setMode("auto")}>Auto (changes daily)</Button>
        <Button type="button" variant={mode === "fixed" ? "brand" : "secondary"} onClick={() => setMode("fixed")}>Manual (one theme)</Button>
      </div>
      {mode === "auto" ? (
        <p className="text-sm text-muted-foreground">A new theme and logo every day at midnight (India time). Today: <span className="font-semibold capitalize">{today}</span>.</p>
      ) : (
        <div className="grid grid-cols-5 gap-2">
          {THEME_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setFixed(id)}
              aria-pressed={fixed === id}
              className={`grid place-items-center gap-1 rounded-2xl border p-2 text-[11px] font-semibold capitalize ${fixed === id ? "border-primary bg-primary/10" : "border-border"}`}
            >
              <img src={THEME_LOGOS[id].url} alt="" width={40} height={40} className="size-10 object-contain" />
              {id}
            </button>
          ))}
        </div>
      )}
      <Button type="button" variant="brand" onClick={() => void save()}>Save theme</Button>
    </section>
  );
}

function CloudinaryForm() {
  const { settings, updateSettings } = useAppStore();
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void updateSettings({
      cloudinaryCloudName: String(f.get("cloudName") ?? "").trim().slice(0, 80),
      cloudinaryUploadPreset: String(f.get("uploadPreset") ?? "").trim().slice(0, 80),
    }).then((saved) => { if (saved) toast.success("Cloudinary details saved"); });
  }
  return (
    <form onSubmit={onSubmit} className="glass space-y-4 rounded-3xl p-5">
      <h2 className="font-display text-lg font-bold">Product photo uploads (Cloudinary)</h2>
      <p className="text-sm text-muted-foreground">From your Cloudinary account: the cloud name, and an <b>unsigned</b> upload preset (Settings → Upload → Upload presets).</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cloudName">Cloud name</Label>
          <Input id="cloudName" name="cloudName" defaultValue={settings.cloudinaryCloudName} className="h-11 rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="uploadPreset">Unsigned upload preset</Label>
          <Input id="uploadPreset" name="uploadPreset" defaultValue={settings.cloudinaryUploadPreset} className="h-11 rounded-xl" />
        </div>
      </div>
      <Button type="submit" variant="brand">Save Cloudinary details</Button>
    </form>
  );
}

