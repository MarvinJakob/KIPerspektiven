import { describe, expect, it } from 'vitest';
import { averageVisitorsPerDay, formatVisitorAverage } from './visitorAverage';

// Anforderung #140: Durchschnittliche Besucher pro Tag in der Redaktionsstatistik.
// Sollwerte stammen aus den Akzeptanzkriterien des Tickets, nicht aus dem Anwendungscode.
// Darstellung: src/pages/Statistics.test.tsx, Fidelity: app/e2e/tests/140-tagesdurchschnitt.spec.ts.

/** Tage ab dem 18.11.2026 rückwärts, neueste zuerst wie die API; `views` weicht bewusst vom bereinigten Wert ab. */
const days = (unique: (number | null)[]) =>
  unique.map((uniqueViews, i) => ({
    date: new Date(Date.UTC(2026, 10, 18 - i)).toISOString().slice(0, 10),
    views: uniqueViews === 0 ? 0 : 100 + i,
    uniqueViews,
  }));

const shown = (unique: (number | null)[]) => formatVisitorAverage(averageVisitorsPerDay(days(unique)));

describe('REQ-140-AC1: Summe der bereinigten Tageswerte geteilt durch die Kalendertage', () => {
  it('Beispiel aus dem Ticket: 4, 5, 0, 0, 0, 0 und 0 ergeben 1,3 pro Tag', () => {
    expect(shown([4, 5, 0, 0, 0, 0, 0])).toBe('1,3');
  });

  it('teilt durch alle Kalendertage, auch durch Tage mit null Besuchern', () => {
    expect(averageVisitorsPerDay(days([10, 0]))).toBe(5);
    expect(averageVisitorsPerDay(days([0, 0, 0, 12]))).toBe(3);
  });

  it('verwendet die bereinigten Tageswerte, nicht die absoluten Aufrufe', () => {
    expect(averageVisitorsPerDay([
      { date: '2026-11-18', views: 138, uniqueViews: 54 },
      { date: '2026-11-17', views: 90, uniqueViews: 46 },
    ])).toBe(50);
  });

  it('Zahlenformat: deutsch, höchstens eine Nachkommastelle, ganze Werte ohne Nachkommastelle', () => {
    expect(shown([2, 2, 2])).toBe('2');
    expect(shown([1, 0, 0, 0])).toBe('0,3'); // 0,25 kaufmännisch gerundet
    expect(shown([9, ...Array<number>(19).fill(0)])).toBe('0,5'); // 0,45
    expect(shown([1234, 1235, 1236, 1234, 1234])).toBe('1.234,6'); // 6173 / 5
    expect(shown([61, ...Array<number>(29).fill(0)])).toBe('2'); // 2,0333…
  });
});

describe('REQ-140-AC3: Nullwerte und Datenlücken unterscheiden', () => {
  it('nur Nulltage mit vollständigen Werten ergeben „0“', () => {
    expect(averageVisitorsPerDay(days([0, 0, 0, 0, 0, 0, 0]))).toBe(0);
    expect(shown([0, 0, 0, 0, 0, 0, 0])).toBe('0');
  });

  it('ein fehlender Tageswert macht die Kennzahl „Nicht verfügbar“, auch neben vorhandenen Werten', () => {
    expect(averageVisitorsPerDay(days([4, null, 5]))).toBeNull();
    expect(shown([4, null, 5])).toBe('Nicht verfügbar');
    expect(shown([null])).toBe('Nicht verfügbar');
  });

  it('kein Tag (für „Gesamt“ ohne erfassten Aufruftag) ergibt „Nicht verfügbar“, nicht 0', () => {
    expect(averageVisitorsPerDay([])).toBeNull();
    expect(shown([])).toBe('Nicht verfügbar');
  });
});
