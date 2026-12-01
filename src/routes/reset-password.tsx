import { createFileRoute, redirect } from "@tanstack/react-router";

// Password reset now uses a 6-digit email code on /forgot-password; keep old links working.
export const Route = createFileRoute("/reset-password")({
  beforeLoad: () => {
    throw redirect({ to: "/forgot-password", replace: true });
  },
});
