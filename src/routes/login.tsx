import { createFileRoute } from "@tanstack/react-router";

import { AuthForm } from "@/components/auth-form";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Login | ApnaTech" },
      { name: "description", content: "Login to manage your ApnaTech bots and websites." },
      { property: "og:title", content: "Login | ApnaTech" },
      { property: "og:description", content: "Login to manage your ApnaTech bots and websites." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AuthForm mode="login" />,
});
