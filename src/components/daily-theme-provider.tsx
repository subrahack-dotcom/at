import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { millisecondsUntilIndiaMidnight, resolveTheme, type ThemeId } from "@/lib/daily-theme";
import { THEME_LOGOS } from "@/lib/theme-logos";

const rootApi = getRouteApi("__root__");
const DailyThemeContext = createContext<ThemeId>("blue");
export const useDailyTheme = () => useContext(DailyThemeContext);

export function DailyThemeProvider({ children }: { children: ReactNode }) {
  // A shared initial value keeps SSR and hydration identical; dates are read after mount.
  const [theme, setTheme] = useState<ThemeId>("blue");
  const settings = rootApi.useLoaderData().settings;
  const mode = settings?.themeMode ?? "auto";
  const fixed = settings?.themeFixed ?? "blue";

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const synchronize = () => {
      const now = Date.now();
      const next = resolveTheme(now, mode, fixed);
      document.documentElement.dataset["dailyTheme"] = next;
      setTheme(next);
      const favicon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (favicon) {
        favicon.href = THEME_LOGOS[next].url;
        favicon.type = "image/png";
      }
      clearTimeout(timer);
      timer = setTimeout(synchronize, millisecondsUntilIndiaMidnight(now) + 50);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") synchronize();
    };
    synchronize();
    window.addEventListener("focus", synchronize);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", synchronize);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [mode, fixed]);

  return <DailyThemeContext.Provider value={theme}>{children}</DailyThemeContext.Provider>;
}