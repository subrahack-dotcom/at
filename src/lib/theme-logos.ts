import blue from "@/assets/logos/blue.png";
import ruby from "@/assets/logos/ruby.png";
import magenta from "@/assets/logos/magenta.png";
import teal from "@/assets/logos/teal.png";
import gold from "@/assets/logos/gold.png";
import steel from "@/assets/logos/steel.png";
import flame from "@/assets/logos/flame.png";
import ice from "@/assets/logos/ice.png";
import aurora from "@/assets/logos/aurora.png";
import violet from "@/assets/logos/violet.png";
import type { ThemeId } from "./daily-theme";

export const THEME_LOGOS = {
  blue: { url: blue },
  ruby: { url: ruby },
  magenta: { url: magenta },
  teal: { url: teal },
  gold: { url: gold },
  steel: { url: steel },
  flame: { url: flame },
  ice: { url: ice },
  aurora: { url: aurora },
  violet: { url: violet },
} satisfies Record<ThemeId, { url: string }>;