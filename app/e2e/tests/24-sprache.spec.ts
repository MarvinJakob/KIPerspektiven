// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/App.tsx
import type { Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

// Anforderung #24: Öffentliche Webseite zwischen Deutsch und Englisch umstellen.
// REQ-24-AC5 (fehlende Übersetzungen) prüfen 20-blog.spec.ts (Beitrag) und 23-readiness.spec.ts (Readiness-Inhalte).
// REQ-24-AC4 (gespeicherte Wahl mit Einwilligung beim Einstieg über /) prüft seit #167 allein REQ-78-AC3 in
// 78-speicherwahl.spec.ts.
const browserLanguages = (page: Page, langs: string[]) =>
  page.addInitScript((l) => Object.defineProperty(navigator, 'languages', { get: () => l }), langs);

test('REQ-24-AC1: das Präfix /en bestimmt die Sprache bei deutscher Browsersprache', async ({ page }) => {
  await page.goto('/en/blog');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Topics' })).toBeVisible();
});

test('REQ-24-AC2: Sprachwechsel öffnet dieselbe Unterseite und übersetzt Navigation und Schaltflächen', async ({ page }) => {
  await page.goto('/de/kontakt');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/kontakt$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Contact');
  await expect(page.getByRole('button', { name: 'Send message' })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('link', { name: 'AI Readiness' })).toHaveAttribute('href', '/en/themen/ai-audit');
  await expect(nav.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/en/profil');

  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page).toHaveURL(/\/de\/kontakt$/);
  await expect(page.getByRole('button', { name: 'Nachricht senden' })).toBeVisible();
});

test('REQ-24-AC3: erste unterstützte Browsersprache, sonst Deutsch', async ({ page }) => {
  await browserLanguages(page, ['fr-FR', 'en-GB', 'de-DE']);
  await page.goto('/');
  await expect(page).toHaveURL(/\/en\/?$/);
  await page.context().clearCookies();

  const other = await page.context().newPage();
  await browserLanguages(other, ['fr-FR', 'es-ES']);
  await other.goto('/');
  await expect(other).toHaveURL(/\/de\/?$/);
});
