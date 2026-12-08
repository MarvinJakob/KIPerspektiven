// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/lib/page.ts app/frontend/src/pages/Home.tsx app/frontend/src/pages/Blog.tsx app/frontend/src/pages/Contact.tsx app/frontend/src/pages/Profile.tsx
import { expect, test } from '../support/fixtures';

// Anforderung #108: Der Browser-Tab beginnt mit „KI Perspektiven“, danach folgt der Seitenname.
// Sollwerte aus Ticket #108 (Akzeptanzkriterien und Tabelle „Seitennamen“ der Spezifikation).
// Seit #167 läuft im Browser nur noch der interne Seiten- und Sprachwechsel. Die Titel je Seite beim Direktaufruf,
// die Inhaltstitel von Beitrag und Themenseite, Ladezustände, Fehlerseite und Social-Media-Titel prüfen die Unit-Tests
// app/backend/internal/web/meta_test.go und app/frontend/src/lib/page.test.tsx.
const SITE = 'KI Perspektiven';

test('REQ-108-AC3: interner Seiten- und Sprachwechsel zeigt den Titel der Zielseite in der gewählten Sprache', async ({ page }) => {
  await page.goto('/de/blog');
  await expect(page).toHaveTitle('KI Perspektiven News');

  const footer = page.locator('footer.site-footer');
  await footer.getByRole('link', { name: 'Kontakt', exact: true }).click();
  await expect(page).toHaveURL(/\/de\/kontakt$/);
  await expect(page, 'Seitenwechsel News → Kontakt').toHaveTitle('KI Perspektiven Kontakt');

  await page.getByRole('button', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/kontakt$/);
  await expect(page, 'Sprachwechsel auf Kontakt').toHaveTitle('KI Perspektiven Contact');

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Profile', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/profil$/);
  await expect(page, 'Seitenwechsel Contact → Profile').toHaveTitle('KI Perspektiven Profile');

  await page.getByRole('link', { name: 'KI Perspektiven – home' }).click();
  await expect(page).toHaveURL(/\/en\/?$/);
  await expect(page, 'Seitenwechsel zur Startseite').toHaveTitle(SITE);
});
