// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/pages/Topic.tsx app/frontend/src/pages/Readiness.tsx app/frontend/src/pages/AuditDimension.tsx app/frontend/src/pages/AuditResult.tsx
import { readFileSync } from 'node:fs';
import type { Page, Request } from '@playwright/test';
import { completeAssessment, expect, test, type Session } from '../support/fixtures';

// Anforderung #23: KI Readiness einschätzen und Ergebnisse auswerten.
// Quelle der Dimensionen: content/topics/audit/KI Readiness.md, Abschnitt „Die Dimensionen“.
const DIMENSIONS = [
  'Strategie und Wirtschaftlichkeit',
  'Ressourcenplanung und Kompetenzen',
  'Betrieb',
  'Governance und Compliance',
  'Agenten und Prozesse',
  'Technologie und Infrastruktur',
  'Daten und Wissen',
  'Sicherheit und Zuverlässigkeit',
];
const OVERVIEW = '/de/themen/ai-audit';
const released = (JSON.parse(readFileSync(new URL('../../backend/internal/audit/content.json', import.meta.url), 'utf8')) as {
  dimensions: { slug: string; released: boolean }[];
}).dimensions;

interface Result {
  id: number;
  lang: string;
  submittedAt: string;
  ratings: { dimension: string; level: number }[];
}
const results = async (s: Session) =>
  ((await (await s.get('/api/admin/statistics/readiness-results?period=7d')).json()) as { items: Result[] }).items;

function track(page: Page) {
  const calls: Request[] = [];
  page.on('request', (r) => r.url().includes('/api/readiness-results') && calls.push(r));
  return calls;
}

// Anforderung #115: Übersicht nach Mock readiness_v1. Reihenfolge der Überschriften im Hauptinhalt laut Mock.
const OVERVIEW_HEADINGS = [
  'KI Readiness',
  'Glück, Plan oder Lernkurve?',
  'Nicht überall auf der höchsten Stufe',
  'Wo müssen wir hinschauen?',
  'Die Dimensionen im Überblick',
];

