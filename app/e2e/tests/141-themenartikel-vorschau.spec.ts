// Abdeckung: app/frontend-redaktion/src/pages/Articles.tsx app/frontend/src/pages/ArticlePreview.tsx app/frontend/src/components/ArticleView.tsx app/backend/internal/service/articles.go app/backend/internal/web/site.go
import type { Page } from '@playwright/test';
import { AUTH, expect, pngImage, test, uid, type Session } from '../support/fixtures';

// Anforderung #141: Vorschau für Themenartikel vor der Veröffentlichung.
// Sollwerte: Spezifikation REQ-141 im Ticket. Maßstab für die Darstellung ist die öffentliche Artikelseite (#136).
const api = '/api/admin/articles';
const previewApi = `${api}/preview`;
const editorial = '/redaktion/themenartikel';
const previewPath = (lang: 'de' | 'en') => `/${lang}/vorschau/themenartikel`;

interface Text { title: string; subtitle?: string; layout?: 'column' | 'wide' | 'magazine'; blocks: unknown[] }
interface Article { id: number; status: 'draft' | 'published'; authorId: number; de: Text; en?: Text; updated?: string }

const paragraph = (text: string) => ({ kind: 'paragraph', text });

/** Legt Entwürfe über die API an und löscht sie nach dem Test wieder. */
function drafts(editor: Session) {
  const created: number[] = [];
  return {
    async create(de: Text, en?: Text, authorId?: number): Promise<Article> {
      const res = await editor.send('POST', api, { status: 'draft', de, ...(en ? { en } : {}), ...(authorId ? { authorId } : {}) });
      expect(res.status(), await res.text()).toBe(201);
      const article = (await res.json()) as Article;
      created.push(article.id);
      return article;
    },
    async read(id: number): Promise<Article> {
      const res = await editor.get(`${api}/${id}`);
      expect(res.status()).toBe(200);
      return (await res.json()) as Article;
    },
    async publish(id: number): Promise<Article> {
      const { de, en, authorId } = await this.read(id);
      const res = await editor.send('PUT', `${api}/${id}`, { status: 'published', de, ...(en ? { en } : {}), authorId });
      expect(res.status(), await res.text()).toBe(200);
      return (await res.json()) as Article;
    },
    async cleanup() {
      for (const id of created) await editor.send('DELETE', `${api}/${id}`);
    },
  };
}

const previewButton = (page: Page) => page.getByRole('button', { name: 'Vorschau', exact: true });
const bar = (preview: Page) => preview.getByRole('region', { name: 'Vorschau' });
const backButton = (preview: Page) => preview.getByRole('button', { name: 'Zurück zum Editor' });
const titleField = (page: Page) => page.getByLabel('Titel', { exact: true });
const language = (page: Page) => page.getByLabel('Sprachfassung');
const content = (page: Page) => page.getByRole('textbox', { name: 'Artikelinhalt' });

/** Öffnet die Vorschau über die Schaltfläche im Editor und liefert den neuen Tab. */
async function openPreview(page: Page, how: 'click' | 'keyboard' = 'click'): Promise<Page> {
  const opened = page.waitForEvent('popup');
  if (how === 'click') await previewButton(page).click();
  else {
    await previewButton(page).focus();
    await page.keyboard.press('Enter');
  }
  const preview = await opened;
  await expect(bar(preview)).toBeVisible();
  return preview;
}

/** Verlässt die Vorschau über „Zurück zum Editor“; der Tab schließt sich. */
async function leavePreview(preview: Page, how: 'click' | 'keyboard' = 'click') {
  await expect(backButton(preview)).toBeVisible();
  const closed = preview.waitForEvent('close', { timeout: 10_000 });
  // Der Tab schließt sich mit dem Klick oder Tastendruck. Playwright meldet die Aktion dann je nach Zeitpunkt als
  // abgebrochen („Target page … has been closed“). Maßgeblich ist deshalb, dass der Tab geschlossen ist.
  if (how === 'click') await backButton(preview).click().catch(() => undefined);
  else {
    await backButton(preview).focus();
    await preview.keyboard.press('Enter').catch(() => undefined);
  }
  await closed;
  expect(preview.isClosed(), '„Zurück zum Editor“ schließt die Vorschau').toBe(true);
}

