import { useEffect, useState } from 'react';
import { canPersistPreferences } from './consent';
import { THEME_KEY } from './storageKeys';

/**
 * Helle und dunkle Darstellung (Ticket #20). Die Wahl bleibt nur im Browser gespeichert und gilt
 * für die öffentliche Webseite und die Redaktion (gleicher Schlüssel, gleiche Herkunft).
 * Ohne gespeicherte Wahl folgt die Webseite der Systemeinstellung (Ticket #104); die Redaktion startet hell.
 * public/theme.js setzt das Attribut schon vor dem ersten Zeichnen mit derselben Regel.
 * Gleichlautend bis auf Systemeinstellung und Einwilligung in app/frontend-redaktion/src/lib/theme.ts.
 */
export type Theme = 'light' | 'dark';

export { THEME_KEY };

const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark';

export function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return isTheme(v) ? v : null;
  } catch {
    return null;
  }
}

/** Systemeinstellung prefers-color-scheme; ohne Auskunft hell (Ticket #104). */
export function systemTheme(): Theme {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

/** Gesetztes data-theme (public/theme.js) vor gespeicherter Wahl vor Systemeinstellung. */
export function currentTheme(): Theme {
  const attr = document.documentElement.getAttribute('data-theme');
  return isTheme(attr) ? attr : storedTheme() ?? systemTheme();
}

export function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
}

function storeTheme(theme: Theme) {
  if (!canPersistPreferences()) return;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* privat oder blockiert: gilt dann nur bis zum Neuladen */
  }
}

/**
 * Aktuelle Darstellung und Umschalter. Ohne gespeicherte Wahl folgt sie der Systemeinstellung (Ticket #104);
 * gespeichert wird nur mit Einwilligung (lib/consent.ts).
 */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const choose = (next: Theme) => {
    storeTheme(next);
    setTheme(next);
  };
  return [theme, choose];
}
