// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/pages/Contact.tsx app/frontend/src/lib/messageLength.ts
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../support/fixtures';

// Anforderung #77: verbleibende Zeichen bei langen Kontaktnachrichten. Sollwerte aus dem Ticket:
// Grenze 5.000 Zeichen, Zähler in den letzten 500 Zeichen, Hinweis bei gekürztem Einfügen.
// Seit #167 bleibt ein Fall im Browser: Er braucht die Zwischenablage und das maxLength des echten Feldes. Die Grenzen
// des Zählers (4.499, 4.500, 5.000, leeres Feld) und die Kürzungsregel je Variante prüft
// app/frontend/src/lib/messageLength.test.ts.
const a = (n: number) => 'a'.repeat(n);
const TRUNCATED = 'Der eingefügte Text wurde gekürzt, weil eine Nachricht höchstens 5.000 Zeichen lang sein darf.';

const counter = (page: Page) => page.locator('.contact-counter');
const hint = (page: Page) => page.locator('.contact-truncated');

/** Setzt den Inhalt und stellt den Cursor ans Ende, wie nach dem Tippen. */
async function setText(field: Locator, text: string) {
  await field.fill(text);
  await field.press('Control+End');
}

/** Echtes Einfügen über die Zwischenablage (Strg+V), damit Browser und maxLength wie beim Besucher wirken. */
async function paste(page: Page, field: Locator, text: string) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await field.press('Control+V');
}

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

test('REQ-77-AC1 REQ-77-AC4: eine lange Nachricht zeigt die verbleibenden Zeichen; gekürzter eingefügter Text zeigt sofort einen Hinweis am Feld', async ({ page }) => {
  await page.goto('/de/kontakt');
  const field = page.getByLabel('Nachricht', { exact: true });
  await setText(field, a(4000));
  await expect(counter(page), 'bei 4.000 Zeichen noch kein Zähler').toHaveCount(0);
  await setText(field, a(4900));
  await expect(counter(page)).toHaveText('100 Zeichen verbleiben');
  await paste(page, field, 'z'.repeat(101));
  expect((await field.inputValue()).length).toBe(5000);
  await expect(counter(page)).toHaveText('0 Zeichen verbleiben');
  await expect(hint(page)).toHaveText(TRUNCATED);
  await expect(hint(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Vielen Dank für deine Nachricht' }), 'ohne Absenden').toHaveCount(0);

  // Tippen/Löschen ändert den Inhalt: Hinweis verschwindet.
  await field.press('Backspace');
  await expect(hint(page)).toHaveText('');
});
