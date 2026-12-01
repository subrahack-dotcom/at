import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/lib/app-store";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "Reset password | ApnaTech" },
      { name: "description", content: "Get a 6-digit code by email to choose a new ApnaTech password." },
      { property: "og:title", content: "Reset password | ApnaTech" },
      { property: "og:description", content: "Get a 6-digit code by email to choose a new ApnaTech password." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { requestPasswordReset, resetPassword, resendPasswordReset } = useAppStore();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [verificationId, setVerificationId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setError("");
    const value = email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(value)) return setError("Please enter a valid email");
    setBusy(true);
    const r = await requestPasswordReset(value);
    setBusy(false);
    if (r.error || !r.verificationId) return setError(r.error ?? "Could not send the code");
    setVerificationId(r.verificationId);
    toast.success("If the account exists, a code has been sent");
  }

  async function resend() {
    if (!verificationId) return;
    setError("");
    setBusy(true);
    const err = await resendPasswordReset(verificationId);
    setBusy(false);
    if (err) return setError(err);
    toast.success("A new code was sent");
  }

  async function reset() {
    if (!verificationId) return;
    setError("");
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from your email");
    if (password.length < 8 || password.length > 72) return setError("New password needs 8–72 characters");
    setBusy(true);
    const err = await resetPassword(verificationId, code, password);
    setBusy(false);
    if (err) return setError(err);
    toast.success("Password updated. Please log in.");
    void navigate({ to: "/login", replace: true });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void (verificationId ? reset() : send());
  }

  const sent = verificationId !== null;
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-10 sm:py-16">
      <div className="fade-up glass rounded-3xl p-6 shadow-glow sm:p-8">
        <LogoMark className="size-12" />
        <h1 className="mt-5 text-2xl font-bold">{sent ? "Choose a new password" : "Forgot your password?"}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {sent
            ? `If ${email} has an account, we sent a 6-digit code. Enter it with your new password.`
            : "Enter your account email and we'll send you a 6-digit code."}
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {sent ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="reset-code">Code</Label>
                <Input
                  id="reset-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="123456"
                  className="h-12 rounded-xl text-center text-lg tracking-[0.4em]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-password">New password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  className="h-12 rounded-xl"
                />
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email</Label>
              <Input
                id="reset-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                inputMode="email"
                className="h-12 rounded-xl"
              />
            </div>
          )}
          {error ? <p role="alert" className="text-sm font-medium text-destructive">{error}</p> : null}
          <Button type="submit" variant="brand" size="xl" className="w-full" disabled={busy}>
            {sent ? "Save new password" : "Send code"}
          </Button>
        </form>
        <div className="mt-5 flex flex-col items-center gap-3 text-sm">
          {sent ? (
            <button type="button" onClick={() => void resend()} disabled={busy} className="font-semibold text-primary disabled:opacity-60">
              {busy ? "Sending…" : "Resend code"}
            </button>
          ) : null}
          <Link to="/login" className="text-muted-foreground underline-offset-4 hover:underline">Back to login</Link>
        </div>
      </div>
    </div>
  );
}
