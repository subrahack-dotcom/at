import { Link } from "@tanstack/react-router";
import { ClipboardList, Home, LayoutGrid, UserRound } from "lucide-react";

import { useAppStore } from "@/lib/app-store";

const item =
  "flex flex-col items-center justify-center gap-1 rounded-2xl py-2 text-[11px] font-semibold text-muted-foreground transition-[color,background-color,transform] duration-200 ease-out active:scale-95";
const active = { className: "bg-secondary text-primary" };

/** Phone-only tab bar: thumbs reach the bottom of the screen more easily than the top. */
export function BottomNav() {
  const { user } = useAppStore();
  return (
    <nav aria-label="Quick" className="vt-nav safe-bottom fixed inset-x-0 bottom-0 z-40 px-3 pt-1 md:hidden">
      <div className="glass-blur mx-auto mb-2 grid max-w-md grid-cols-4 gap-1 rounded-3xl p-1.5 shadow-glow">
        <Link to="/" className={item} activeProps={active} activeOptions={{ exact: true }}>
          <Home className="size-5" aria-hidden="true" /> Home
        </Link>
        <Link to="/store" className={item} activeProps={active}>
          <LayoutGrid className="size-5" aria-hidden="true" /> Store
        </Link>
        <Link to="/custom-order" className={item} activeProps={active}>
          <ClipboardList className="size-5" aria-hidden="true" /> Order
        </Link>
        {user ? (
          <Link to="/dashboard" className={item} activeProps={active}>
            <UserRound className="size-5" aria-hidden="true" /> Account
          </Link>
        ) : (
          <Link to="/login" className={item} activeProps={active}>
            <UserRound className="size-5" aria-hidden="true" /> Login
          </Link>
        )}
      </div>
    </nav>
  );
}
