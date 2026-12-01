import type { CSSProperties } from "react";
import {
  Bot,
  Briefcase,
  CreditCard,
  Globe,
  Megaphone,
  MessageCircle,
  Palette,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trophy,
  Utensils,
  type LucideIcon,
} from "lucide-react";

import type { Hue, IconKey } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const ICONS: Record<IconKey, LucideIcon> = {
  bot: Bot,
  shop: ShoppingBag,
  globe: Globe,
  shield: ShieldCheck,
  megaphone: Megaphone,
  card: CreditCard,
  chat: MessageCircle,
  trophy: Trophy,
  briefcase: Briefcase,
  utensils: Utensils,
  palette: Palette,
  sparkles: Sparkles,
};

export const hueStyle = (hue: Hue) => ({ "--tile": `var(--hue-${hue})` }) as CSSProperties;

export function ProductIcon({
  icon,
  hue,
  className,
}: {
  icon: IconKey;
  hue: Hue;
  className?: string;
}) {
  const Icon = ICONS[icon];
  return (
    <span
      style={hueStyle(hue)}
      className={cn("tile grid size-12 shrink-0 place-items-center rounded-2xl", className)}
    >
      <Icon className="size-1/2" strokeWidth={2.2} aria-hidden="true" />
    </span>
  );
}
