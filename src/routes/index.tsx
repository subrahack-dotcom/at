import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  ClipboardList,
  Globe,
  Headset,
  MousePointerClick,
  RefreshCw,
  Rocket,
  Server,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";

import { HeroPhone } from "@/components/hero-phone";
import { ProductCard } from "@/components/product-card";
import { Reveal } from "@/components/reveal";
import { SwipeItem, SwipeRow } from "@/components/swipe-row";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/lib/app-store";
import { formatINR, lowestPrice } from "@/lib/catalog";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "ApnaTech — Telegram bots & websites, fully managed" },
      {
        name: "description",
        content:
          "Choose a ready-made Telegram bot or website, pick a low-price plan and go live. Deployment, hosting and updates are handled for you.",
      },
      { property: "og:title", content: "ApnaTech — Telegram bots & websites, fully managed" },
      {
        property: "og:description",
        content: "Ready-made Telegram bots and websites on low-price plans. We deploy, host and maintain everything.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  { icon: MousePointerClick, title: "Choose", text: "Pick a bot or website from the store." },
  { icon: Wallet, title: "Pick a plan", text: "Select the monthly plan that fits you." },
  { icon: Rocket, title: "We set it up", text: "We deploy and host it with your name and details." },
  { icon: Sparkles, title: "You go live", text: "Start using it. We keep it running and updated." },
];

const MANAGED = [
  { icon: Rocket, title: "Deployment", text: "No setup on your side. We launch it for you." },
  { icon: Server, title: "Hosting", text: "Server and hosting are part of every plan." },
  { icon: RefreshCw, title: "Updates", text: "Fixes and improvements without extra work." },
  { icon: Headset, title: "Support", text: "Message us on Telegram whenever you need help." },
];

const FAQS = [
  {
    q: "Do I get the source code?",
    a: "No. Every plan is a managed service: we deploy, host and maintain the bot or website for you, so you never have to touch code or servers.",
  },
  {
    q: "What does a plan include?",
    a: "Setup with your name and details, hosting, updates and support for as long as the plan is active.",
  },
  {
    q: "What if the bot or website I need is not listed?",
    a: "Send a custom order with the details. We review it and reply with a plan and price.",
  },
  {
    q: "How do I pay?",
    a: "After you place an order we contact you on Telegram with payment details and start the setup.",
  },
];

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-2 text-2xl font-bold sm:text-4xl">{title}</h2>
      {text ? <p className="mt-3 text-muted-foreground">{text}</p> : null}
    </div>
  );
}

