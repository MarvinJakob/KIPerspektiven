// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend-redaktion/src/pages/Statistics.tsx
import type { Page } from '@playwright/test';
import { AUTH, expect, randomIp, test } from '../support/fixtures';

// Anforderung #140: Durchschnittliche Besucher pro Tag im Bereich „Seitenaufrufe“ der Redaktionsstatistik.
// Der Test prüft die Kennzahl gegen die Antwort des echten Backends für „Gesamt“.
// Feste Tageswerte je Zeitraum, Zeitraumwechsel und Datenlücke prüfen seit #167 die Unit-Tests
// app/frontend-redaktion/src/pages/Statistics.test.tsx und src/lib/visitorAverage.test.ts. Die Darstellung bei
// 360 px Breite wurde bei der Umsetzung einmalig nachgewiesen (Tickets #140 und #167).

interface Day { date: string; views: number; uniqueViews: number | null }
interface PageViews { period: string; total: number; uniqueTotal: number | null; uniqueSince: string | null; days: Day[] }

const LABEL = 'Durchschnittliche Besucher pro Tag';

const section = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Seitenaufrufe' }) });
/** Beschreibung (`dd`) der Kennzahl: Wert und Zeitraum. */
const average = (page: Page) =>
  section(page).locator('dl').filter({ has: page.getByRole('term').filter({ hasText: LABEL }) }).getByRole('definition');
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

test.describe('gegen das echte Backend', () => {
  test.use({ storageState: AUTH.admin });

  test('REQ-140-AC2 REQ-140-AC4: „Gesamt“ teilt durch alle Kalendertage vom ersten erfassten Aufruftag bis heute', async ({ page, request }) => {
    // Mindestens ein erfasster Aufruf heute, damit „Gesamt“ nicht leer ist.
    expect((await request.get('/de/blog', { headers: { 'X-Forwarded-For': randomIp() } })).status()).toBe(200);

    await page.goto('/redaktion/statistik');
    const response = page.waitForResponse((r) => r.url().includes('/api/admin/statistics/page-views') && r.url().includes('period=all'));
    await page.getByRole('radio', { name: 'Gesamt' }).check();
    const data = (await (await response).json()) as PageViews;

    // Dieselben Kalendertage wie die bestehende Statistik: lückenlos, neueste zuerst, einschließlich heute.
    expect(data.days.length, 'mindestens der heutige Tag ist erfasst').toBeGreaterThan(0);
    expect(data.days[0].date).toBe(today());
    const [y, m, d] = today().split('-').map(Number);
    expect(data.days.map((day) => day.date)).toEqual(
      data.days.map((_, i) => new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10)),
    );

    // Sollwert unabhängig aus der Antwort: Summe der bereinigten Tageswerte / Anzahl Kalendertage, eine Nachkommastelle.
    const values = data.days.map((day) => day.uniqueViews);
    const expected = values.some((v) => v === null)
      ? 'Nicht verfügbar'
      : (Math.round((values as number[]).reduce((sum, v) => sum + v, 0) * 10 / values.length) / 10).toLocaleString('de-DE');
    await expect(average(page)).toHaveText(new RegExp(`^${expected.replace('.', '\\.')}\\s+insgesamt$`));
  });
});
