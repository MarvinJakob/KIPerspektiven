// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/components/AccountMenu.tsx app/frontend-redaktion/src/pages/Login.tsx
import type { BrowserContext, Page } from '@playwright/test';
import { ACCOUNTS, AUTH, expect, test } from '../support/fixtures';

// Anforderung #121: Das Kontosymbol öffnet ein Menü mit Link zur Anmeldeseite der Redaktion. Es löst den
// Anmeldedialog aus #109 und #114 ab; REQ-109-AC4 (Direktaufruf von /redaktion) gilt weiter und wird hier mitgeprüft.
// Sollwerte stammen aus dem Ticket (Tabelle „Aufbau des Menüs“, „Fläche und Lage“, Akzeptanzkriterien).
// Anforderung #130 streicht Hinweis und Trennlinie aus dem Menü (REQ-130-AC1 bis -AC4); die Anmeldeseite behält
// ihren Einleitungstext (REQ-130-AC5).
// Englische Texte, den zugänglichen Namen des Eintrags, die einzelnen Schließwege und das Zusammenspiel mit den
// anderen Menüs prüft app/frontend/src/components/AccountMenu.test.tsx, die Startseite je Rolle
// app/backend/internal/web/editorial_direct_test.go. Lage und Fläche des Menüs je Breite und Farbschema wurden bei
// der Umsetzung einmalig nachgewiesen (Tickets #121 und #130).
// Anforderung #167 ergänzt den Anmeldetest um die Anmeldung mit falschem Passwort (REQ-167-AC1) und das Abmelden
// (REQ-167-AC3). Die Sperre nach Fehlversuchen prüfen die Go-Tests in app/backend/internal/http/auth_test.go.

const TEXT = {
  account: 'Anmeldung für die Redaktion',
  label: 'Redaktion',
  title: 'Anmelden',
  desc: 'Zur Anmeldeseite der Redaktion',
} as const;

/** Bis #130 Hinweis im Kontomenü; steht seitdem nur noch als Einleitung auf der Anmeldeseite (REQ-130-AC5). */
const SIGN_IN_INTRO = 'Der Zugang ist Mitgliedern der Redaktion vorbehalten. Konten richtet die Administration ein.';

/** Meldung des Backends bei falschen Zugangsdaten (app/api/openapi.yaml); die Anmeldeseite ergänzt einen Hinweis. */
const WRONG_CREDENTIALS = 'E-Mail-Adresse oder Passwort ist falsch, oder das Konto ist deaktiviert.';

/** Startseite der Redaktion für Redakteure (Rollentabelle aus #64). */
const EDITOR_START = /\/redaktion$/;
const SIGN_IN = /\/redaktion\/anmelden$/;

const ui = (page: Page) => {
  const account = page.getByRole('button', { name: TEXT.account });
  // Das Menü selbst ordnet aria-controls dem Kontosymbol zu (REQ-121-AC6), siehe expectOpen.
  return { account, link: page.locator('.site-header').getByRole('link', { name: /^Anmelden/ }) };
};

type Marked = { __seite121?: boolean };
/** Die Marke am geladenen Dokument überlebt nur, solange die Seite nicht neu geladen oder verlassen wird. */
const stillSamePage = async (page: Page, url: string) => {
  expect(page.url(), 'URL bleibt erhalten').toBe(url);
  expect(await page.evaluate(() => (window as unknown as Marked).__seite121), 'Seite wurde nicht neu geladen oder verlassen').toBe(true);
};
const sessionCookie = async (context: BrowserContext) => (await context.cookies()).find((c) => c.name === 'ki_session');

async function openPage(page: Page, path = '/de/blog') {
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => void ((window as unknown as Marked).__seite121 = true));
  return page.url();
}

