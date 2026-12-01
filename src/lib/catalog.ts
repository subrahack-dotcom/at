export type Kind = "bot" | "website";

export const HUES = ["cyan", "violet", "gold", "rose", "emerald"] as const;
export type Hue = (typeof HUES)[number];

export const ICON_KEYS = [
  "bot",
  "shop",
  "globe",
  "shield",
  "megaphone",
  "card",
  "chat",
  "trophy",
  "briefcase",
  "utensils",
  "palette",
  "sparkles",
] as const;
export type IconKey = (typeof ICON_KEYS)[number];

export interface Plan {
  id: string;
  name: string;
  /** Price per month in rupees */
  price: number;
  features: string[];
  highlight: boolean;
}

export interface Product {
  id: string;
  slug: string;
  kind: Kind;
  name: string;
  tagline: string;
  description: string;
  icon: IconKey;
  hue: Hue;
  features: string[];
  plans: Plan[];
  delivery: string;
  popular: boolean;
  active: boolean;
  /** Photo URL (Cloudinary or pasted); empty shows the icon instead. */
  imageUrl: string;
}

export const ORDER_STATUSES = ["Pending", "Setting up", "Live", "Cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface Order {
  id: string;
  userId: string;
  productId: string;
  productName: string;
  planName: string;
  price: number;
  projectName: string;
  telegram: string;
  customerName: string;
  customerEmail: string;
  status: OrderStatus;
  /** Masked bot token (e.g. 123456:…abcd) once the customer has connected their bot. */
  botTokenHint: string | null;
  paymentStatus?: "paid" | "unpaid";
  paymentNote?: string;
  /** When the order was paid, and when the paid month ends. */
  paidAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export const REQUEST_STATUSES = ["New", "Reviewing", "Quoted", "Closed"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface CustomRequest {
  id: string;
  type: string;
  title: string;
  details: string;
  budget: string;
  telegram: string;
  customerName: string;
  customerEmail: string;
  status: RequestStatus;
  createdAt: string;
}

export interface SiteSettings {
  brandName: string;
  announcement: string;
  heroTitle: string;
  heroHighlight: string;
  heroSubtitle: string;
  supportTelegram: string;
  /** "auto" rotates daily; "fixed" always shows themeFixed. */
  themeMode: "auto" | "fixed";
  themeFixed: string;
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
}

/** Home headline copy used when the server has none saved yet. */
export const DEFAULT_HERO = {
  heroTitle: "Telegram bots & websites,",
  heroHighlight: "ready to launch.",
  heroSubtitle:
    "Pick a ready-made bot or website, choose a low-price plan and relax. We deploy it, host it and keep it running for you.",
} as const;

/** Keeps the home hero never blank: empty server copy falls back to DEFAULT_HERO. */
export const withHeroDefaults = (settings: SiteSettings | null): SiteSettings => {
  const base = settings ?? { brandName: "ApnaTech", announcement: "", supportTelegram: "", themeMode: "auto" as const, themeFixed: "blue", cloudinaryCloudName: "", cloudinaryUploadPreset: "", ...DEFAULT_HERO };
  const pick = (value: string, fallback: string) => (value && value.trim() ? value : fallback);
  return {
    ...base,
    heroTitle: pick(base.heroTitle, DEFAULT_HERO.heroTitle),
    heroHighlight: pick(base.heroHighlight, DEFAULT_HERO.heroHighlight),
    heroSubtitle: pick(base.heroSubtitle, DEFAULT_HERO.heroSubtitle),
  };
};

export interface User {
  id: string;
  name: string;
  email: string;
}

/** Cloudinary delivery URL with automatic format/quality and a width cap. */
export const optimizedImage = (url: string, width: number) =>
  url.includes("res.cloudinary.com") && url.includes("/upload/")
    ? url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${width}/`)
    : url;

export const formatINR = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const lowestPrice = (p: Product) =>
  p.plans.length ? Math.min(...p.plans.map((pl) => pl.price)) : 0;

/** BotFather token shape: numeric bot id, colon, 30–50 url-safe characters. Checked again in the database. */
export const BOT_TOKEN_PATTERN = /^[0-9]{5,15}:[A-Za-z0-9_-]{30,50}$/;
export const isBotToken = (t: string) => BOT_TOKEN_PATTERN.test(t.trim());

/** A product keeps between MIN_PLANS and MAX_PLANS plans; the admin adds or removes them. */
export const MIN_PLANS = 1;
export const MAX_PLANS = 6;

export const newPlan = (productId: string, name = "New plan", price = 99): Plan => ({
  id: `${productId}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
  name,
  price,
  features: ["Deployment by us", "Hosting included"],
  highlight: false,
});

export const canAddPlan = (plans: Plan[]) => plans.length < MAX_PLANS;
export const canRemovePlan = (plans: Plan[]) => plans.length > MIN_PLANS;

/** Why a plan list cannot be saved, or null when it is fine. Orders find a plan by name, so names must differ. */
export const planListError = (plans: Plan[]): string | null => {
  if (plans.length < MIN_PLANS) return "Add at least one plan";
  if (plans.length > MAX_PLANS) return `A product can have at most ${MAX_PLANS} plans`;
  if (plans.some((p) => !p.name.trim() || !(p.price > 0))) return "Every plan needs a name and a price above 0";
  const names = plans.map((p) => p.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return "Each plan needs a different name";
  return null;
};
