// Abdeckung: app/frontend-redaktion/src/pages/Articles.tsx app/frontend/src/pages/ArticlePreview.tsx app/frontend/src/components/ArticleView.tsx app/backend/internal/service/articles.go app/backend/internal/web/site.go
import type { Page } from '@playwright/test';
import { AUTH, expect, test, type Session } from '../support/fixtures';

// Anforderung #147: Themenartikel „Fidelity Tests“ als unveröffentlichter Entwurf im Redaktionssystem.
// Sollwerte: Spezifikation REQ-147 im Ticket und die Textvorlage des Autors (Stand 7. Dezember 2026).
// Den vollständigen Abgleich aller Absätze mit der Vorlage prüft der Go-Test TestREQ147AC2AC3….
// Anforderung #155: Die Grafiken dieses Artikels erscheinen klein, höchstens 360 Pixel hoch (REQ-155).
const api = '/api/admin/articles';
const editorial = '/redaktion/themenartikel';
const title = 'Fidelity Tests';

const expected = {
  de: {
    subtitle: 'Hält sich die KI eigentlich an das, was wir bestellt haben?',
    headings: ['Erst die Anforderung, dann der Code', 'Leitplanken für die Route', 'KI Test Pyramide²'],
    example: 'Vier Arten, sehr überzeugend falsch zu liegen',
    first: 'Beginnen wir mit der heißen Aussage',
    last: 'dass die KI nicht nach Gefühl abbiegt.',
    // Alternativtexte der Vorlage in der Reihenfolge der Bildmarkierungen.
    alts: [
      'Testpyramide mit drei Ebenen: unten Feature (Unit Tests), in der Mitte Integration und System, an der Spitze Acceptance.',
      'Die Entwicklung der Features verläuft als Pfeil nach rechts oben, links und rechts davon begrenzen Fidelity Guardrails die Route.',
      'Raute mit zwei Hälften: unten Feature mit der Spitze Technical excellence, oben Fidelity mit der Spitze User Acceptance.',
    ],
  },
} as const;
const graphics = (lang: 'de' | 'en') => ['test-pyramid', 'fidelity-guardrails', 'fidelity-diamond'].map((name) => `/artikelbild-${name}-${lang}.png`);
// REQ-155-AC1: 360 Pixel Höhe im Seitenverhältnis der Dateien (1600 × 1200, 1498 × 1050, 1440 × 912).
const smallWidths = [480, 514, 568];

interface Summary { id: number; title: string; status?: 'draft' | 'published' }

/** Der angelegte Entwurf, genau einmal in der Redaktion (REQ-147-AC1). */
async function draft(editor: Session): Promise<Summary> {
  const { items } = (await (await editor.get(api)).json()) as { items: Summary[] };
  const found = items.filter((item) => item.title === title);
  expect(found, '„Fidelity Tests“ steht genau einmal in der Redaktion').toHaveLength(1);
  expect(found[0].status).toBe('draft');
  return found[0];
}

/** Die drei Grafiken der Fassung in der Reihenfolge der Vorlage, vollständig geladen. */
async function expectGraphics(preview: Page, lang: 'de' | 'en') {
  const images = preview.locator('main article figure img');
  await expect(images).toHaveCount(3);
  for (const [index, src] of graphics(lang).entries()) {
    const image = images.nth(index);
    await expect(image).toHaveAttribute('src', src);
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)), `${src} wird ausgeliefert`).toBeGreaterThanOrEqual(1200);
    expect((await image.getAttribute('alt'))?.trim(), 'Alternativtext').toBeTruthy();
    const box = (await image.boundingBox())!;
    expect(Math.abs(box.height - 360), `REQ-155-AC1: ${src} ist ${box.height} px hoch`).toBeLessThanOrEqual(1);
    expect(Math.abs(box.width - smallWidths[index]), `REQ-155-AC1: ${src} ist ${box.width} px breit`).toBeLessThanOrEqual(1);
  }
}