async function openEditor(page: Page, article: Article) {
  await page.goto(`${editorial}/${article.id}`);
  await expect(titleField(page)).toHaveValue(article.de.title);
}

test.describe('Vorschau aus dem Editor', () => {
  test.use({ storageState: AUTH.editor });
  // Der Editor warnt beim Verlassen mit ungespeicherten Eingaben (REQ-136-AC14); die Tests wechseln trotzdem die Seite.
  test.beforeEach(({ page }) => {
    page.on('dialog', (dialog) => void dialog.accept());
  });

  test('REQ-141-AC1: neuer und gespeicherter Entwurf erscheinen als gekennzeichnete Vorschau mit ungespeicherten Änderungen', async ({ page, editor }) => {
    const store = drafts(editor);
    const tag = uid();
    try {
      // Neuer, nie gespeicherter Entwurf
      await page.goto(`${editorial}/neu`);
      await titleField(page).fill(`Neuer Entwurf ${tag}`);
      await content(page).click();
      await page.keyboard.type(`Erster Absatz ${tag}`);
      let preview = await openPreview(page);
      await expect(preview).toHaveURL(new RegExp(`${previewPath('de')}$`));
      await expect(preview).toHaveTitle('KI Perspektiven Vorschau');
      await expect(bar(preview)).toContainText('Vorschau');
      await expect(bar(preview)).toContainText('Deutsche Fassung');
      await expect(bar(preview)).toContainText('Nur für die Redaktion sichtbar');
      await expect(preview.locator('main article h1')).toHaveText(`Neuer Entwurf ${tag}`);
      await expect(preview.locator('main article')).toContainText(`Erster Absatz ${tag}`);
      // Die Vorschau ist eine Seite der Webseite mit Kopf- und Fußzeile.
      await expect(preview.locator('footer.site-footer')).toBeVisible();
      await leavePreview(preview);
      const listed = (await (await editor.get(api)).json()) as { items: { title: string }[] };
      expect(listed.items.map((i) => i.title), 'die Vorschau legt keinen Artikel an').not.toContain(`Neuer Entwurf ${tag}`);

      // Gespeicherter Entwurf mit ungespeicherten Änderungen
      const saved = await store.create({ title: `Gespeichert ${tag}`, subtitle: 'Gespeicherter Untertitel', blocks: [paragraph(`Gespeicherter Absatz ${tag}`)] });
      await openEditor(page, saved);
      await titleField(page).fill(`Geändert ${tag}`);
      await page.getByLabel('Untertitel').fill('Geänderter Untertitel');
      await content(page).locator('p').last().click();
      await page.keyboard.press('End');
      await page.keyboard.type(' und ungespeicherter Zusatz');
      preview = await openPreview(page);
      await expect(preview.locator('main article h1')).toHaveText(`Geändert ${tag}`);
      await expect(preview.locator('main article .article-subtitle')).toHaveText('Geänderter Untertitel');
      await expect(preview.locator('main article')).toContainText(`Gespeicherter Absatz ${tag} und ungespeicherter Zusatz`);
      await leavePreview(preview);
    } finally {
      await store.cleanup();
    }
  });

  test('REQ-141-AC2: Vorschau und veröffentlichte Artikelseite stimmen auf Desktop und mobil überein', async ({ page, editor }) => {
    test.setTimeout(90_000);
    const store = drafts(editor);
    const tag = uid();
    const upload = await editor.upload(`${api}/media`, { name: 'grafik.png', mimeType: 'image/png', buffer: pngImage(640, 360) });
    expect(upload.status(), await upload.text()).toBe(200);
    const image = (await upload.json()) as { src: string; width: number; height: number };
    const blocks = [
      { kind: 'lead', text: 'Einleitung mit fettem, kursivem und verlinktem Text.', spans: [{ start: 15, end: 21, bold: true }, { start: 23, end: 31, italic: true }, { start: 36, end: 46, href: '/de/kontakt' }] },
      { kind: 'outline' },
      { kind: 'section', eyebrow: 'Erster Teil', text: 'Abschnitt mit Bild', anchor: 'teil-eins', blocks: [
        paragraph('Absatz im ersten Abschnitt mit genug Text, damit er auf einem schmalen Bildschirm in mehrere Zeilen umbricht.'),
        { kind: 'image', src: image.src, alt: 'Orange Fläche', caption: 'Bildunterschrift zur Grafik', width: image.width, height: image.height },
        { kind: 'example', label: 'Beispiel', text: 'Text im Beispielkasten' },
      ] },
      { kind: 'section', eyebrow: 'Zweiter Teil', text: 'Abschnitt mit Listen', anchor: 'teil-zwei', blocks: [
        { kind: 'h3', text: 'Zwischenüberschrift' },
        { kind: 'unordered', items: [{ title: 'Erster Punkt' }, { title: 'Zweiter Punkt', description: 'mit Beschreibung' }] },
        { kind: 'ordered', items: [{ title: 'Schritt eins' }, { title: 'Schritt zwei' }] },
        { kind: 'quote', text: 'Ein Zitat im Artikel.', attribution: 'Quelle' },
        { kind: 'info', text: 'Hinweis in der Infobox.' },
      ] },
      { kind: 'statement', text: 'Eine Kernaussage.' },
      { kind: 'quoteheading', text: 'Zitat als Überschrift', attribution: 'Urheberin' },
      { kind: 'conclusion', eyebrow: 'Fazit', text: 'Schluss', blocks: [paragraph('Absatz im Fazit.')] },
      { kind: 'related', label: 'Weiterlesen', text: 'Verwandter Artikel', href: '/de/themen/vibe-coding' },
      { kind: 'cta', text: 'Aufruf', description: 'Text zum Aufruf', label: 'Kontakt aufnehmen', href: '/de/kontakt' },
    ];
    const variants: Text[] = [
      { title: `Magazin ${tag}`, subtitle: 'Untertitel im Magazin', layout: 'magazine', blocks },
      { title: `Breit ${tag}`, subtitle: 'Untertitel im breiten Lesefluss', layout: 'wide', blocks },
      { title: `Spalte ohne Untertitel ${tag}`, blocks },
    ];

    // Autorenangabe: ein wählbares Konto mit Anzeigenamen, nicht das eigene. Die Vorschau zeigt den gewählten Autor.
    const authors = ((await (await editor.get('/api/admin/authors')).json()) as { items: { id: number; displayName: string }[] }).items;
    const author = authors.find((a) => a.displayName && a.id !== editor.me.id);
    expect(author, 'Testdaten enthalten ein weiteres Autorenkonto mit Anzeigenamen').toBeDefined();

    /** Seitenaufbau und Maße des Artikels; von React erzeugte Kennungen sind je Seite verschieden und werden vereinheitlicht. */
    const snapshot = async (p: Page, width: number) => {
      await p.setViewportSize({ width, height: 900 });
      const article = p.locator('main article');
      await expect(article.locator('h1')).toBeVisible();
      await expect.poll(() => article.locator('img').evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
      await p.evaluate(() => document.fonts.ready.then(() => undefined));
      // Mobil gehört das Inhaltsverzeichnis der Artikelseite dazu (#98); es macht die Abschnittsüberschriften zu Sprungzielen.
      const toc = p.locator('nav.toc .toc-toggle');
      if (width <= 650) await expect(toc, 'mobiles Inhaltsverzeichnis').toBeVisible();
      else await expect(toc).toHaveCount(0);
      return article.evaluate((el) => {
        const origin = el.getBoundingClientRect();
        const px = (n: number) => Math.round(n);
        const boxes = [...el.querySelectorAll<HTMLElement>('*')].map((node) => {
          const r = node.getBoundingClientRect();
          const s = getComputedStyle(node);
          return `${node.tagName.toLowerCase()}.${node.className} x${px(r.left - origin.left)} y${px(r.top - origin.top)} w${px(r.width)} h${px(r.height)} ${s.fontSize}/${s.fontWeight}/${s.fontStyle} ${s.color} ${s.backgroundColor} ${s.textDecorationLine}`;
        });
        return {
          html: el.outerHTML.replace(/«[^»]*»|_r_[a-z0-9]+_|:r[a-z0-9]+:/g, 'ID'),
          left: px(origin.left),
          width: px(origin.width),
          text: (el as HTMLElement).innerText,
          boxes,
        };
      });
    };

    try {
      for (const de of variants) {
        const draft = await store.create(de, undefined, author!.id);
        await openEditor(page, draft);
        const preview = await openPreview(page);
        const before = { desktop: await snapshot(preview, 1280), mobile: await snapshot(preview, 375) };
        const subtitle = preview.locator('main article .article-subtitle');
        if (de.subtitle) await expect(subtitle).toHaveText(de.subtitle);
        else await expect(subtitle, 'ohne Untertitel entfällt die Zeile in der Vorschau').toHaveCount(0);
        await expect(preview.locator('main article .byline strong')).toHaveText(author!.displayName);
        await leavePreview(preview);

        await store.publish(draft.id);
        await page.goto(`/de/themenartikel/${draft.id}`);
        const after = { desktop: await snapshot(page, 1280), mobile: await snapshot(page, 375) };
        if (!de.subtitle) await expect(page.locator('main article .article-subtitle'), 'ohne Untertitel entfällt die Zeile auf der Artikelseite').toHaveCount(0);
        for (const size of ['desktop', 'mobile'] as const) {
          expect(before[size].boxes.length, `${de.title}: Artikel hat Inhalt`).toBeGreaterThan(40);
          expect(before[size].text, `${de.title} (${size}): sichtbarer Text und Reihenfolge`).toBe(after[size].text);
          expect(before[size].html, `${de.title} (${size}): Seitenaufbau`).toBe(after[size].html);
          expect(before[size], `${de.title} (${size}): Position, Größe und Formatierung aller Elemente`).toEqual(after[size]);
        }
        expect(before.mobile.width, 'mobile Darstellung ist schmaler als die Desktop-Darstellung').toBeLessThan(before.desktop.width);
        await page.setViewportSize({ width: 1280, height: 800 });
      }
    } finally {
      await store.cleanup();
    }
  });

  test('REQ-141-AC3: die Vorschau zeigt die im Editor gewählte Sprachfassung', async ({ page, editor }) => {
    const store = drafts(editor);
    const tag = uid();
    try {
      const draft = await store.create(
        { title: `Deutscher Titel ${tag}`, subtitle: 'Deutscher Untertitel', blocks: [paragraph('Deutscher Inhalt')] },
        { title: `English title ${tag}`, subtitle: 'English subtitle', blocks: [paragraph('English content')] },
      );
      await openEditor(page, draft);
      let preview = await openPreview(page);
      await expect(preview).toHaveURL(new RegExp(`${previewPath('de')}$`));
      await expect(preview.locator('main article[lang="de"] h1')).toHaveText(`Deutscher Titel ${tag}`);
      await expect(preview.locator('main article .article-subtitle')).toHaveText('Deutscher Untertitel');
      await expect(preview.locator('main article')).toContainText('Deutscher Inhalt');
      await expect(preview.locator('main article')).not.toContainText('English content');
      await leavePreview(preview);

      await language(page).selectOption('en');
      await expect(titleField(page)).toHaveValue(`English title ${tag}`);
      preview = await openPreview(page);
      await expect(preview).toHaveURL(new RegExp(`${previewPath('en')}$`));
      await expect(bar(preview)).toContainText('Englische Fassung');
      await expect(preview.locator('main article[lang="en"] h1')).toHaveText(`English title ${tag}`);
      await expect(preview.locator('main article .article-subtitle')).toHaveText('English subtitle');
      await expect(preview.locator('main article')).toContainText('English content');
      await expect(preview.locator('main article')).not.toContainText('Deutscher Inhalt');
      await leavePreview(preview);
    } finally {
      await store.cleanup();
    }
  });

  test('REQ-141-AC4: nach dem Verlassen der Vorschau sind Eingaben, Sprachfassung, Status und gespeicherter Inhalt unverändert', async ({ page, editor }) => {
    const store = drafts(editor);
    const tag = uid();
    try {
      const draft = await store.create(
        { title: `Gespeichert ${tag}`, blocks: [paragraph('Gespeicherter Absatz')] },
        { title: `Saved ${tag}`, blocks: [paragraph('Saved paragraph')] },
      );
      const stored = await store.read(draft.id);
      await openEditor(page, draft);
      await titleField(page).fill(`Ungespeichert ${tag}`);
      await language(page).selectOption('en');
      await titleField(page).fill(`Unsaved ${tag}`);
      await page.getByLabel('Untertitel').fill('Unsaved subtitle');
      await content(page).locator('p').last().click();
      await page.keyboard.press('End');
      await page.keyboard.type(' plus unsaved words');

      // Öffnen und Verlassen nur mit der Tastatur
      const preview = await openPreview(page, 'keyboard');
      await expect(preview.locator('main article h1')).toHaveText(`Unsaved ${tag}`);
      await leavePreview(preview, 'keyboard');

      await expect(language(page)).toHaveValue('en');
      await expect(titleField(page)).toHaveValue(`Unsaved ${tag}`);
      await expect(page.getByLabel('Untertitel')).toHaveValue('Unsaved subtitle');
      await expect(content(page)).toContainText('Saved paragraph plus unsaved words');
      await expect(page.getByText('Status · Entwurf · Ungespeicherte Änderungen')).toBeVisible();
      await language(page).selectOption('de');
      await expect(titleField(page)).toHaveValue(`Ungespeichert ${tag}`);
      expect(await store.read(draft.id), 'Status, Inhalt und Stand des gespeicherten Artikels').toEqual(stored);
      expect(stored.status).toBe('draft');
    } finally {
      await store.cleanup();
    }
  });

  test('REQ-141-AC6: leere Fassung, nicht speicherbarer Stand und Ladefehler zeigen einen Hinweis; die Eingaben bleiben', async ({ page, context, editor }) => {
    const store = drafts(editor);
    const tag = uid();
    try {
      // Leere deutsche Fassung eines neuen Entwurfs
      await page.goto(`${editorial}/neu`);
      await expect(titleField(page)).toHaveValue('');
      let preview = await openPreview(page);
      await expect(preview.locator('main')).toContainText('Die deutsche Fassung ist noch leer. Bitte im Editor Titel und Inhalt eingeben.');
      await expect(preview.locator('main article')).toHaveCount(0);
      await leavePreview(preview);

      // Leere englische Fassung eines gespeicherten Entwurfs, daneben ungespeicherte deutsche Eingaben
      const draft = await store.create({ title: `Gespeichert ${tag}`, blocks: [paragraph('Gespeicherter Absatz')] });
      await openEditor(page, draft);
      await titleField(page).fill(`Ungespeichert ${tag}`);
      await language(page).selectOption('en');
      preview = await openPreview(page);
      await expect(preview.locator('main')).toContainText('Die englische Fassung ist noch leer. Auf der Website erscheint in diesem Fall die deutsche Fassung.');
      await expect(preview.locator('main article')).toHaveCount(0);
      await leavePreview(preview);
      await expect(language(page)).toHaveValue('en');
      await language(page).selectOption('de');
      await expect(titleField(page)).toHaveValue(`Ungespeichert ${tag}`);

      // Ladefehler: Die Schnittstelle antwortet mit einem Serverfehler, danach wieder regulär.
      let fail = true;
      await context.route(`**${previewApi}`, (route) => (fail ? route.fulfill({ status: 500, json: { message: 'Interner Fehler.' } }) : route.continue()));
      preview = await openPreview(page);
      await expect(preview.locator('main')).toContainText('Die Vorschau konnte nicht geladen werden. Die Eingaben im Editor bleiben erhalten.');
      await expect(preview.locator('main article')).toHaveCount(0);
      fail = false;
      await preview.getByRole('button', { name: 'Erneut versuchen' }).click();
      await expect(preview.locator('main article h1')).toHaveText(`Ungespeichert ${tag}`);
      await leavePreview(preview);
      await context.unroute(`**${previewApi}`);
      await expect(titleField(page)).toHaveValue(`Ungespeichert ${tag}`);

      // A1: Stand, den das Speichern abweist (Titel fehlt)
      await titleField(page).fill('');
      preview = await openPreview(page);
      await expect(preview.locator('main')).toContainText('Die Vorschau kann diesen Stand noch nicht anzeigen: Bitte einen Titel eingeben.');
      await expect(preview.locator('main article')).toHaveCount(0);
      await leavePreview(preview);
      await expect(content(page)).toContainText('Gespeicherter Absatz');
      expect((await store.read(draft.id)).de.title, 'gespeicherter Inhalt bleibt unverändert').toBe(`Gespeichert ${tag}`);
    } finally {
      await store.cleanup();
    }
  });
});

test('REQ-141-AC5: ohne Redaktionsberechtigung bleibt die Vorschau gesperrt und der Entwurf bis zur Veröffentlichung verborgen', async ({ page, request, editor, marketing }) => {
  const store = drafts(editor);
  const tag = uid();
  const secret = `Vertraulicher Entwurf ${tag}`;
  const de: Text = { title: secret, blocks: [paragraph(`Vertraulicher Absatz ${tag}`)] };
  const input = { lang: 'de', de };
  try {
    const draft = await store.create(de);

    // Direktaufruf der Vorschauseite ohne Sitzung: Weiterleitung zur Anmeldung, kein Inhalt
    const direct = await request.get(previewPath('de'), { maxRedirects: 0 });
    expect(direct.status()).toBe(303);
    expect(direct.headers()['location']).toBe(`/redaktion/anmelden?weiter=${encodeURIComponent(previewPath('de'))}`);
    expect(await direct.text()).not.toContain(tag);
    await page.goto(previewPath('de'));
    await expect(page).toHaveURL(/\/redaktion\/anmelden/);
    await expect(page.getByText(tag)).toHaveCount(0);

    // Schnittstelle: ohne Sitzung 401, ohne Redaktionsberechtigung 403, mit Redaktionsberechtigung 200
    const anonymous = await request.post(previewApi, { data: { ...input, id: draft.id } });
    expect(anonymous.status()).toBe(401);
    expect(await anonymous.text()).not.toContain(tag);
    const forbidden = await marketing.send('POST', previewApi, { ...input, id: draft.id });
    expect(forbidden.status()).toBe(403);
    expect(await forbidden.text()).not.toContain(tag);
    expect((await marketing.get(previewPath('de'))).status(), 'Vorschauseite für ein Marketing-Konto').toBe(403);
    const allowed = await editor.send('POST', previewApi, { ...input, id: draft.id });
    expect(allowed.status(), await allowed.text()).toBe(200);
    expect((await allowed.json()).content.title).toBe(secret);
    const noindex = await editor.get(previewPath('de'));
    expect(noindex.status()).toBe(200);
    expect(noindex.headers()['x-robots-tag']).toBe('noindex');
    expect(noindex.headers()['cache-control']).toBe('no-store');

    // Öffentlich ist der Entwurf nicht vorhanden.
    const publicList = async () => ((await (await request.get('/api/articles?lang=de')).json()) as { items: { id: number }[] }).items.map((i) => i.id);
    expect((await request.get(`/api/articles/${draft.id}?lang=de`)).status()).toBe(404);
    expect(await publicList()).not.toContain(draft.id);
    expect((await request.get(`/de/themenartikel/${draft.id}`)).status()).toBe(404);
    await page.goto(`/de/themenartikel/${draft.id}`);
    await expect(page.getByText(tag)).toHaveCount(0);

    // Erst die reguläre Veröffentlichung macht ihn sichtbar.
    await store.publish(draft.id);
    expect((await request.get(`/api/articles/${draft.id}?lang=de`)).status()).toBe(200);
    expect(await publicList()).toContain(draft.id);
    await page.goto(`/de/themenartikel/${draft.id}`);
    await expect(page.locator('main article h1')).toHaveText(secret);
  } finally {
    await store.cleanup();
  }
});
