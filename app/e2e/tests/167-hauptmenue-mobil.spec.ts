// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/components/Header.tsx
import { expect, test } from '../support/fixtures';

// Anforderung #167 (REQ-167-AC4): mobiles Hauptmenü der öffentlichen Webseite. Sollwerte aus DESIGN.md („Bis 650px …
// mobiles Menü“; „Button mit aria-expanded und aria-controls. Schließt bei Linkwahl …“) und app/README.md zu #93
// („Bis 650 px Breite klappt ein Menübutton Navigation und Sprachwahl auf“).
// Die weiteren Schließwege (Klick außerhalb, Esc mit Fokus) prüft app/frontend/src/components/Header.test.tsx.

test.use({ viewport: { width: 375, height: 800 } });

test('REQ-167-AC4: bei 375 px klappt der Menübutton Navigation und Sprachwahl auf; die Wahl eines Ziels öffnet die Seite und schließt das Menü', async ({ page }) => {
  await page.goto('/de');
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
  const toggle = nav.getByRole('button', { name: 'Menü', exact: true });
  const entries = [
    nav.getByRole('button', { name: 'Themen', exact: true }),
    nav.getByRole('link', { name: 'News', exact: true }),
    nav.getByRole('link', { name: 'KI Readiness', exact: true }),
    nav.getByRole('link', { name: 'Profil', exact: true }),
    nav.getByRole('group', { name: 'Sprache' }).getByRole('button', { name: 'English' }),
  ];

  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  for (const entry of entries) await expect(entry, 'geschlossen sind Navigation und Sprachwahl verborgen').toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  for (const entry of entries) await expect(entry).toBeVisible();

  await nav.getByRole('link', { name: 'Profil', exact: true }).click();
  await expect(page).toHaveURL(/\/de\/profil$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  for (const entry of entries) await expect(entry, 'nach der Wahl ist das Menü geschlossen').toBeHidden();
});
