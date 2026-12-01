import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, Send } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAppStore } from "@/lib/app-store";

export const Route = createFileRoute("/custom-order")({
  head: () => ({
    meta: [
      { title: "Custom order — get a bot or website built | ApnaTech" },
      {
        name: "description",
        content: "Need a Telegram bot or website that isn't listed? Send the details and we'll build and run it for you.",
      },
      { property: "og:title", content: "Custom order — get a bot or website built | ApnaTech" },
      { property: "og:description", content: "Send your idea and we'll build, deploy and host it for you on a plan." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CustomOrderPage,
});

const TYPES = ["Telegram bot", "Website", "Something else"];
const BUDGETS = ["Under ₹500 / month", "₹500 – ₹1,000 / month", "₹1,000 – ₹2,500 / month", "Above ₹2,500 / month", "Not sure yet"];

const schema = z.object({
  type: z.string().min(1),
  budget: z.string().min(1),
  title: z.string().trim().min(3, "Give your idea a short title").max(100),
  details: z.string().trim().min(20, "Please describe what you need in a little more detail").max(2000),
  customerName: z.string().trim().min(2, "Please enter your name").max(60),
  customerEmail: z.string().trim().email("Please enter a valid email").max(120),
  telegram: z.string().trim().min(3, "Please enter your Telegram username").max(40),
});

function CustomOrderPage() {
  const { user, submitRequest } = useAppStore();
  const [type, setType] = useState(TYPES[0] ?? "");
  const [budget, setBudget] = useState(BUDGETS[4] ?? "");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) {
      toast("Please login or create an account to send your request");
      void navigate({ to: "/login" });
      return;
    }
    const form = new FormData(e.currentTarget);
    const parsed = schema.safeParse({
      type,
      budget,
      title: String(form.get("title") ?? ""),
      details: String(form.get("details") ?? ""),
      customerName: String(form.get("customerName") ?? ""),
      customerEmail: String(form.get("customerEmail") ?? ""),
      telegram: String(form.get("telegram") ?? "").replace(/^@/, ""),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form");
      return;
    }
    setSaving(true);
    const ok = await submitRequest({
      type: parsed.data.type,
      title: parsed.data.title,
      details: parsed.data.details,
      budget: parsed.data.budget,
      telegram: parsed.data.telegram,
    });
    setSaving(false);
    if (!ok) return;
    setError("");
    setSent(true);
  }

  if (sent) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="fade-up glass rounded-3xl p-8 shadow-glow">
          <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden="true" />
          <h1 className="mt-4 text-2xl font-bold">Request received</h1>
          <p className="mt-2 text-muted-foreground">
            We&apos;ll review your idea and message you on Telegram with a plan and price.
          </p>
          <div className="mt-6 grid gap-3">
            <Button asChild variant="brand" size="xl">
              <Link to={user ? "/dashboard" : "/store"}>{user ? "View my requests" : "Browse the store"}</Link>
            </Button>
            <Button variant="ghost" onClick={() => setSent(false)}>
              Send another request
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 md:pt-12">
      <div className="fade-up">
        <h1 className="text-3xl font-extrabold sm:text-5xl">
          Build it <span className="text-gradient">your way</span>
        </h1>
        <p className="mt-2 text-muted-foreground">
          Can&apos;t find the bot or website you need? Describe it here. We&apos;ll build it and run it for you on a plan.
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="glass mt-6 space-y-5 rounded-3xl p-5 sm:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="type">What do you need?</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger id="type" className="h-12 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="budget">Monthly budget</Label>
            <Select value={budget} onValueChange={setBudget}>
              <SelectTrigger id="budget" className="h-12 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BUDGETS.map((b) => (
                  <SelectItem key={b} value={b}>
                    {b}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="title">Short title</Label>
          <Input id="title" name="title" maxLength={100} placeholder="e.g. Appointment booking bot for my clinic" className="h-12 rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="details">Details</Label>
          <Textarea
            id="details"
            name="details"
            rows={6}
            maxLength={2000}
            placeholder="What should it do? Who will use it? Any example you like?"
            className="rounded-xl"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="customerName">Your name</Label>
            <Input id="customerName" name="customerName" defaultValue={user?.name ?? ""} autoComplete="name" className="h-12 rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="customerEmail">Email</Label>
            <Input id="customerEmail" name="customerEmail" type="email" defaultValue={user?.email ?? ""} autoComplete="email" className="h-12 rounded-xl" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="telegram">Telegram username</Label>
          <Input id="telegram" name="telegram" maxLength={40} placeholder="@username" className="h-12 rounded-xl" />
        </div>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="brand" size="xl" className="w-full" disabled={saving}>
          <Send /> Submit request
        </Button>
      </form>
    </div>
  );
}
