// Abdeckung: app/frontend-redaktion/src/pages/Articles.tsx app/frontend/src/components/ArticleView.tsx app/frontend/src/pages/Topic.tsx app/backend/internal/service/articles.go
import type { Locator, Page } from '@playwright/test';
import { AUTH, expect, pngImage, test, uid, type Session } from '../support/fixtures';

// Anforderung #136: aktuelle Artikel im WYSIWYG-Editor mit Werkzeugleiste.
// Sollwerte: Spezifikation REQ-136 und die Inhalte der Artikel aus #18 und #19.
// Die Überführung der beiden Artikel und die Ablehnung unzulässiger Linkziele und Bildadressen prüfen die Go-Tests
// TestREQ136… in app/backend/internal/service/articles_wysiwyg_test.go; die öffentliche Darstellung der Artikel
// prüfen 18-vibe-coding.spec.ts und 19-softwareentwicklung.spec.ts.
const api = '/api/admin/articles';
const editorial = '/redaktion/themenartikel';
const mod = process.platform === 'darwin' ? 'Meta' : 'Control';

interface Summary { id: number; title: string }
const imported = async (editor: Session) => {
  const { items } = (await (await editor.get(api)).json()) as { items: Summary[] };
  const bySlug: Record<string, any> = {};
  for (const item of items) {
    const article = await (await editor.get(`${api}/${item.id}`)).json();
    if (article.topicSlug) bySlug[article.topicSlug] = article;
  }
  return bySlug;
};