function Index() {
  const { products, settings } = useAppStore();
  const live = products.filter((p) => p.active);
  const popular = live.filter((p) => p.popular).slice(0, 6);
  const featured = popular.length ? popular : live.slice(0, 6);
  const fromPrice = (kind: "bot" | "website") => {
    const prices = live.filter((p) => p.kind === kind).map(lowestPrice);
    return prices.length ? formatINR(Math.min(...prices)) : null;
  };
  const glance = live.length
    ? [
        { value: String(live.length), label: "Ready to launch" },
        { value: formatINR(Math.min(...live.map(lowestPrice))), label: "Plans from, per month" },
        { value: "0", label: "Coding needed" },
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl px-4">
      {/* Hero */}
      <section className="grid items-center gap-6 pt-8 pb-12 md:grid-cols-2 md:gap-10 md:pt-16 md:pb-20">
        <div className="fade-up text-center md:text-left">
          <span className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold">
            <ShieldCheck className="size-4 text-success" aria-hidden="true" />
            Fully managed · No coding needed
          </span>
          <h1 className="mt-5 text-4xl leading-[1.08] font-extrabold sm:text-5xl lg:text-6xl">
            {settings.heroTitle} <span className="text-gradient">{settings.heroHighlight}</span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-base text-muted-foreground md:mx-0 md:text-lg">
            {settings.heroSubtitle}
          </p>
          <div className="mt-7 grid gap-3 sm:flex sm:justify-center md:justify-start">
            <Button asChild variant="brand" size="xl" className="rounded-full">
              <Link to="/store">
                Browse the store <ArrowRight />
              </Link>
            </Button>
            <Button asChild variant="outline" size="xl" className="rounded-full bg-transparent">
              <Link to="/custom-order">
                <ClipboardList /> Request a custom build
              </Link>
            </Button>
          </div>
        </div>
        <HeroPhone />
      </section>

      {/* At a glance */}
      {glance.length ? (
        <Reveal>
          <dl className="glass mb-4 grid grid-cols-3 divide-x divide-border rounded-3xl py-4 text-center">
            {glance.map((g) => (
              <div key={g.label} className="flex flex-col-reverse px-2">
                <dt className="mt-0.5 text-[11px] leading-tight text-muted-foreground sm:text-sm">{g.label}</dt>
                <dd className="text-gradient font-display text-2xl font-extrabold sm:text-3xl">{g.value}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      ) : null}

      {/* Categories */}
      <section className="grid gap-4 sm:grid-cols-2">
        {(
          [
            { kind: "bot", icon: Bot, title: "Telegram bots", text: "Shops, groups, channels, support and more." },
            { kind: "website", icon: Globe, title: "Websites", text: "Business sites, stores, portfolios and more." },
          ] as const
        ).map((c, i) => (
          <Reveal key={c.kind} delay={i * 100}>
            <Link
              to="/store"
              search={{ type: c.kind }}
              className="group glass relative flex items-center gap-4 overflow-hidden rounded-3xl p-5 transition-transform duration-300 ease-out hover:-translate-y-1 active:scale-[0.98] sm:p-6"
            >
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand text-primary-foreground shadow-glow">
                <c.icon className="size-7" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-xl font-bold">{c.title}</span>
                <span className="block text-sm text-muted-foreground">{c.text}</span>
                {fromPrice(c.kind) ? (
                  <span className="mt-1 block text-sm font-semibold text-gold">From {fromPrice(c.kind)}/month</span>
                ) : null}
              </span>
              <ArrowRight className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary" aria-hidden="true" />
            </Link>
          </Reveal>
        ))}
      </section>

      {/* Popular */}
      <section className="cv-auto pt-16 md:pt-24">
        <SectionTitle eyebrow="Popular" title="Ready to launch today" text="Our most picked bots and websites." />
        <Reveal className="mt-7">
          <SwipeRow>
            {featured.map((p) => (
              <SwipeItem key={p.id}>
                <ProductCard product={p} />
              </SwipeItem>
            ))}
          </SwipeRow>
        </Reveal>
        <div className="mt-6 text-center">
          <Button asChild variant="ghost" className="rounded-full text-primary">
            <Link to="/store">
              See everything <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* How it works */}
      <section className="cv-auto pt-16 md:pt-24">
        <SectionTitle eyebrow="How it works" title="Live in four simple steps" />
        <Reveal className="mt-8 sm:hidden">
          <ol className="glass rounded-3xl p-5">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative grid grid-cols-[auto_minmax(0,1fr)] gap-4 pb-6 last:pb-0">
                {i < STEPS.length - 1 ? (
                  <span aria-hidden="true" className="absolute top-12 bottom-1 left-[1.375rem] w-px bg-input" />
                ) : null}
                <span className="grid size-11 place-items-center rounded-2xl bg-brand text-primary-foreground">
                  <s.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-primary">Step {i + 1}</p>
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="mt-0.5 text-sm text-muted-foreground">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </Reveal>
        <ol className="mt-8 hidden gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 80}>
              <li className="glass h-full rounded-3xl p-5">
                <div className="flex items-center justify-between">
                  <span className="grid size-11 place-items-center rounded-2xl bg-secondary text-primary">
                    <s.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-gradient font-display text-3xl font-extrabold">0{i + 1}</span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* Managed */}
      <section className="cv-auto pt-16 md:pt-24">
        <SectionTitle
          eyebrow="Every plan includes"
          title="We handle everything"
          text="You don't get a file to figure out. You get a working bot or website that we look after."
        />
        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {MANAGED.map((m, i) => (
            <Reveal key={m.title} delay={i * 80}>
              <div className="glass h-full rounded-3xl p-4 sm:p-5">
                <m.icon className="size-6 text-primary" aria-hidden="true" />
                <h3 className="mt-3 font-bold">{m.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{m.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Custom order */}
      <section className="cv-auto pt-16 md:pt-24">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] bg-brand p-7 text-primary-foreground shadow-glow sm:p-12">
            <span aria-hidden="true" className="orb glow-soft absolute -top-16 -right-16 size-64 rounded-full" />
            <h2 className="relative max-w-lg text-2xl font-extrabold sm:text-4xl">Need something that isn&apos;t listed?</h2>
            <p className="relative mt-3 max-w-md text-sm font-medium opacity-90 sm:text-base">
              Tell us what kind of bot or website you want. We&apos;ll build it and run it for you on a plan.
            </p>
            <Button asChild size="xl" className="relative mt-6 rounded-full bg-background text-foreground hover:bg-background/90">
              <Link to="/custom-order">
                Submit a custom order <ArrowRight />
              </Link>
            </Button>
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section className="cv-auto mx-auto max-w-2xl pt-16 md:pt-24">
        <SectionTitle eyebrow="Questions" title="Good to know" />
        <Accordion type="single" collapsible className="glass mt-8 rounded-3xl px-5">
          {FAQS.map((f) => (
            <AccordionItem key={f.q} value={f.q} className="last:border-b-0">
              <AccordionTrigger className="text-left text-base font-semibold">{f.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}