test.describe('Entwurf in der Redaktion', () => {
  test.use({ storageState: AUTH.editor });
  // Der Editor warnt beim Verlassen mit ungespeicherten Eingaben (REQ-136-AC14).
  test.beforeEach(({ page }) => {
    page.on('dialog', (dialog) => void dialog.accept());
  });

  test('REQ-147-AC1/AC2/AC3/AC4/AC6, REQ-155-AC1/AC5: der Entwurf öffnet sich im Editor und erscheint in beiden Fassungen vollständig und mit kleinen Grafiken in der Vorschau', async ({ page, editor }) => {
    const { id } = await draft(editor);
    await page.goto(editorial);
    const row = page.locator('.article-directory li').filter({ has: page.getByRole('link', { name: title, exact: true }) });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Entwurf');
    await row.getByRole('link', { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`themenartikel/${id}$`));
    await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(title);
    await expect(page.getByLabel('Untertitel')).toHaveValue(expected.de.subtitle);
    await expect(page.getByLabel('Layout')).toHaveValue('wide');
    await expect(page.getByLabel('Autor').locator('option:checked')).toHaveText('Marvin Jakob');
    await expect(page.getByText('Status · Entwurf')).toBeVisible();
    const doc = page.getByRole('textbox', { name: 'Artikelinhalt' });
    for (const src of graphics('de')) await expect(doc.locator(`img[src="${src}"]`)).toHaveCount(1);
    const sizes = doc.locator('figure[data-kind="image"]').getByLabel('Größe');
    await expect(sizes).toHaveCount(3);
    for (const size of await sizes.all()) await expect(size.locator('option:checked')).toHaveText('Klein');

    // Deutsche Fassung in der Vorschau: Kopf, Abschnitte in der Reihenfolge der Vorlage, Beispielkästen, Grafiken.
    let opened = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Vorschau', exact: true }).click();
    let preview = await opened;
    const article = () => preview.locator('main article');
    await expect(article().locator('h1')).toHaveText(title);
    await expect(article()).toContainText(expected.de.subtitle);
    await expect(article().locator('.byline strong')).toHaveText('Marvin Jakob');
    await expect(article().locator('h2')).toHaveText([...expected.de.headings]);
    await expect(article().locator('figure.vc-example')).toHaveCount(2);
    await expect(article().locator('figure.vc-example figcaption')).toHaveText([expected.de.example]);
    await expect(article()).toContainText(expected.de.first);
    await expect(article()).toContainText(expected.de.last);
    await expect(article()).not.toContainText('Beispielblock');
    await expectGraphics(preview, 'de');
    for (const [index, alt] of expected.de.alts.entries()) await expect(article().locator('figure:not(.vc-example) img').nth(index)).toHaveAttribute('alt', alt);
    expect(await preview.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'kein horizontales Scrollen').toBe(true);
    await preview.close();

    // Englische Fassung: gleiche Gliederung, eigene Grafiken.
    await page.getByLabel('Sprachfassung').selectOption('en');
    await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(title);
    await expect(page.getByLabel('Untertitel')).not.toHaveValue(expected.de.subtitle);
    opened = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Vorschau', exact: true }).click();
    preview = await opened;
    await expect(preview).toHaveURL(/\/en\/vorschau\/themenartikel$/);
    await expect(article().locator('h1')).toHaveText(title);
    await expect(article().locator('h2')).toHaveCount(expected.de.headings.length);
    await expect(article().locator('figure.vc-example')).toHaveCount(2);
    await expect(article()).not.toContainText(expected.de.first);
    await expectGraphics(preview, 'en');
    await preview.close();

    // REQ-155-AC5: Auf „Volle Breite“ gestellt, füllt die Grafik wieder die Textbreite. Der Entwurf wird nicht gespeichert.
    await sizes.first().selectOption({ label: 'Volle Breite' });
    opened = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Vorschau', exact: true }).click();
    preview = await opened;
    const first = article().locator('figure:not(.vc-example) img').first();
    await first.scrollIntoViewIfNeeded();
    const textWidth = (await article().locator('.article-body p').first().boundingBox())!.width;
    await expect.poll(async () => (await first.boundingBox())!.width, 'die erste Grafik füllt die Textbreite').toBeGreaterThan(textWidth - 80);
    await preview.close();
  });
});

test('REQ-147-AC5: ohne Redaktionssitzung ist der Entwurf weder abrufbar noch auffindbar', async ({ editor, request, page }) => {
  const { id } = await draft(editor);
  for (const lang of ['de', 'en']) {
    expect((await request.get(`/${lang}/themenartikel/${id}`)).status(), `/${lang}/themenartikel/${id}`).toBe(404);
    const direct = await request.get(`/api/articles/${id}?lang=${lang}`);
    expect(direct.status(), `GET /api/articles/${id}`).toBe(404);
    expect(await direct.text()).not.toContain(expected.de.subtitle);
    const listed = (await (await request.get(`/api/articles?lang=${lang}`)).json()) as { items: Summary[] };
    expect(listed.items.map((item) => item.id)).not.toContain(id);
    expect(listed.items.map((item) => item.title)).not.toContain(title);
  }
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).not.toContain(`/themenartikel/${id}<`);
  expect(sitemap.toLowerCase()).not.toContain('fidelity');
  // Navigation, Startseite und Themenseiten nennen den Artikel nicht.
  for (const path of ['/de', '/de/themen/vibe-coding', '/de/themen/softwareentwicklung']) {
    await page.goto(path);
    await expect(page.locator('main h1')).toBeVisible();
    await page.getByRole('button', { name: 'Themen', exact: true }).click();
    await expect(page.getByRole('link', { name: /Fidelity Tests/ })).toHaveCount(0);
    await expect(page.locator(`a[href$="/themenartikel/${id}"]`)).toHaveCount(0);
  }
});
