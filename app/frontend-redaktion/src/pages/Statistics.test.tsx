import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageViewStats } from '../api/statistics';

// Anforderung #140: Die Kennzahl „Durchschnittliche Besucher pro Tag“ im Bereich „Seitenaufrufe“.
// Die Abfragen sind ersetzt, damit Lade-, Fehler- und Datenzustand je Test feststehen.
// Rechenregeln: src/lib/visitorAverage.test.ts, Zeitraumwechsel im Browser: app/e2e/tests/140-tagesdurchschnitt.spec.ts.

interface Query { data?: PageViewStats; isFetching: boolean; isError: boolean; refetch: () => void }
const query = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock('../api/statistics', () => ({
  usePageViews: () => query.current,
  useReadinessResults: () => ({ data: undefined, isPending: true, isError: false, refetch: () => {} }),
}));

const { StatisticsPage } = await import('./Statistics');

const LABEL = 'Durchschnittliche Besucher pro Tag';

/** `unique` je Kalendertag bis einschließlich 18.11.2026, neueste zuerst wie die API. */
function stats(unique: (number | null)[]): PageViewStats {
  const days = unique.map((uniqueViews, i) => ({
    date: new Date(Date.UTC(2026, 10, 18 - i)).toISOString().slice(0, 10),
    views: uniqueViews === 0 ? 0 : 200 + i,
    uniqueViews,
  }));
  const complete = unique.every((u) => u !== null);
  return { period: '30d', total: days.reduce((sum, d) => sum + d.views, 0), uniqueTotal: complete ? 77 : null, uniqueSince: null, days };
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

  it('Hinweis nennt unterschiedliche IP-Adressen als Grundlage der Besucherzahl', () => {
    query.current = loaded([4, 5, 0, 0, 0, 0, 0]);
    expect(text(html())).toMatch(/Besucher[^.]*unterschiedliche IP-Adressen/);
  });
});

describe('REQ-140-AC2: vorhandener Lade- und Fehlerzustand gilt auch für die Kennzahl', () => {
  it('während des Ladens steht der Ladehinweis und keine Kennzahl, auch wenn noch ältere Daten vorliegen', () => {
    query.current = { ...loaded([4, 5, 0, 0, 0, 0, 0]), isFetching: true };
    const markup = html();
    expect(markup).not.toContain(LABEL);
    expect(markup).toContain('Wird geladen');
  });

  it('bei einem Ladefehler steht die Fehlermeldung und keine Kennzahl', () => {
    query.current = { data: undefined, isFetching: false, isError: true, refetch: () => {} };
    const markup = html();
    expect(markup).not.toContain(LABEL);
    expect(text(markup)).toContain('Die Seitenaufrufe konnten nicht geladen werden.');
  });
});

describe('REQ-140-AC3: Nullwerte und Datenlücken unterscheiden', () => {
  it('zeigt „0“ bei vollständigen Tageswerten mit ausschließlich null Besuchern', () => {
    query.current = loaded(Array<number>(30).fill(0));
    expect(stat(html())).toBe('0 in den letzten 30 Tagen');
  });

  it('zeigt „Nicht verfügbar“, sobald für einen Kalendertag der bereinigte Wert fehlt', () => {
    query.current = loaded([12, null, ...Array<number>(28).fill(3)]);
    expect(stat(html())).toBe('Nicht verfügbar in den letzten 30 Tagen');
  });

  it('zeigt „Nicht verfügbar“ ohne erfassten Tag', () => {
    query.current = loaded([]);
    expect(stat(html())).toBe('Nicht verfügbar in den letzten 30 Tagen');
  });
});
