import { useState, type FormEvent } from "react";
import { Bot, CheckCircle2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/lib/app-store";
import { isBotToken, type Order } from "@/lib/catalog";

/** Customer step: paste the BotFather token for this order. The full token is never shown back. */
export function BotConnect({ order }: { order: Order }) {
  const { connectBot } = useAppStore();
  const [editing, setEditing] = useState(!order.botTokenHint);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fieldId = `token-${order.id}`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const token = String(new FormData(formEl).get("token") ?? "").trim();
    if (!isBotToken(token)) {
      setError("That doesn't look like a BotFather token. It looks like 123456789:ABCdef…");
      return;
    }
    setError("");
    setBusy(true);
    const hint = await connectBot(order.id, token);
    setBusy(false);
    if (hint) {
      formEl.reset();
      setEditing(false);
    }
  }

  if (!editing && order.botTokenHint) {
    return (
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-success/10 px-3 py-2.5">
        <CheckCircle2 className="size-5 shrink-0 text-success" aria-hidden="true" />
        <p className="min-w-0 text-sm">
          <span className="font-semibold">Bot connected</span>{" "}
          <span className="truncate font-mono text-xs text-muted-foreground">{order.botTokenHint}</span>
        </p>
        <Button type="button" variant="ghost" size="sm" className="shrink-0 rounded-full" onClick={() => setEditing(true)}>
          Change
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="swap-in mt-4 space-y-3 rounded-2xl border border-border bg-secondary/40 p-4" noValidate>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
          <Bot className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="font-bold">Connect your bot</h3>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-xs text-muted-foreground">
            <li>Open @BotFather in Telegram and send /newbot.</li>
            <li>Choose a name and username for your bot.</li>
            <li>Copy the token BotFather sends and paste it below.</li>
          </ol>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={fieldId}>Bot token</Label>
        <Input
          id={fieldId}
          name="token"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="123456789:ABCdef…"
          className="h-11 rounded-xl font-mono"
        />
      </div>
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
        Saved securely. Only our team can use it to set up your bot, and it is never shown again here.
      </p>
      <div className="flex gap-2">
        <Button type="submit" variant="brand" className="rounded-full" disabled={busy}>
          Save token
        </Button>
        {order.botTokenHint ? (
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}