test('REQ-115-AC1 REQ-115-AC3 REQ-115-AC4 REQ-23-AC1: Übersicht in Mock-Reihenfolge, Dimensionen auf- und zuklappen, Einstieg in die Selbsteinschätzung', async ({ page, request }) => {
  const calls = track(page);
  await page.goto(OVERVIEW);
  const main = page.getByRole('main');
  const toggles = main.locator('button[aria-expanded]');
  await expect(toggles).toHaveCount(DIMENSIONS.length);
  expect(released.filter((d) => d.released)).toHaveLength(DIMENSIONS.length);

  // AC1: Hero, Fähigkeiten mit Einordnung, Dimensionen; keine weiteren Abschnitte
  await expect(main.getByRole('heading')).toHaveText([...OVERVIEW_HEADINGS, ...DIMENSIONS.map((d) => new RegExp(`^\\d?\\s*${d}\\s`))]);
  await expect(main.getByRole('heading', { level: 1 })).toHaveText('KI Readiness');

  // AC3: anfangs geschlossen, mit Nummer, Titel und Leitfrage in fester Reihenfolge
  await expect(toggles).toHaveText(DIMENSIONS.map((d, i) => new RegExp(`^\\s*${i + 1}\\s*${d}\\s+\\S.*\\?\\s*$`)));
  for (const t of await toggles.all()) await expect(t).toHaveAttribute('aria-expanded', 'false');
  const detail = (name: string) => main.getByRole('link', { name: `Reifegrade und Prüffragen: ${name}` });
  await expect(detail('Betrieb')).toBeHidden();

  // Klick öffnet; Kategorie, Beschreibung und Verweis erscheinen
  await toggles.nth(2).click();
  await expect(toggles.nth(2)).toHaveAttribute('aria-expanded', 'true');
  const panel = page.locator(`#${await toggles.nth(2).getAttribute('aria-controls')}`);
  await expect(panel).toContainText('Organisatorisch');
  await expect(panel).toContainText('Sobald wir KI dauerhaft nutzen, braucht sie Betreuung.');
  await expect(detail('Betrieb')).toBeVisible();

  // Enter und Leertaste schalten um; mehrere Einträge bleiben gleichzeitig offen
  await toggles.nth(4).focus();
  await page.keyboard.press('Enter');
  await expect(toggles.nth(4)).toHaveAttribute('aria-expanded', 'true');
  await expect(toggles.nth(2)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Space');
  await expect(toggles.nth(4)).toHaveAttribute('aria-expanded', 'false');
  await expect(detail('Agenten und Prozesse')).toBeHidden();
  await page.keyboard.press('Space');
  await expect(detail('Agenten und Prozesse')).toHaveAttribute('href', `${OVERVIEW}/agenten-und-prozesse`);
  await toggles.nth(2).click();
  await expect(toggles.nth(2)).toHaveAttribute('aria-expanded', 'false');
  await expect(detail('Betrieb')).toBeHidden();
  expect(calls, 'Aufklappen erfasst keine Bewertung').toHaveLength(0);

  // AC4: beide Startaufrufe führen zur ersten Dimension, der Detailverweis zur passenden Dimensionsseite
  const start = main.getByRole('link', { name: 'Selbsteinschätzung starten' });
  await expect(start).toHaveCount(2);
  for (const s of await start.all()) await expect(s).toHaveAttribute('href', `${OVERVIEW}/strategie-und-wirtschaftlichkeit`);
  await start.first().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(DIMENSIONS[0]);
  await expect(page.locator('.assess-steps-count')).toHaveText('0 von 8 bewertet');
  await page.goBack();
  await toggles.nth(2).click();
  await detail('Betrieb').click();
  await expect(page).toHaveURL(/\/de\/themen\/ai-audit\/betrieb$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Betrieb');

  // Nicht freigegebene oder unbekannte Dimensionen sind nicht erreichbar
  expect((await request.get('/api/audit/dimensions/gibt-es-nicht?lang=de')).status()).toBe(404);
  for (const d of released.filter((x) => !x.released)) expect((await request.get(`/api/audit/dimensions/${d.slug}?lang=de`)).status()).toBe(404);
});

test('REQ-23-AC2: Dimensionsseite zeigt Beschreibung, Prüffragen und drei Stufen ohne Vorauswahl', async ({ page }) => {
  await page.goto(`${OVERVIEW}/strategie-und-wirtschaftlichkeit`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(DIMENSIONS[0]);
  await expect(page.locator('.dim-intro p').first()).not.toBeEmpty();
  const radios = page.getByRole('radio');
  await expect(radios).toHaveCount(3);
  for (const r of await radios.all()) await expect(r).not.toBeChecked();
  for (const name of ['Einfach', 'Strukturiert', 'Intelligent']) {
    await expect(page.getByRole('heading', { name: `Prüffragen zu „${name}“` })).toBeVisible();
  }
  await expect(page.locator('.choice-questions li').first()).not.toBeEmpty();

  // „Weiter“ ist ohne Auswahl gesperrt und nennt den Grund
  await expect(page.getByRole('button', { name: 'Weiter' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Weiter' })).toHaveAccessibleDescription('Wähle einen Reifegrad, um fortzufahren.');
  await page.getByRole('radio', { name: /Intelligent/ }).check();
  await expect(page.getByRole('radio', { name: /Intelligent/ })).toBeChecked();
  await expect(page).toHaveURL(/strategie-und-wirtschaftlichkeit$/); // Auswahl allein wechselt nicht
});

test('REQ-23-AC3 REQ-23-AC4: Bewertungen bleiben beim Navigieren erhalten, unvollständige Auswertung nennt offene Dimensionen, Neuladen beginnt neu', async ({ page }) => {
  await page.goto(`${OVERVIEW}/strategie-und-wirtschaftlichkeit`);
  await page.getByRole('radio', { name: /Strukturiert/ }).check();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('radio', { name: /Einfach/ }).check();
  await expect(page.locator('.assess-steps-count')).toHaveText('2 von 8 bewertet');

  // Zurück zur ersten Dimension: die Wahl ist erhalten
  await page.getByRole('link', { name: 'Zurück' }).click();
  await expect(page.getByRole('radio', { name: /Strukturiert/ })).toBeChecked();
  // Über die Navigation zur Übersicht und wieder in die Selbsteinschätzung
  await page.getByRole('link', { name: 'KI Readiness' }).first().click();
  await expect(page).toHaveURL(new RegExp(`${OVERVIEW}$`));
  await page.getByRole('link', { name: 'Selbsteinschätzung starten' }).first().click();
  await expect(page.locator('.assess-steps-count')).toHaveText('2 von 8 bewertet');
  await expect(page.getByRole('radio', { name: /Strukturiert/ })).toBeChecked();

  // Unvollständige Auswertung (Navigation innerhalb der Anwendung)
  await page.evaluate(() => {
    history.pushState({}, '', '/de/themen/ai-audit/auswertung');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  const incomplete = page.locator('.result-incomplete');
  await expect(incomplete).toContainText('Bisher bewertet: 2 von 8');
  await expect(incomplete.getByRole('listitem')).toHaveText(DIMENSIONS.slice(2));
  await expect(page.getByRole('link', { name: 'Selbsteinschätzung fortsetzen' })).toHaveAttribute('href', '/de/themen/ai-audit/betrieb');
  await expect(page.locator('svg[role="img"]')).toHaveCount(0);
  await expect(page.locator('table.result-table')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.result-incomplete')).toContainText('Bisher bewertet: 0 von 8');
});

test('REQ-23-AC5 REQ-23-AC6: vollständige Auswertung mit Netzdiagramm, Tabelle und Ändern-Links, ohne Gesamtnote; ohne Einwilligung wird nichts übertragen', async ({ page }) => {
  const calls = track(page);
  const levels = [1, 2, 3, 1, 2, 3, 1, 2];
  const slugs = await completeAssessment(page, 'de', levels);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Auswertung der Selbsteinschätzung');
  await expect(page.getByRole('img', { name: 'Netzdiagramm deiner selbst eingeschätzten Reifegrade' })).toBeVisible();
  const rows = page.locator('table.result-table tbody tr');
  await expect(rows).toHaveCount(8);
  const names = ['Einfach', 'Strukturiert', 'Intelligent'];
  for (const [i, row] of (await rows.all()).entries()) {
    await expect(row.getByRole('rowheader')).toHaveText(`${i + 1}. ${DIMENSIONS[i]}`);
    await expect(row.getByRole('cell')).toContainText(`${levels[i]} – ${names[levels[i] - 1]}`);
    await expect(row.getByRole('link', { name: new RegExp(`^Ändern\\s*: ${DIMENSIONS[i]}$`) })).toHaveAttribute('href', `/de/themen/ai-audit/${slugs[i]}`);
  }
  await expect(page.locator('main')).not.toContainText(/Gesamtnote|Gesamtergebnis|Durchschnitt|Gesamtreifegrad/);

  // Ändern führt zur Dimension; die Änderung erscheint in der Auswertung
  await rows.nth(0).getByRole('link').click();
  await page.getByRole('radio', { name: /Intelligent/ }).check();
  await page.locator('.assess-steps a', { hasText: DIMENSIONS[7] }).click();
  await page.getByRole('button', { name: 'Auswertung anzeigen' }).click();
  await expect(rows.nth(0).getByRole('cell')).toContainText('3 – Intelligent');
  expect(calls, 'ohne Einwilligung wird nichts übertragen').toHaveLength(0);
});

test('REQ-23-AC6: mit Einwilligung wird nur das vollständige Ergebnis gespeichert, aktualisiert und beim Widerruf gelöscht', async ({ page, marketing }) => {
  const calls = track(page);
  const levels = [3, 1, 3, 1, 3, 1, 3, 3]; // Muster nur in diesem Test
  const start = Date.now() - 2_000;
  const slugs = await completeAssessment(page, 'de', levels, { consent: true });
  await expect(page.locator('.share-status')).toHaveText(/anonym gespeichert/);
  expect(calls.map((c) => c.method())).toEqual(['POST']);
  const first = calls[0].postDataJSON() as { key: string; lang: string; ratings: { dimension: string; level: number }[] };
  expect(Object.keys(first).sort()).toEqual(['key', 'lang', 'ratings']);
  expect(first.ratings).toEqual(slugs.map((s, i) => ({ dimension: s, level: levels[i] })));

  const mine = (r: Result) => Date.parse(r.submittedAt) >= start && r.ratings.map((x) => x.level).join() === levels.join();
  await expect.poll(async () => (await results(marketing)).filter(mine)).toHaveLength(1);

  // Änderung aktualisiert dasselbe Ergebnis
  await page.locator('table.result-table').getByRole('link').last().click();
  await page.getByRole('radio', { name: /Strukturiert/ }).check();
  await page.getByRole('button', { name: 'Auswertung anzeigen' }).click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1].postDataJSON().key).toBe(first.key);
  const changed = [...levels.slice(0, 7), 2];
  await expect.poll(async () => (await results(marketing)).filter((r) => r.ratings.map((x) => x.level).join() === changed.join() && Date.parse(r.submittedAt) >= start)).toHaveLength(1);
  expect((await results(marketing)).filter(mine)).toHaveLength(0);

  // Widerruf löscht
  await page.getByLabel('Ergebnis anonym für die Statistik speichern').uncheck();
  await expect(page.locator('.share-status')).toHaveText('Dein gespeichertes Ergebnis wurde gelöscht.');
  expect(calls[2].method()).toBe('DELETE');
  expect(calls[2].url()).toContain(first.key);
  expect((await results(marketing)).filter((r) => r.ratings.map((x) => x.level).join() === changed.join() && Date.parse(r.submittedAt) >= start)).toHaveLength(0);
});
