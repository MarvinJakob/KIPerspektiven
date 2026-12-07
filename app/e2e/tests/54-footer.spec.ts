// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/App.tsx
import { expect, test } from '../support/fixtures';

// Anforderung #54: Öffentlicher Footer nach der Mock-Variante „Kompakt mit Themen“ (.mock/footer/index.html).
// Texte, Reihenfolgen und Pfade beider Sprachen prüft app/frontend/src/components/footer.test.ts.
const TOPICS = [
  ['KI in der Softwareentwicklung', '/de/themen/softwareentwicklung'],
  ['KI Readiness', '/de/themen/ai-audit'],
  ['Vibe Coding', '/de/themen/vibe-coding'],
] as const;
const PAGES = [
  ['News', '/de/blog'],
  ['Kontakt', '/de/kontakt'],
  ['Impressum', '/de/impressum'],
  ['Datenschutz', '/de/datenschutz'],
  ['KI Perspektiven', '/de'],
] as const;

test('REQ-54-AC3: Themen-, Seiten- und Markenlinks mit Ziel in derselben Sprache', async ({ page }) => {
  await page.goto('/de/kontakt');
  const footer = page.locator('footer.site-footer');
  await footer.scrollIntoViewIfNeeded();
  await expect(footer.getByRole('navigation', { name: 'Themen' }).getByRole('link')).toHaveText(TOPICS.map(([label]) => label));
  for (const [label, path] of [...TOPICS, ...PAGES]) {
    const link = footer.getByRole('link', { name: label, exact: true });
    await expect(link, `Link „${label}“`).toHaveCount(1);
    await expect(link).toHaveAttribute('href', path);
    await expect(link).not.toHaveAttribute('target', /.+/);
  }

  await footer.getByRole('link', { name: TOPICS[0][0], exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${TOPICS[0][1]}$`));
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});