test.describe('Redaktionsoberfläche', () => {
  test.use({ storageState: AUTH.editor });

  const content = (page: Page) => page.getByRole('textbox', { name: 'Artikelinhalt' });
  const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Formatierung' });
  const tool = (page: Page, name: string) => toolbar(page).getByRole('button', { name, exact: true });
  const save = async (page: Page, name = 'Speichern') => {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page.getByRole('status')).toContainText('gespeichert');
  };
  const articleId = async (page: Page) => {
    await expect(page).toHaveURL(/themenartikel\/\d+$/);
    return page.url().split('/').pop()!;
  };
  /** Setzt die Schreibmarke in einen leeren Absatz am Ende des Dokuments; ein beschriebener Absatz erhält einen neuen. */
  const toEnd = async (page: Page) => {
    const last = content(page).locator(':scope > p').last();
    await last.click();
    await page.keyboard.press(`${mod}+End`);
    if ((await last.innerText()).trim()) await page.keyboard.press('Enter');
  };
  const insert = (page: Page, element: string) => toolbar(page).getByLabel('Element einfügen').selectOption({ label: element });
  const slot = (block: Locator, role: string) => block.locator(`[data-role="${role}"]`);

  test('REQ-136-AC5/AC12: Öffnen und Speichern ohne Änderung lässt den gespeicherten Inhalt gleich', async ({ page, editor }) => {
    const articles = await imported(editor);
    const legacy = { title: 'Bestand ' + uid(), subtitle: 'Unterzeile', blocks: [
      { kind: 'paragraph', text: 'Anfang\nzweite Zeile' }, { kind: 'h1', text: 'Abschnitt' }, { kind: 'h2', text: 'Teil' }, { kind: 'h3', text: 'Detail' },
      { kind: 'info', text: 'Merksatz' }, { kind: 'quote', text: 'Wortlaut', attribution: 'Ada' },
      { kind: 'ordered', items: [{ title: 'A', description: 'Eins' }, { title: 'B' }] }, { kind: 'unordered', items: [{ title: 'C' }] },
    ] };
    // Kopien der überführten Artikel: Die Originale bleiben für parallele Tests unverändert.
    const cases = [
      { de: { ...articles['vibe-coding'].de, title: 'Kopie ' + uid() }, en: articles['vibe-coding'].en },
      { de: { ...articles['softwareentwicklung'].de, title: 'Kopie ' + uid() }, en: articles['softwareentwicklung'].en },
      { de: legacy },
    ];
    for (const body of cases) {
      const created = await editor.send('POST', api, { ...body, status: 'draft' });
      expect(created.status()).toBe(201);
      const { id } = await created.json();
      try {
        await page.goto(`${editorial}/${id}`);
        await expect(content(page)).toContainText(body.de.blocks[0].text.split('\n')[0]);
        if (body.en) {
          // Auch die zweite Fassung einmal anzeigen, bevor gespeichert wird.
          await page.getByLabel('Sprachfassung').selectOption('en');
          await expect(page.getByLabel('Titel', { exact: true })).toHaveValue(body.en.title);
        }
        await save(page);
        const stored = await (await editor.get(`${api}/${id}`)).json();
        expect(stored.de).toEqual(body.de);
        expect(stored.en).toEqual(body.en);
      } finally {
        await editor.send('DELETE', `${api}/${id}`);
      }
    }
  });

  test('REQ-136-AC6–AC10/AC13: Schreiben und Formatieren mit Werkzeugleiste und Tastenkürzeln', async ({ page, editor }) => {
    await page.goto(editorial + '/neu');
    const title = 'WYSIWYG ' + uid();
    await page.getByLabel('Titel', { exact: true }).fill(title);
    const doc = content(page);
    // REQ-136-AC7: Elemente der Werkzeugleiste in ihrer Reihenfolge.
    await expect(toolbar(page).getByRole('button')).toHaveText([
      'Fett', 'Kursiv', 'Unterstrichen', 'Link', 'Bild', 'Aufzählung', 'Nummerierte Liste', 'Zitat', 'Infobox', 'Element entfernen', 'Rückgängig', 'Wiederholen',
    ], { useInnerText: false });
    await expect(toolbar(page).getByLabel('Stil')).toBeVisible();
    await expect(toolbar(page).getByLabel('Element einfügen')).toBeVisible();

    await doc.click();
    await page.keyboard.type('Kopfzeile');
    await toolbar(page).getByLabel('Stil').selectOption({ label: 'Überschrift 1' });
    await expect(doc.locator('h2')).toHaveText('Kopfzeile');
    await doc.locator('h2').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await expect(toolbar(page).getByLabel('Stil')).toHaveValue('paragraph');
    await page.keyboard.type('Normal ');
    await page.keyboard.press(`${mod}+b`);
    await expect(tool(page, 'Fett')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.type('fett');
    await page.keyboard.press(`${mod}+b`);
    await expect(tool(page, 'Fett')).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.type(' ');
    await tool(page, 'Kursiv').click();
    await expect(tool(page, 'Kursiv')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.type('kursiv');
    await page.keyboard.press(`${mod}+i`);
    await page.keyboard.type(' ');
    await page.keyboard.press(`${mod}+u`);
    await expect(tool(page, 'Unterstrichen')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.type('unter');
    // Tastaturbedienung der Leiste: Schaltfläche fokussieren und mit der Eingabetaste auslösen.
    await tool(page, 'Unterstrichen').focus();
    await page.keyboard.press('Enter');
    await expect(tool(page, 'Unterstrichen')).toHaveAttribute('aria-pressed', 'false');
    // Die Schreibmarke steht danach wieder im Text.
    await page.keyboard.type(' Linktext');
    await page.keyboard.press(`Shift+${mod}+ArrowLeft`);

    // REQ-136-AC9: unzulässige Adresse ergibt eine Meldung und keinen Link.
    await tool(page, 'Link').click();
    await page.getByLabel('Linkadresse').fill('javascript:alert(1)');
    await page.getByRole('button', { name: 'Link übernehmen' }).click();
    await expect(page.getByRole('alert')).toContainText('https://');
    await expect(doc.locator('a')).toHaveCount(0);
    await page.getByLabel('Linkadresse').fill('https://example.org/ziel');
    await page.getByRole('button', { name: 'Link übernehmen' }).click();
    await expect(doc.locator('a[href="https://example.org/ziel"]')).toHaveText('Linktext');
    await expect(doc.locator('strong')).toHaveText('fett');
    await expect(doc.locator('em')).toHaveText('kursiv');
    await expect(doc.locator('u')).toHaveText('unter');

    // Rückgängig und Wiederholen per Tastenkürzel und Schaltfläche.
    await toEnd(page);
    await page.keyboard.type('Tippfehler');
    await expect(doc).toContainText('Tippfehler');
    await page.keyboard.press(`${mod}+z`);
    await expect(doc).not.toContainText('Tippfehler');
    await page.keyboard.press(`${mod}+Shift+z`);
    await expect(doc).toContainText('Tippfehler');
    await tool(page, 'Rückgängig').click();
    await expect(doc).not.toContainText('Tippfehler');
    await tool(page, 'Wiederholen').click();
    await expect(doc).toContainText('Tippfehler');
    await tool(page, 'Rückgängig').click();

    await toEnd(page);
    await tool(page, 'Aufzählung').click();
    await page.keyboard.type('Punkt A');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Punkt B');
    await expect(doc.locator('ul > li')).toHaveCount(2);
    await toEnd(page);
    await tool(page, 'Nummerierte Liste').click();
    await page.keyboard.type('Schritt 1');
    await expect(doc.locator('ol > li')).toHaveText('Schritt 1');
    await toEnd(page);
    await tool(page, 'Zitat').click();
    await page.keyboard.type('Ein Zitat');
    const quote = doc.locator('[data-kind="quote"]');
    await slot(quote, 'source').click();
    await page.keyboard.type('Ada');
    await expect(quote.locator('blockquote')).toHaveText('Ein Zitat');
    await toEnd(page);
    await tool(page, 'Infobox').click();
    await page.keyboard.type('Merksatz');
    await expect(doc.locator('aside')).toHaveText('Merksatz');

    // REQ-136-AC10: abgelehnter Upload meldet sich verständlich, Eingaben bleiben erhalten.
    await toEnd(page);
    await page.getByLabel('Bilddatei').setInputFiles({ name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('kein Bild') });
    await expect(page.getByRole('alert')).toContainText('Dateityp');
    await expect(doc.locator('aside')).toHaveText('Merksatz');
    await expect(doc.locator('img')).toHaveCount(0);
    await page.getByLabel('Bilddatei').setInputFiles({ name: 'bild.png', mimeType: 'image/png', buffer: pngImage() });
    const figure = doc.locator('figure[data-kind="image"]');
    await expect(figure.locator('img')).toBeVisible();
    // Ohne Alternativtext wird nicht gespeichert.
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('Alternativtext');
    await expect(page).toHaveURL(/themenartikel\/neu$/);
    await figure.getByLabel('Alternativtext').fill('Grafik');
    await figure.getByLabel('Bildunterschrift').fill('Skizze');

    await save(page, 'Veröffentlichen');
    const id = await articleId(page);
    try {
      const stored = await (await editor.get(`${api}/${id}`)).json();
      const image = stored.de.blocks.find((b: { kind: string }) => b.kind === 'image');
      expect(image.src).toMatch(/^\/media\/[0-9a-f]{32}-960\.(jpg|png)$/);
      expect(stored.de.blocks).toEqual([
        { kind: 'h1', text: 'Kopfzeile' },
        { kind: 'paragraph', text: 'Normal fett kursiv unter Linktext', spans: [
          { start: 7, end: 11, bold: true }, { start: 12, end: 18, italic: true }, { start: 19, end: 24, underline: true },
          { start: 25, end: 33, href: 'https://example.org/ziel' },
        ] },
        { kind: 'unordered', items: [{ title: 'Punkt A' }, { title: 'Punkt B' }] },
        { kind: 'ordered', items: [{ title: 'Schritt 1' }] },
        { kind: 'quote', text: 'Ein Zitat', attribution: 'Ada' },
        { kind: 'info', text: 'Merksatz' },
        { ...image, alt: 'Grafik', caption: 'Skizze' },
      ]);
      // REQ-136-AC8: Nach erneutem Öffnen und öffentlich ist die Formatierung erhalten.
      await page.reload();
      await expect(content(page).locator('a[href="https://example.org/ziel"]')).toHaveText('Linktext');
      await expect(content(page).locator('figure[data-kind="image"]').getByLabel('Alternativtext')).toHaveValue('Grafik');
      await page.goto(`/de/themenartikel/${id}`);
      const article = page.locator('main article');
      await expect(article.locator('h2')).toHaveText('Kopfzeile');
      await expect(article.locator('p strong')).toHaveText('fett');
      await expect(article.locator('p em')).toHaveText('kursiv');
      await expect(article.locator('p u')).toHaveText('unter');
      await expect(article.locator('p a[href="https://example.org/ziel"]')).toHaveText('Linktext');
      await expect(article.locator('ul > li')).toHaveText(['Punkt A', 'Punkt B']);
      await expect(article.locator('ol > li')).toHaveText('Schritt 1');
      await expect(article.locator('blockquote')).toHaveText('Ein Zitat');
      await expect(article.locator('aside')).toHaveText('Merksatz');
      await expect(article.getByRole('img', { name: 'Grafik' })).toBeVisible();
      await expect(article.locator('figcaption').filter({ hasText: 'Skizze' })).toBeVisible();
    } finally {
      await editor.send('DELETE', `${api}/${id}`);
    }
  });

  test('REQ-136-AC9/AC11: Layout-Elemente einfügen, Link ändern und entfernen', async ({ page, editor }) => {
    await page.goto(editorial + '/neu');
    await page.getByLabel('Titel', { exact: true }).fill('Layout ' + uid());
    await page.getByLabel('Layout').selectOption({ label: 'Magazin' });
    const doc = content(page);
    await doc.click();
    await page.keyboard.type('Vorspann');
    await toolbar(page).getByLabel('Stil').selectOption({ label: 'Einleitung' });
    await expect(doc.locator('p.article-lead')).toHaveText('Vorspann');

    const fill = async (block: Locator, values: Record<string, string>) => {
      for (const [role, value] of Object.entries(values)) {
        await slot(block, role).click();
        await page.keyboard.type(value);
      }
    };
    await toEnd(page);
    await insert(page, 'Abschnittsübersicht');
    await toEnd(page);
    await insert(page, 'Nummerierter Abschnitt');
    await fill(doc.locator('[data-kind="section"]').first(), { eyebrow: 'Erstens', heading: 'Erste Überschrift', body: 'Inhalt eins' });
    await toEnd(page);
    await insert(page, 'Nummerierter Abschnitt');
    await fill(doc.locator('[data-kind="section"]').nth(1), { eyebrow: 'Zweitens', heading: 'Zweite Überschrift', body: 'Inhalt zwei' });
    // Die Übersicht im Editor nennt die Abschnitte fortlaufend nummeriert.
    await expect(doc.locator('[data-kind="outline"] li')).toHaveText(['01 Erstens Erste Überschrift', '02 Zweitens Zweite Überschrift']);
    await toEnd(page);
    await insert(page, 'Beispielkasten');
    await fill(doc.locator('[data-kind="example"]'), { label: 'Beispiel', text: 'Ein Fall' });
    await toEnd(page);
    await insert(page, 'Kernaussage');
    await page.keyboard.type('Wird entfernt');
    await expect(doc.locator('[data-kind="statement"]')).toHaveCount(1);
    await tool(page, 'Element entfernen').click();
    await expect(doc.locator('[data-kind="statement"]')).toHaveCount(0);
    await toEnd(page);
    await insert(page, 'Kernaussage');
    await page.keyboard.type('Merke');
    await toEnd(page);
    await insert(page, 'Verweis');
    const related = doc.locator('[data-kind="related"]');
    await fill(related, { label: 'Weiterlesen', title: 'Zum Thema' });
    await tool(page, 'Link').click();
    await page.getByLabel('Linkadresse').fill('/de/themen/vibe-coding');
    await page.getByRole('button', { name: 'Link übernehmen' }).click();
    await toEnd(page);
    await insert(page, 'Zitatüberschrift');
    await fill(doc.locator('[data-kind="quoteheading"]'), { text: '„So!“', source: '– Quelle' });
    await toEnd(page);
    await insert(page, 'Fazit-Box');
    await fill(doc.locator('[data-kind="conclusion"]'), { eyebrow: 'Fazit', heading: 'Schluss', body: 'Ende' });
    await toEnd(page);
    await insert(page, 'Aufruf');
    const cta = doc.locator('[data-kind="cta"]');
    await fill(cta, { heading: 'Frage?', text: 'Schreib mir.', button: 'Zum Formular' });
    await tool(page, 'Link').click();
    await page.getByLabel('Linkadresse').fill('/de/kontakt');
    await page.getByRole('button', { name: 'Link übernehmen' }).click();

    // Link im Fließtext setzen, ändern und wieder entfernen.
    await doc.locator('p.article-lead').click();
    await page.keyboard.press('End');
    await page.keyboard.press(`Shift+${mod}+ArrowLeft`);
    await tool(page, 'Link').click();
    await page.getByLabel('Linkadresse').fill('mailto:info@example.org');
    await page.getByRole('button', { name: 'Link übernehmen' }).click();
    await expect(doc.locator('p.article-lead a')).toHaveAttribute('href', 'mailto:info@example.org');
    await doc.locator('p.article-lead a').click();
    await tool(page, 'Link').click();
    await expect(page.getByLabel('Linkadresse')).toHaveValue('mailto:info@example.org');
    await page.getByLabel('Linkadresse').fill('/de/blog');
    await page.getByRole('button', { name: 'Link übernehmen' }).click();
    await expect(doc.locator('p.article-lead a')).toHaveAttribute('href', '/de/blog');
    await doc.locator('p.article-lead a').click();
    await tool(page, 'Link').click();
    await page.getByRole('button', { name: 'Link entfernen' }).click();
    await expect(doc.locator('p.article-lead a')).toHaveCount(0);

    await save(page, 'Veröffentlichen');
    const id = await articleId(page);
    try {
      const stored = await (await editor.get(`${api}/${id}`)).json();
      expect(stored.de.layout).toBe('magazine');
      expect(stored.de.blocks).toEqual([
        { kind: 'lead', text: 'Vorspann' }, { kind: 'outline' },
        { kind: 'section', eyebrow: 'Erstens', text: 'Erste Überschrift', blocks: [{ kind: 'paragraph', text: 'Inhalt eins' }] },
        { kind: 'section', eyebrow: 'Zweitens', text: 'Zweite Überschrift', blocks: [{ kind: 'paragraph', text: 'Inhalt zwei' }] },
        { kind: 'example', label: 'Beispiel', text: 'Ein Fall' }, { kind: 'statement', text: 'Merke' },
        { kind: 'related', label: 'Weiterlesen', text: 'Zum Thema', href: '/de/themen/vibe-coding' },
        { kind: 'quoteheading', text: '„So!“', attribution: '– Quelle' },
        { kind: 'conclusion', eyebrow: 'Fazit', text: 'Schluss', blocks: [{ kind: 'paragraph', text: 'Ende' }] },
        { kind: 'cta', text: 'Frage?', description: 'Schreib mir.', label: 'Zum Formular', href: '/de/kontakt' },
      ]);
      await page.goto(`/de/themenartikel/${id}`);
      await expect(page.locator('.vc-number')).toHaveText(['01', '02']);
      await expect(page.locator('.vc-index a')).toHaveText([/01\s*Erstens\s*Erste Überschrift/, /02\s*Zweitens\s*Zweite Überschrift/]);
      await page.locator('.vc-index a').nth(1).click();
      await expect(page.locator('section.vc-perspective').nth(1)).toBeFocused();
      await expect(page.locator('figure.vc-example figcaption')).toHaveText('Beispiel');
      await expect(page.locator('blockquote.vc-quote')).toHaveText('Merke');
      await expect(page.locator('a.related-link')).toHaveAttribute('href', '/de/themen/vibe-coding');
      await expect(page.locator('h2.quote-heading small')).toHaveText('– Quelle');
      await expect(page.locator('section.vc-conclusion h2')).toHaveText('Schluss');
      await expect(page.locator('section.opinion a')).toHaveAttribute('href', '/de/kontakt');
      await page.locator('a.related-link').click();
      await expect(page).toHaveURL(/\/de\/themen\/vibe-coding$/);
    } finally {
      await editor.send('DELETE', `${api}/${id}`);
    }
  });
});
