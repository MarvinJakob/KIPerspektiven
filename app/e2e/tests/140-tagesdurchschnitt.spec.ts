// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend-redaktion/src/pages/Statistics.tsx
import type { Page } from '@playwright/test';
import { AUTH, expect, expectNoHorizontalScroll, randomIp, test } from '../support/fixtures';

// Anforderung #140: Durchschnittliche Besucher pro Tag im Bereich „Seitenaufrufe“ der Redaktionsstatistik.
// Test 1 fixiert die Antwort von /api/admin/statistics/page-views, damit je Zeitraum ein eindeutiger Sollwert feststeht.
// Test 2 prüft die Kennzahl gegen die Antwort des echten Backends für „Gesamt“.
// Unit-Tests: app/frontend-redaktion/src/lib/visitorAverage.test.ts und src/pages/Statistics.test.tsx.

interface Day { date: string; views: number; uniqueViews: number | null }
interface PageViews { period: string; total: number; uniqueTotal: number | null; uniqueSince: string | null; days: Day[] }

const LABEL = 'Durchschnittliche Besucher pro Tag';

/** Lückenlose Kalendertage bis einschließlich 18.11.2026, neueste zuerst (wie die API). */
function series(unique: (number | null)[]): Day[] {
  const end = Date.UTC(2026, 10, 18);
  return unique.map((uniqueViews, i) => ({
    date: new Date(end - i * 86_400_000).toISOString().slice(0, 10),
    views: uniqueViews === 0 ? 0 : 3000 + i, // absolute Aufrufe weichen bewusst vom bereinigten Wert ab
    uniqueViews,
  }));
}

const DATA: Record<string, Day[]> = {
  // Beispiel aus dem Ticket: 9 / 7 = 1,2857… → 1,3
  '7d': series([4, 5, 0, 0, 0, 0, 0]),
  // 30 037 / 30 = 1001,2333… → 1.001,2
  '30d': series([1037, ...Array<number>(29).fill(1000)]),
  // Ein Tag ohne bereinigten Wert unter 400 Tagen
  all: series([8, 9, null, ...Array<number>(397).fill(7)]),
};

async function mockPageViews(page: Page) {
  await page.route('**/api/admin/statistics/page-views*', (route) => {
    const period = new URL(route.request().url()).searchParams.get('period') ?? '30d';
    const days = DATA[period];
    const complete = days.every((d) => d.uniqueViews !== null);
    const json: PageViews = { period, total: days.reduce((sum, d) => sum + d.views, 0), uniqueTotal: complete ? 99 : null, uniqueSince: null, days };
    return route.fulfill({ json });
  });
}

const section = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Seitenaufrufe' }) });
/** Beschreibung (`dd`) der Kennzahl: Wert und Zeitraum. */
const average = (page: Page) =>
  section(page).locator('dl').filter({ has: page.getByRole('term').filter({ hasText: LABEL }) }).getByRole('definition');
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

test.describe('mit festen Tageswerten', () => {
  test.use({ storageState: AUTH.marketing });

  test('REQ-140-AC1 REQ-140-AC2 REQ-140-AC3 REQ-140-AC4: Tagesdurchschnitt je Zeitraum, mit IP-Hinweis, bei Datenlücke und auf schmalem Bildschirm', async ({ page }) => {
    await mockPageViews(page);
    await page.goto('/redaktion/statistik');

    // Vorauswahl „Letzte 30 Tage“, breiter Bildschirm (1280 px)
    await expect(page.getByRole('radio', { name: 'Letzte 30 Tage' })).toBeChecked();
    await expect(section(page).getByRole('term').filter({ hasText: LABEL })).toBeVisible();
    await expect(average(page)).toHaveText(/^1\.001,2\s+in den letzten 30 Tagen$/);
    await expect(section(page).getByText(/Besucher[^.]*unterschiedliche IP-Adressen/)).toBeVisible();
    // Die Kennzahl steht bei den vorhandenen Kennzahlen.
    await expect(section(page).locator('.stats-totals')).toContainText('Bereinigte Anzahl');
    await expect(section(page).locator('.stats-totals')).toContainText(LABEL);

    // Zeitraumwechsel: Beispiel aus dem Ticket
    await page.getByRole('radio', { name: 'Letzte 7 Tage' }).check();
    await expect(average(page)).toHaveText(/^1,3\s+in den letzten 7 Tagen$/);

    // „Gesamt“ mit einem Tag ohne bereinigten Wert: fehlende Daten, nicht 0
    await page.getByRole('radio', { name: 'Gesamt' }).check();
    await expect(average(page)).toHaveText(/^Nicht verfügbar\s+insgesamt$/);

    // Schmaler Bildschirm: Bezeichnung, Wert und Zeitraum bleiben lesbar
    await page.setViewportSize({ width: 360, height: 800 });
    await page.getByRole('radio', { name: 'Letzte 7 Tage' }).check();
    await expect(section(page).getByRole('term').filter({ hasText: LABEL })).toBeVisible();
    await expect(average(page)).toBeVisible();
    await expect(average(page)).toHaveText(/^1,3\s+in den letzten 7 Tagen$/);
    await expectNoHorizontalScroll(page);
  });
});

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
