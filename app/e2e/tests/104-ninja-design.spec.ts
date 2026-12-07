// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/src/typography.css app/frontend/src/styles.css
import { expect, test } from '../support/fixtures';

// Anforderung #104: Ninja-Design. Farben und Tokens wurden bei der Umsetzung einmalig nachgewiesen (Ticket #104); der Wechsel der
// Darstellung ist Feature von 16-darstellung.spec.ts. Hier bleibt die Zusage zum Datenschutz: keine Schriften von Dritten.
test('REQ-104-AC6: Schriften kommen ausschließlich als WOFF2 vom eigenen Server', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/de/themen/vibe-coding');
  await page.evaluate(() => document.fonts.ready);
  await expect
    .poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family.replace(/"/g, '')}/${f.style}`).sort()))
    .toEqual(expect.arrayContaining(['Playfair Display/italic', 'Playfair Display/normal', 'Source Sans 3/normal']));
  const fonts = requests.filter((u) => /\.(woff2?|ttf|otf|eot)(\?|$)/.test(u));
  expect(fonts.length, 'Schriftdateien geladen').toBeGreaterThanOrEqual(3);
  for (const u of fonts) {
    expect(new URL(u).origin, u).toBe(origin);
    expect(u, 'nur WOFF2').toMatch(/\.woff2(\?|$)/);
  }
  expect(requests.filter((u) => new URL(u).origin !== origin && !u.startsWith('data:')), 'keine fremden Hosts').toEqual([]);
  expect(requests.filter((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toEqual([]);
});
