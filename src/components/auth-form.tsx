import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { z } from "zod";

import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppStore } from "@/lib/app-store";

const email = z.string().trim().email("Please enter a valid email").max(120);
const password = z.string().min(8, "Password needs at least 8 characters").max(72);
const registerSchema = z.object({ name: z.string().trim().min(2, "Please enter your name").max(60), email, password });
const loginSchema = z.object({ email, password: z.string().min(1, "Please enter your password").max(72) });

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const { user, returnTo, setReturnTo, login, register, verifyRegistration, resendRegistration } = useAppStore();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [pending, setPending] = useState<{ email: string; verificationId: string } | null>(null);
  const [code, setCode] = useState("");
  const isRegister = mode === "register";

  useEffect(() => {
    if (!user) return;
    if (returnTo) {
      setReturnTo(null);
      void navigate({ to: "/store/$slug", params: { slug: returnTo }, replace: true });
    } else {
      void navigate({ to: "/store", replace: true });
    }
  }, [user, returnTo, setReturnTo, navigate]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (pending) {
      if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code from your email");
      setBusy(true);
      const err = await verifyRegistration(pending.verificationId, code);
      setBusy(false);
      if (err) return setError(err);
      toast.success("Account created");
      return;
    }
    const form = new FormData(e.currentTarget);
    const raw = {
      name: String(form.get("name") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    };
    if (isRegister) {
      const parsed = registerSchema.safeParse(raw);
      if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Please check the form");
      setBusy(true);
      const result = await register(parsed.data.name, parsed.data.email, parsed.data.password);
      setBusy(false);
      if (result.error || !result.verificationId) return setError(result.error ?? "Could not start sign-up");
      setCode("");
      setPending({ email: parsed.data.email, verificationId: result.verificationId });
      toast.success("Verification code sent");
    } else {
      const parsed = loginSchema.safeParse(raw);
      if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Please check the form");
      setBusy(true);
      const err = await login(parsed.data.email, parsed.data.password);
      setBusy(false);
      if (err) return setError(err);
      toast.success("Welcome back");
    }
  }

  async function resendCode() {
    if (!pending) return;
    setError("");
    setResending(true);
    const err = await resendRegistration(pending.verificationId);
    setResending(false);
    if (err) return setError(err);
    toast.success("A new code was sent");
  }

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-10 sm:py-16">
      <div className="fade-up glass rounded-3xl p-6 shadow-glow sm:p-8">
        <LogoMark className="size-12" />
        <h1 className="mt-5 text-2xl font-bold">{pending ? "Verify your email" : isRegister ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {pending ? (
            <>We sent a 6-digit code to <strong className="font-semibold text-foreground">{pending.email}</strong>. Enter it below to finish creating your account.</>
          ) : isRegister ? (
            "Sign up to buy plans and track your bots and websites."
          ) : (
            "Login to manage your bots and websites."
          )}
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {pending ? (
            <div className="space-y-1.5">
              <Label htmlFor="otp">Verification code</Label>
              <Input
                id="otp"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                className="h-12 rounded-xl text-center text-lg tracking-[0.4em]"
              />
            </div>
          ) : (
            <>
              {isRegister ? (
                <div className="space-y-1.5">
                  <Label htmlFor="name">Full name</Label>
                  <Input id="name" name="name" autoComplete="name" className="h-12 rounded-xl" />
                </div>
              ) : null}
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" className="h-12 rounded-xl" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="password">Password</Label>
                  {!isRegister ? <Link to="/forgot-password" className="text-xs font-semibold text-primary">Forgot password?</Link> : null}
                </div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  className="h-12 rounded-xl"
                />
              </div>
            </>
          )}
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="brand" size="xl" className="w-full" disabled={busy}>
            {pending ? "Verify and create account" : isRegister ? "Create account" : "Login"}
          </Button>
        </form>

        {pending ? (
          <div className="mt-5 flex flex-col items-center gap-3 text-sm">
            <button type="button" onClick={resendCode} disabled={resending} className="font-semibold text-primary disabled:opacity-60">
              {resending ? "Sending…" : "Resend code"}
            </button>
            <button
              type="button"
              onClick={() => { setPending(null); setError(""); }}
              className="text-muted-foreground underline-offset-4 hover:underline"
            >
              Use a different email
            </button>
          </div>
        ) : (
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {isRegister ? "Already have an account? " : "New here? "}
            <Link to={isRegister ? "/login" : "/register"} className="font-semibold text-primary">
              {isRegister ? "Login" : "Create account"}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}
