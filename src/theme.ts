import { useState } from "react";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_LABEL: Record<Theme, string> = { light: "Light", dark: "Dark", system: "Match system" };

const STORAGE_KEY = "fieldwork-theme";
const DEFAULT_THEME: Theme = "light";
const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

let systemThemeQuery: MediaQueryList | null = null;

function setDarkClass(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
}

function stopWatchingSystemTheme() {
  systemThemeQuery?.removeEventListener("change", onSystemThemeChange);
  systemThemeQuery = null;
}

function onSystemThemeChange(event: MediaQueryListEvent) {
  setDarkClass(event.matches);
}

function isTheme(value: string | null): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

/** Reads the saved theme. Storage can be unavailable (private windows), so failures fall back to the default. */
export function savedTheme(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isTheme(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  stopWatchingSystemTheme();

  if (theme === "system") {
    systemThemeQuery = window.matchMedia(SYSTEM_DARK_QUERY);
    setDarkClass(systemThemeQuery.matches);
    systemThemeQuery.addEventListener("change", onSystemThemeChange);
    return;
  }

  setDarkClass(theme === "dark");
}

export function useTheme() {
  const [theme, setThemeState] = useState(savedTheme);
  const setTheme = (next: Theme) => {
    setThemeState(next);
    applyTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice still applies for this visit.
    }
  };
  return [theme, setTheme] as const;
}
