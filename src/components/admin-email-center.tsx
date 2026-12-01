import { useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarClock, Mail, Send, Users } from "lucide-react";
import { toast } from "sonner";

import { apiClient, type AdminEmailResult, type EmailAudience, type EmailTemplateId } from "@/lib/api-client";
import { formatINR } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

const day = (value: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(value));

export function AdminEmailCenter() {
  const [template, setTemplate] = useState<EmailTemplateId>("plan_expiry");
  const [audience, setAudience] = useState<EmailAudience>("one");
  const [userId, setUserId] = useState("");
  const [days, setDays] = useState(7);
  const [subject, setSubject] = useState("Important update from ApnaTech");
  const [message, setMessage] = useState("");
  const [lastResult, setLastResult] = useState<AdminEmailResult | null>(null);

  const customers = useQuery({
    queryKey: ["admin", "customers"],
    queryFn: async () => (await apiClient.getCustomers()).customers,
  });
  const expiring = useQuery({
    queryKey: ["admin", "emails", "expiring", days],
    queryFn: async () => (await apiClient.getExpiringSubscriptions(days)).subscriptions,
    enabled: audience === "expiring",
  });

  const send = useMutation({
    mutationFn: () =>
      apiClient.sendAdminEmail({
        template,
        audience,
        ...(audience === "one" ? { userId } : {}),
        ...(audience === "expiring" ? { days } : {}),
        ...(template === "announcement" ? { subject: subject.trim(), message: message.trim() } : {}),
      }),
    onSuccess: (result) => {
      setLastResult(result);
      if (result.sent) toast.success(`${result.sent} email${result.sent === 1 ? "" : "s"} sent`);
      if (result.failed) toast.error(`${result.failed} email${result.failed === 1 ? "" : "s"} could not be sent`);
      if (!result.sent && !result.failed) toast.message("No matching recipients found");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not send email"),
  });

  const subscriptions = expiring.data ?? [];
  const expiringRecipients = template === "plan_expiry" ? subscriptions.length : new Set(subscriptions.map((item) => item.userId)).size;
  const recipientCount = audience === "all" ? (customers.data ?? []).length : audience === "expiring" ? expiringRecipients : userId ? 1 : 0;
  const missingAnnouncement = template === "announcement" && (!subject.trim() || !message.trim());
  const disabled = send.isPending || !recipientCount || missingAnnouncement || (audience === "expiring" && expiring.isLoading);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (audience !== "one") {
      const qualifier = template === "plan_expiry" && audience === "all" ? "up to " : "";
      if (!window.confirm(`Send this email to ${qualifier}${recipientCount} recipient${recipientCount === 1 ? "" : "s"}?`)) return;
    }
    setLastResult(null);
    send.mutate();
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
      <form onSubmit={submit} className="glass space-y-5 rounded-3xl p-5">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Mail className="size-5 text-primary" /> Customer emails</h2>
          <p className="mt-1 text-sm text-muted-foreground">Use your existing Brevo setup to email one customer or a selected group.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Email template</Label>
            <Select value={template} onValueChange={(value) => setTemplate(value as EmailTemplateId)}>
              <SelectTrigger className="h-11 rounded-xl" aria-label="Email template"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="plan_expiry">Plan expiry reminder</SelectItem>
                <SelectItem value="announcement">Announcement</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Recipients</Label>
            <Select value={audience} onValueChange={(value) => setAudience(value as EmailAudience)}>
              <SelectTrigger className="h-11 rounded-xl" aria-label="Email recipients"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="one">One user</SelectItem>
                <SelectItem value="all">All users</SelectItem>
                <SelectItem value="expiring">Expiring plans</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {audience === "one" ? (
          <div className="space-y-1.5">
            <Label>Customer</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger className="h-11 rounded-xl" aria-label="Customer email recipient">
                <SelectValue placeholder={customers.isLoading ? "Loading customers…" : "Choose a customer"} />
              </SelectTrigger>
              <SelectContent>
                {(customers.data ?? []).map((customer) => (
                  <SelectItem key={customer.id} value={customer.id}>{customer.name || "No name"} · {customer.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {customers.isError ? <p className="text-sm text-destructive">Could not load customers.</p> : null}
          </div>
        ) : null}

        {audience === "expiring" ? (
          <div className="space-y-1.5">
            <Label htmlFor="expiry-days">Plans expiring within</Label>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <Input id="expiry-days" type="number" min={1} max={90} step={1} value={days} onChange={(event) => setDays(Number(event.target.value))} className="h-11 rounded-xl" />
              <span className="text-sm text-muted-foreground">days</span>
            </div>
          </div>
        ) : null}

        {template === "announcement" ? (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="email-subject">Subject</Label>
              <Input id="email-subject" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={160} required className="h-11 rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email-message">Message</Label>
              <Textarea id="email-message" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={5000} rows={7} required placeholder="Write the update for your customers…" className="rounded-xl" />
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
            The email automatically includes each customer’s product, plan, price and expiry date. Customers without a paid plan are skipped.
          </div>
        )}

        <Button type="submit" variant="brand" size="lg" className="w-full" disabled={disabled}>
          <Send /> {send.isPending ? "Sending…" : `Send email${recipientCount > 1 ? ` to ${recipientCount} recipients` : ""}`}
        </Button>
        {lastResult ? (
          <div className="rounded-2xl border border-border p-4 text-sm" role="status">
            <p><span className="font-semibold text-success">{lastResult.sent} sent</span> · <span className={lastResult.failed ? "font-semibold text-destructive" : ""}>{lastResult.failed} failed</span></p>
            {lastResult.failures.length ? (
              <ul className="mt-2 space-y-1 text-xs text-destructive">
                {lastResult.failures.map((failure, index) => <li key={`${failure.email}-${index}`} className="break-words">{failure.email}: {failure.error}</li>)}
              </ul>
            ) : null}
          </div>
        ) : null}
      </form>

      <section className="glass rounded-3xl p-5">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><CalendarClock className="size-5 text-primary" /> Recipient preview</h2>
        {audience === "one" ? (
          <p className="mt-3 text-sm text-muted-foreground">Choose one customer. For an expiry reminder, their nearest paid plan is selected automatically.</p>
        ) : null}
        {audience === "all" ? (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-muted/40 p-4">
            <Users className="size-6 text-primary" />
            <div><p className="font-semibold">{customers.data?.length ?? 0} registered users</p><p className="text-sm text-muted-foreground">Each person receives a separate email; addresses are never shared.</p></div>
          </div>
        ) : null}
        {audience === "expiring" ? (
          <div className="mt-4">
            {expiring.isLoading ? <p className="text-sm text-muted-foreground">Checking plan dates…</p> : null}
            {expiring.isError ? <p className="text-sm text-destructive">Could not load expiring plans.</p> : null}
            {expiring.data && !subscriptions.length ? <p className="text-sm text-muted-foreground">No paid plans expire in this period.</p> : null}
            <ul className="space-y-2">
              {subscriptions.slice(0, 20).map((item) => (
                <li key={item.orderId} className="rounded-2xl border border-border p-3 text-sm">
                  <p className="truncate font-semibold">{item.name || item.email}</p>
                  <p className="truncate text-muted-foreground">{item.productName} · {item.planName} · {formatINR(item.price)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Expires {day(item.expiresAt)}</p>
                </li>
              ))}
            </ul>
            {subscriptions.length > 20 ? <p className="mt-3 text-xs text-muted-foreground">Showing 20 of {subscriptions.length} matching plans.</p> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
