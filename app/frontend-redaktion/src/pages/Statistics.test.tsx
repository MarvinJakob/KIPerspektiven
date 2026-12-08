// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageViewStats } from '../api/statistics';

// Anforderung #140: Die Kennzahl „Durchschnittliche Besucher pro Tag“ im Bereich „Seitenaufrufe“.
// Die Abfragen sind ersetzt, damit Lade- und Datenzustand je Test feststehen. Rechenregeln, Nullwerte und
// Datenlücken: src/lib/visitorAverage.test.ts. Den Zeitraumwechsel mit festen Tageswerten prüft seit #167 diese Datei
// im DOM; app/e2e/tests/140-tagesdurchschnitt.spec.ts prüft die Kennzahl gegen das echte Backend.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Query { data?: PageViewStats; isFetching: boolean; isError: boolean; refetch: () => void }
/** `current` gilt für jeden Zeitraum; `byPeriod` hat Vorrang und liefert je Zeitraum eigene Daten. */
const query = vi.hoisted(() => ({ current: undefined as unknown, byPeriod: undefined as Record<string, unknown> | undefined }));

vi.mock('../api/statistics', () => ({
  usePageViews: (period: string) => query.byPeriod?.[period] ?? query.current,
  useReadinessResults: () => ({ data: undefined, isPending: true, isError: false, refetch: () => {} }),
}));

const { StatisticsPage } = await import('./Statistics');

const LABEL = 'Durchschnittliche Besucher pro Tag';

/** `unique` je Kalendertag bis einschließlich 18.11.2026, neueste zuerst wie die API. */
function stats(unique: (number | null)[], period: PageViewStats['period'] = '30d'): PageViewStats {
  const days = unique.map((uniqueViews, i) => ({
    date: new Date(Date.UTC(2026, 10, 18 - i)).toISOString().slice(0, 10),
    views: uniqueViews === 0 ? 0 : 200 + i,
    uniqueViews,
  }));
  const complete = unique.every((u) => u !== null);
  return { period, total: days.reduce((sum, d) => sum + d.views, 0), uniqueTotal: complete ? 77 : null, uniqueSince: null, days };
}

const loaded = (unique: (number | null)[]): Query => ({ data: stats(unique), isFetching: false, isError: false, refetch: () => {} });
const html = () => renderToStaticMarkup(<StatisticsPage />);
const text = (markup: string) => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** Text der Beschreibung (`dd`) zum Begriff (`dt`) der Kennzahl oder null, wenn die Kennzahl fehlt. */
function stat(markup: string) {
  const match = new RegExp(`<dt>${LABEL}</dt>\\s*<dd>(.*?)</dd>`).exec(markup);
  return match ? text(match[1]) : null;
}

beforeEach(() => {
  query.current = undefined;
});

describe('REQ-140-AC1: Tagesdurchschnitt bei den Seitenaufrufen', () => {
  it('zeigt Bezeichnung, Wert und Zeitraum als Begriff und Beschreibung neben den vorhandenen Kennzahlen', () => {
    // 30 Tage (Vorauswahl), Summe 100: 100 / 30 = 3,33…
    query.current = loaded([40, 35, 25, ...Array<number>(27).fill(0)]);
    const markup = html();
    expect(stat(markup)).toBe('3,3 in den letzten 30 Tagen');
    const totals = /<div class="stats-totals">(.*?)<\/div>/.exec(markup)?.[1] ?? '';
    expect(totals).toContain('Absolute Anzahl');
    expect(totals).toContain('Bereinigte Anzahl');
    expect(totals).toContain(LABEL);
  });
});

describe('REQ-140-AC2: vorhandener Lade- und Fehlerzustand gilt auch für die Kennzahl', () => {
  it('während des Ladens steht der Ladehinweis und keine Kennzahl, auch wenn noch ältere Daten vorliegen', () => {
    query.current = { ...loaded([4, 5, 0, 0, 0, 0, 0]), isFetching: true };
    const markup = html();
    expect(markup).not.toContain(LABEL);
    expect(markup).toContain('Wird geladen');
  });
});

describe('REQ-140-AC1 REQ-140-AC2 REQ-140-AC3: Tagesdurchschnitt je gewähltem Zeitraum', () => {
  // Feste Tageswerte je Zeitraum, damit jeder Sollwert eindeutig ist (bis #167 als Fidelity-Test mit ersetzter API).
  const DATA = {
    // Beispiel aus dem Ticket: 9 / 7 = 1,2857… → 1,3
    '7d': [4, 5, 0, 0, 0, 0, 0],
    // 30 037 / 30 = 1001,2333… → 1.001,2
    '30d': [1037, ...Array<number>(29).fill(1000)],
    // Ein Tag ohne bereinigten Wert unter 400 Tagen
    all: [8, 9, null, ...Array<number>(397).fill(7)],
  } as const;

  it('zeigt nach dem Wechsel des Zeitraums den Wert und den Zeitraum der neuen Auswahl; eine Datenlücke ist „Nicht verfügbar“', () => {
    query.byPeriod = Object.fromEntries(
      Object.entries(DATA).map(([period, unique]) => [period, { data: stats([...unique], period as PageViewStats['period']), isFetching: false, isError: false, refetch: () => {} }]),
    );
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    act(() => root.render(<StatisticsPage />));
    const radio = (name: string) =>
      [...host.querySelectorAll<HTMLLabelElement>('fieldset.period label')].find((l) => text(l.textContent ?? '') === name)!.querySelector('input')!;
    const shown = () => {
      const term = [...host.querySelectorAll('dt')].find((dt) => dt.textContent === LABEL);
      return term ? text(term.nextElementSibling?.textContent ?? '') : null;
    };
    try {
      expect(radio('Letzte 30 Tage').checked, 'Vorauswahl').toBe(true);
      expect(shown()).toBe('1.001,2 in den letzten 30 Tagen');
      // Hinweis, dass Besucher unterschiedliche IP-Adressen sind (REQ-140-AC1)
      expect(text(host.textContent ?? '')).toMatch(/Besucher[^.]*unterschiedliche IP-Adressen/);

      act(() => radio('Letzte 7 Tage').click());
      expect(shown()).toBe('1,3 in den letzten 7 Tagen');

      act(() => radio('Gesamt').click());
      expect(shown()).toBe('Nicht verfügbar insgesamt');
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
});
