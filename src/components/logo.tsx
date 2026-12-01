import { cn } from "@/lib/utils";
import { useDailyTheme } from "@/components/daily-theme-provider";
import { THEME_LOGOS } from "@/lib/theme-logos";

export function LogoMark({ className }: { className?: string }) {
  const theme = useDailyTheme();
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center", className)}>
      <img
        src={THEME_LOGOS[theme].url}
        alt="ApnaTech"
        width={40}
        height={40}
        className="size-full object-contain"
        decoding="async"
      />
    </span>
  );
}
