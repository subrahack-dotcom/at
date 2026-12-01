import { Link } from "@tanstack/react-router";
import { Send } from "lucide-react";

import { LogoMark } from "@/components/logo";
import { useAppStore } from "@/lib/app-store";

export function SiteFooter() {
  const { settings } = useAppStore();
  const link = "text-sm text-muted-foreground transition-colors hover:text-foreground";
  return (
    <footer className="mt-20 border-t border-border pb-28 md:pb-0">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-[minmax(0,1.4fr)_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="font-display text-lg font-bold">{settings.brandName}</span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            Telegram bots and websites as a managed service. You choose, we run it.
          </p>
          {settings.supportTelegram ? <a
            href={`https://t.me/${settings.supportTelegram}`}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
          >
            <Send className="size-4" aria-hidden="true" /> @{settings.supportTelegram}
          </a> : null}
        </div>
        <div className="flex flex-col gap-2.5">
          <p className="text-sm font-bold">Explore</p>
          <Link to="/store" search={{ type: "bot" }} className={link}>
            Telegram bots
          </Link>
          <Link to="/store" search={{ type: "website" }} className={link}>
            Websites
          </Link>
          <Link to="/custom-order" className={link}>
            Custom order
          </Link>
        </div>
        <div className="flex flex-col gap-2.5">
          <p className="text-sm font-bold">Account</p>
          <Link to="/login" className={link}>
            Login
          </Link>
          <Link to="/register" className={link}>
            Create account
          </Link>
          <Link to="/dashboard" className={link}>
            My services
          </Link>
          <Link to="/admin" className={link}>
            Admin panel
          </Link>
        </div>
      </div>
    </footer>
  );
}
