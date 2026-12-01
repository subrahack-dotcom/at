import { createFileRoute } from "@tanstack/react-router";

import { AuthForm } from "@/components/auth-form";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Create account | ApnaTech" },
      { name: "description", content: "Create a ApnaTech account to buy managed Telegram bots and websites." },
      { property: "og:title", content: "Create account | ApnaTech" },
      { property: "og:description", content: "Create a ApnaTech account to buy managed Telegram bots and websites." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AuthForm mode="register" />,
});
