import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, Settings2, UserRound } from "lucide-react";

import { LogoMark } from "@/components/logo";
import { Notifications } from "@/components/notifications";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAppStore } from "@/lib/app-store";
import { homePath } from "@/lib/home-path";

const navLink =
  "rounded-full px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground";
const navActive = { className: "bg-secondary text-foreground" };

export function SiteHeader() {
  const { settings, user, isAdmin, signOut } = useAppStore();
  const navigate = useNavigate();

  return (
    <header className="vt-header sticky top-0 z-40">
      {settings.announcement ? (
        <p className="bg-brand px-4 py-1.5 text-center text-xs font-semibold text-primary-foreground">
          {settings.announcement}
        </p>
      ) : null}
      <div className="border-b border-border bg-background/75 backdrop-blur-xl">
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 md:grid-cols-[auto_minmax(0,1fr)_auto]">
          <Link to={homePath(Boolean(user))} className="flex min-w-0 items-center gap-2.5">
            <LogoMark />
            <span className="truncate font-display text-lg font-bold">{settings.brandName}</span>
          </Link>
          <nav className="hidden justify-center gap-1 md:flex" aria-label="Main">
            {user ? null : (
              <Link to="/" className={navLink} activeProps={navActive} activeOptions={{ exact: true }}>
                Home
              </Link>
            )}
            <Link to="/store" className={navLink} activeProps={navActive}>
              Store
            </Link>
            <Link to="/custom-order" className={navLink} activeProps={navActive}>
              Custom order
            </Link>
            <Link to="/dashboard" className={navLink} activeProps={navActive}>
              My services
            </Link>
          </nav>
          {user ? (
            <div className="flex items-center gap-2">
            <Notifications />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Account menu"
                  className="grid size-10 place-items-center rounded-full bg-brand text-sm font-bold text-primary-foreground"
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">{user.email}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/dashboard">
                    <LayoutDashboard /> My services
                  </Link>
                </DropdownMenuItem>
                {isAdmin ? (
                  <DropdownMenuItem asChild>
                    <Link to="/admin">
                      <Settings2 /> Admin panel
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void signOut().then(() => navigate({ to: "/", replace: true }));
                  }}
                >
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" className="hidden rounded-full sm:inline-flex">
                <Link to="/login">Login</Link>
              </Button>
              <Button asChild variant="brand" className="rounded-full">
                <Link to="/register">
                  <UserRound /> Sign up
                </Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
