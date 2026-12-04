import type { PageViewStats } from '../api/statistics';

type Day = PageViewStats['days'][number];

const averageFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/**
 * Durchschnittliche Besucher pro Kalendertag (#140): Summe der bereinigten Tageswerte geteilt durch die Zahl der
 * Tage, auf eine Nachkommastelle gerundet. Die API liefert für jeden Zeitraum lückenlose Kalendertage, Tage ohne
 * Aufrufe zählen deshalb mit 0 mit. Fehlt ein Tageswert oder gibt es keinen Tag, ist der Durchschnitt unbekannt.
 */
export function averageVisitorsPerDay(days: Day[]): number | null {
  if (days.length === 0) return null;
  let sum = 0;
  for (const day of days) {
    if (day.uniqueViews === null) return null;
    sum += day.uniqueViews;
  }
  // Erst mit 10 multiplizieren: So rundet 0,25 kaufmännisch auf 0,3 statt an der Gleitkommadarstellung zu hängen.
  return Math.round((sum * 10) / days.length) / 10;
}

/** Ein vorhandener Durchschnitt, auch 0, im deutschen Zahlenformat; ein unbekannter ist „Nicht verfügbar“. */
export const formatVisitorAverage = (value: number | null) => (value === null ? 'Nicht verfügbar' : averageFormat.format(value));