/** Das Menü ist vollständig eingeblendet (Deckkraft 1), nicht nur im DOM vorhanden. */
async function expectOpen(page: Page) {
  const { account, link } = ui(page);
  await expect(account).toHaveAttribute('aria-expanded', 'true');
  await expect(link).toBeVisible();
  const id = await account.getAttribute('aria-controls');
  await expect.poll(() => page.evaluate((i) => getComputedStyle(document.getElementById(i!)!).opacity, id)).toBe('1');
  return page.locator(`[id="${id}"]`);
}
async function expectClosed(page: Page) {
  const { account, link } = ui(page);
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  await expect(link).toBeHidden();
}

/** Sendet die Anmeldung; `503` (Passwortprüfung ausgelastet, #138) zählt nicht als Fehlversuch und wird wiederholt. */
async function submitLogin(page: Page, submit: () => Promise<void>) {
  for (let i = 0; ; i++) {
    const res = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/auth/login' && r.request().method() === 'POST');
    await submit();
    const status = (await res).status();
    if (status !== 503 || i >= 10) return status;
    await page.waitForTimeout(1000);
  }
}

test('REQ-130-AC1 REQ-121-AC1 REQ-121-AC3 REQ-121-AC6: Kontosymbol öffnet das Menü auf derselben Seite ohne Sitzungsabfrage; Klick außerhalb und Esc schließen es', async ({ page, context }) => {
  const authCalls: string[] = [];
  page.on('request', (r) => {
    const { pathname } = new URL(r.url());
    if (pathname.startsWith('/api/auth')) authCalls.push(`${r.method()} ${pathname}`);
  });
  const url = await openPage(page);
  const { account, link } = ui(page);
  await expect(account).toHaveAttribute('aria-expanded', 'false');
  await expect(link, 'geschlossen ist der Eintrag nicht sichtbar').toBeHidden();

  // REQ-130-AC1: genau Kennzeile, Eintrag und Zeile darunter
  await account.click();
  const menu = await expectOpen(page);
  await expect(menu).toHaveText(new RegExp(`^\\s*${TEXT.label}\\s*${TEXT.title}\\s*${TEXT.desc}\\s*$`));
  await stillSamePage(page, url);

  // AC1: Die Seite dahinter bleibt bedienbar. Der Klick erreicht den Schalter und schließt als Klick außerhalb das Menü (AC3).
  await page.getByRole('button', { name: 'Dunkle Darstellung' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expectClosed(page);

  // AC6: per Enter geöffnet liegt der Fokus auf „Anmelden“; AC3: Esc gibt ihn an das Symbol zurück
  await account.focus();
  await page.keyboard.press('Enter');
  await expectOpen(page);
  await expect(link).toBeFocused();
  await page.keyboard.press('Escape');
  await expectClosed(page);
  await expect(account).toBeFocused();

  await stillSamePage(page, url);
  expect(authCalls, 'weder Sitzungsabfrage noch Anmeldung').toEqual([]);
  expect(await sessionCookie(context), 'kein Sitzungscookie').toBeUndefined();
});

test('REQ-130-AC5 REQ-121-AC4 REQ-121-AC9 REQ-109-AC4 REQ-167-AC1 REQ-167-AC3: „Anmelden“ führt im selben Tab zur Anmeldeseite; ein falsches Passwort wird abgewiesen, das richtige führt zur Startseite der Rolle, „Abmelden“ beendet die Sitzung', async ({ page, context, playwright, baseURL, ip }) => {
  // REQ-109-AC4, REQ-121-AC9: Direktaufruf ohne Sitzung zeigt die eigenständige Anmeldeseite
  await page.goto('/redaktion');
  await expect(page).toHaveURL(SIGN_IN);
  await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
  await expect(page.locator('.site-header')).toHaveCount(0);
  expect((await page.request.get('/api/admin/posts')).status(), 'Redaktionsfunktion ist ohne Sitzung geschützt').toBe(401);

  // REQ-121-AC9: Das Kontosymbol zeigt keine Felder für Zugangsdaten
  await openPage(page);
  const { account, link } = ui(page);
  await account.click();
  await expectOpen(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('input[type="password"], input[type="email"]')).toHaveCount(0);

  // REQ-121-AC4
  await link.click();
  await expect(page).toHaveURL(SIGN_IN);
  expect(context.pages(), 'kein neuer Tab').toHaveLength(1);
  await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
  // REQ-130-AC5: Der Einleitungstext unter der Überschrift bleibt.
  await expect(page.locator('h1 + p'), 'Einleitung der Anmeldeseite').toHaveText(SIGN_IN_INTRO);
  expect(await sessionCookie(context), 'der Weg zur Anmeldeseite setzt kein Sitzungscookie').toBeUndefined();

  // REQ-167-AC1: richtige E-Mail-Adresse mit falschem Passwort
  const submit = () => page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByLabel('E-Mail-Adresse').fill(ACCOUNTS.editor.email);
  await page.getByLabel('Passwort', { exact: true }).fill(`${ACCOUNTS.editor.password}-falsch`);
  expect(await submitLogin(page, submit), 'Anmeldung mit falschem Passwort').toBe(401);
  await expect(page.getByRole('alert')).toContainText(WRONG_CREDENTIALS);
  await expect(page, 'die Anmeldeseite bleibt geöffnet').toHaveURL(SIGN_IN);
  await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
  expect((await page.request.get('/api/auth/me')).status(), 'nach dem Fehlversuch besteht keine Sitzung').toBe(401);

  await page.getByLabel('Passwort', { exact: true }).fill(ACCOUNTS.editor.password);
  expect(await submitLogin(page, submit)).toBe(200);
  await expect(page).toHaveURL(EDITOR_START);
  expect((await page.request.get('/api/admin/posts')).status(), 'Redaktionsfunktion ist nach der Anmeldung nutzbar').toBe(200);

  // REQ-167-AC3: „Abmelden“ führt zur Anmeldeseite. Die bisherige Sitzung gilt auch dann nicht mehr, wenn ihr
  // Cookie erneut gesendet wird: Der Browser hat es gelöscht, deshalb sendet es ein eigener Kontext.
  const session = (await sessionCookie(context))!;
  expect(session, 'Sitzungscookie nach der Anmeldung').toBeDefined();
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page).toHaveURL(SIGN_IN);
  await expect(page.getByRole('heading', { level: 1, name: 'Anmelden' })).toBeVisible();
  expect(await sessionCookie(context), 'der Browser hat das Sitzungscookie gelöscht').toBeUndefined();
  const previous = await playwright.request.newContext({ baseURL, storageState: { cookies: [session], origins: [] }, extraHTTPHeaders: { 'X-Forwarded-For': ip } });
  try {
    for (const path of ['/api/auth/me', '/api/admin/posts']) {
      expect((await previous.get(path)).status(), `bisherige Sitzung bei ${path}`).toBe(401);
    }
  } finally {
    await previous.dispose();
  }
});

test.describe('mit Redaktionssitzung', () => {
  test.use({ storageState: AUTH.editor });

  test('REQ-130-AC4 REQ-121-AC5: mit Sitzung erscheint dasselbe Menü; „Anmelden“ führt ohne Eingabe zur Startseite der Rolle', async ({ page }) => {
    expect((await page.request.get('/api/auth/me')).status(), 'Voraussetzung: gültige Sitzung').toBe(200);
    const url = await openPage(page);
    const { account, link } = ui(page);
    await account.click();
    const menu = await expectOpen(page);
    await expect(menu).toHaveText(new RegExp(`^\\s*${TEXT.label}\\s*${TEXT.title}\\s*${TEXT.desc}\\s*$`));
    await stillSamePage(page, url);

    await link.click();
    await expect(page).toHaveURL(EDITOR_START);
    await expect(page.getByLabel('Passwort', { exact: true }), 'keine erneute Eingabe').toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Keine Berechtigung' })).toHaveCount(0);
  });
});
