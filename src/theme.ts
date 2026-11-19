import { useState } from "react";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export const THEME_LABEL: Record<Theme, string> = { light: "Light", dark: "Dark", system: "Match system" };

const STORAGE_KEY = "fieldwork-theme";
const DEFAULT_THEME: Theme = "light";

/** Reads the saved theme. Storage can be unavailable (private windows), so failures fall back to the default. */
export function savedTheme(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY) as Theme | null;
    return value && THEMES.includes(value) ? value : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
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
