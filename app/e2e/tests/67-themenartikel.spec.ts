// Abdeckung: app/frontend-redaktion/src/pages/Articles.tsx app/frontend/src/components/ArticleBlocks.tsx app/frontend/src/components/ArticleView.tsx app/backend/internal/service/articles.go app/frontend/src/pages/Home.tsx
import { AUTH, expect, pngImage, test, uid } from '../support/fixtures';

const api = '/api/admin/articles';
const editorial = '/redaktion/themenartikel';

test('REQ-67-AC5–AC9/AC11/AC12: Inhalt und Sprachfassung bleiben erhalten, öffentliche Einstiege folgen dem Status', async ({ editor, page, request }) => {
  const image = await editor.upload(api + '/media', { name: 'bild.png', mimeType: 'image/png', buffer: pngImage() });
  expect(image.status()).toBe(200);
  const { src } = await image.json();
  const title = 'Thema ' + uid();
  // REQ-164-AC1: ein Entwurf, der vor dem Artikel angelegt wurde und nach ihm veröffentlicht wird.
  const olderDe = { title: 'Früher angelegt ' + uid(), blocks: [] };
  const de = { title, subtitle: 'Unterzeile', blocks: [
    { kind: 'paragraph', text: 'Anfang' }, { kind: 'h1', text: 'Abschnitt' }, { kind: 'h2', text: 'Teil' },
    { kind: 'h3', text: 'Detail' }, { kind: 'image', src, alt: 'Grafik', caption: 'Skizze' },
    { kind: 'info', text: 'Merksatz' }, { kind: 'quote', text: 'Wortlaut', attribution: 'Ada' },
    { kind: 'ordered', items: [{ title: 'A', description: 'Eins' }, { title: 'B' }] },
    { kind: 'unordered', items: [{ title: 'C' }] },
  ] };
  expect((await editor.send('POST', api, { de: { title, blocks: [{ kind:'image', src, alt:'  ' }] }, status:'draft' })).status()).toBe(422);
  const older = await editor.send('POST', api, { de: olderDe, status: 'draft' });
  expect(older.status()).toBe(201);
  const olderId = (await older.json()).id;
  const created = await editor.send('POST', api, { de, status:'draft' });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const path = api + '/' + id, url = '/de/themenartikel/' + id;
  const olderPath = api + '/' + olderId, olderUrl = '/de/themenartikel/' + olderId;
  /** Positionen der Einträge in der Liste der Startseite; andere Tests veröffentlichen parallel weitere Artikel. */
  const positions = async (...urls: string[]) => {
    await page.goto('/de');
    for (const u of urls) await expect(page.locator('#themen-liste a[href="' + u + '"]')).toHaveCount(1);
    const targets = await page.locator('#themen-liste').getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href')));
    return urls.map(u => targets.indexOf(u));
  };
  const ascending = (list: number[]) => list.every((value, i) => i === 0 || list[i - 1] < value);
  const checkDiscovery = async (visible: boolean) => {
    await page.goto('/de');
    await page.getByRole('button', { name:'Themen', exact:true }).click();
    for (const scope of [page.locator('header'), page.locator('#themen')]) {
      await expect(scope.locator('a[href="' + url + '"]')).toHaveCount(visible ? 1 : 0);
    }
  };
  try {
    expect((await request.get(url)).status()).toBe(404);
    await checkDiscovery(false);
    expect((await editor.send('PUT', path, { de, status: 'published' })).ok()).toBe(true);
    expect((await (await editor.get(path)).json()).de).toEqual(de);
    await checkDiscovery(true);
    // REQ-162-AC3: Ohne Abstract-Felder zeigt der Fokus-Eintrag weiterhin Artikeltitel und Untertitel.
    const entry = page.locator('#themen-liste > li').filter({ has: page.locator('a[href="' + url + '"]') });
    await expect(entry.getByRole('link')).toHaveText(title);
    await expect(entry.locator('.home-topic-copy > p')).toHaveText('Unterzeile');
    // REQ-164-AC1: Der neu veröffentlichte Artikel steht über den beiden bestehenden Themeneinträgen.
    expect(ascending(await positions(url, '/de/themen/vibe-coding', '/de/themen/softwareentwicklung')), 'neuer Artikel vor Vibe Coding vor Softwareentwicklung').toBe(true);
    // Der früher angelegte Entwurf steht nach seiner Veröffentlichung über dem zuvor veröffentlichten Artikel.
    expect((await editor.send('PUT', olderPath, { de: olderDe, status: 'published' })).ok()).toBe(true);
    expect(ascending(await positions(olderUrl, url)), 'später veröffentlichter Artikel zuerst').toBe(true);
    // Bearbeiten des veröffentlichten Artikels ändert die Reihenfolge nicht (hier: Artikel-Topic setzen, REQ-164-AC3).
    expect((await editor.send('PUT', path, { de: { ...de, topic: 'Reihenfolge' }, status: 'published' })).ok()).toBe(true);
    expect(ascending(await positions(olderUrl, url)), 'Reihenfolge nach dem Bearbeiten unverändert').toBe(true);
    await expect(entry.getByText('Reihenfolge', { exact: true })).toBeVisible();
    // REQ-164-AC4: Ohne Topic entfällt die Themenzeile; Titel und Untertitel bleiben.
    expect((await editor.send('PUT', path, { de, status: 'published' })).ok()).toBe(true);
    await page.reload();
    await expect(entry.getByRole('link')).toHaveText(title);
    await expect(entry.locator('.home-topic-copy > p')).toHaveText('Unterzeile');
    await expect(entry.getByText('Reihenfolge', { exact: true })).toHaveCount(0);
    await page.locator('#themen').getByRole('link', { name: title }).click();
    await expect(page.getByRole('heading', { level:1 })).toHaveText(title);
    await expect(page.locator('article')).toContainText('Unterzeile');
    await expect(page.getByRole('img', { name:'Grafik' })).toBeVisible();
    await expect(page.locator('figure').filter({has:page.locator('img')}).locator('figcaption')).toHaveText('Skizze');
    await expect(page.locator('article aside')).toHaveText('Merksatz');
    await expect(page.locator('article blockquote')).toContainText('Wortlaut');
    await page.goto('/en/themenartikel/' + id);
    await expect(page.getByRole('heading', {level:1})).toHaveText(title);
    await expect(page.getByText(/German|Deutsch/i).filter({visible:true}).first()).toBeVisible();
    const en = { title: 'Article ' + uid(), blocks: [] };
    expect((await editor.send('PUT', path, { de, en, status:'published' })).ok()).toBe(true);
    await page.reload();
    await expect(page.getByRole('heading', {level:1})).toHaveText(en.title);
    await expect(page.getByText('Unterzeile')).toHaveCount(0);
    expect((await editor.send('PUT', path, { de, status:'draft' })).ok()).toBe(true);
    expect((await request.get(url)).status()).toBe(404);
    await checkDiscovery(false);
    expect((await editor.send('PUT', path, { de, status:'published' })).ok()).toBe(true);
    expect((await editor.send('DELETE', path)).status()).toBe(204);
    expect((await request.get(url)).status()).toBe(404);
    await checkDiscovery(false);
  } finally {
    await editor.send('DELETE', path);
    await editor.send('DELETE', olderPath);
  }
});

test('REQ-67-AC10, REQ-162-AC5: direkte Aktionen ohne Sitzung gesperrt, Speichern ohne Schreibrecht abgewiesen', async ({ request, marketing }) => {
  // REQ-162-AC5: Ohne Schreibrecht für Themenartikel lässt sich das Abstract nicht speichern.
  // REQ-164-AC3: Dasselbe gilt für das Artikel-Topic.
  const withAbstract = { de: { title: 'Marketing ' + uid(), topic: 'Thema', abstractTitle: 'Teaser', abstract: 'Kurztext', blocks: [] }, status: 'draft' };
  expect((await marketing.send('POST', api, withAbstract)).status(), 'Anlegen mit Marketing-Konto').toBe(403);
  expect((await marketing.send('PUT', api + '/1', withAbstract)).status(), 'Speichern mit Marketing-Konto').toBe(403);
  for (const [method, path] of [['GET',api],['GET',api+'/1'],['POST',api],['PUT',api+'/1'],['DELETE',api+'/1'],['PUT',api+'/media'],['GET','/api/admin/authors']]) {
    expect((await request.fetch(path,{method})).status(), method+' '+path).toBe(401);
  }
  for (const path of [editorial, editorial+'/neu', editorial+'/1']) {
    const res = await request.get(path,{maxRedirects:0});
    expect(res.headers().location).toContain('/redaktion/anmelden');
  }
});

test.describe('Redaktionsoberfläche', () => {
  test.use({storageState: AUTH.editor});
  test('REQ-67-AC4–AC12, REQ-162-AC1/AC2/AC4/AC5, REQ-164-AC3/AC4: Inhalt, Abstract und Artikel-Topic im Editor verfassen, beide Fassungen veröffentlichen', async ({page,editor,admin,browser,ip}) => {
    await page.goto(editorial+'/neu');
    const title = 'Redaktion '+uid();
    // Ticket #162: Überschrift und Kurztext des Teasers je Sprachfassung; alle Texte unterscheiden sich.
    // Ticket #164: Artikel-Topic je Sprachfassung, die Themenzeile über der Überschrift des Eintrags.
    const teaser = {
      de: { title: 'Teaser ' + uid(), text: 'Kurztext zum deutschen Teaser', article: title, subtitle: 'Untertitel des Artikels', topic: 'Qualitätssicherung' },
      en: { title: 'Teaser headline ' + uid(), text: 'Short text of the English teaser', article: 'English ' + title, subtitle: 'Subtitle of the article', topic: 'Quality assurance' },
    };
    const fillTeaser = async (lang: 'de' | 'en') => {
      await page.getByLabel('Artikel-Topic').fill(teaser[lang].topic);
      await page.getByLabel('Untertitel').fill(teaser[lang].subtitle);
      await page.getByLabel('Abstract-Titel').fill(teaser[lang].title);
      await page.getByLabel('Abstract', { exact: true }).fill(teaser[lang].text);
    };
    await page.getByLabel('Titel',{exact:true}).fill(title);
    await fillTeaser('de');
    await page.getByLabel('Autor').selectOption(String(admin.me.id));
    // Seit #136 entsteht der Inhalt im WYSIWYG-Editor; die Werkzeugleiste ist per Tastatur bedienbar (REQ-67-AC10).
    const content = page.getByRole('textbox', { name: 'Artikelinhalt' });
    const tool = (name: string) => page.getByRole('toolbar', { name: 'Formatierung' }).getByRole('button', { name, exact: true });
    await content.click();
    await tool('Zitat').press('Enter');
    await page.keyboard.type('Ein Zitat');
    await content.locator('[data-kind="quote"] [data-role="source"]').click();
    await page.keyboard.type('Ada');
    await content.locator(':scope > p').last().click();
    await tool('Infobox').press('Enter');
    await page.keyboard.type('Merken');
    await content.locator(':scope > p').last().click();
    await tool('Nummerierte Liste').press('Enter');
    // Der Zeilenumbruch im Eintrag trennt Eintragstitel und Kurzbeschreibung.
    await page.keyboard.type('Eintrag A');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('Beschreibung A');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Eintrag B');
    await page.getByLabel('Sprachfassung').selectOption('en');
    await page.getByLabel('Titel',{exact:true}).fill('English '+title);
    await fillTeaser('en');
    await page.getByRole('button',{name:'Veröffentlichen',exact:true}).press('Enter');
    await expect(page).toHaveURL(/themenartikel\/\d+$/);
    const id = page.url().split('/').pop();
    try {
      const data = await (await editor.get(api+'/'+id)).json();
      expect(data.authorId).toBe(admin.me.id);
      expect(data.de.blocks).toEqual([
        {kind:'quote',text:'Ein Zitat',attribution:'Ada'}, {kind:'info',text:'Merken'},
        {kind:'ordered',items:[{title:'Eintrag A',description:'Beschreibung A'},{title:'Eintrag B'}]},
      ]);
      expect(data.en.title).toBe('English '+title);
      // REQ-162-AC1: Nach dem Speichern und erneuten Öffnen stehen beide Werte in ihrer Sprachfassung bereit.
      await page.reload();
      for (const lang of ['de', 'en'] as const) {
        await page.getByLabel('Sprachfassung').selectOption(lang);
        await expect(page.getByLabel('Artikel-Topic'), 'REQ-164-AC3: Topic der Sprachfassung nach erneutem Öffnen').toHaveValue(teaser[lang].topic);
        await expect(page.getByLabel('Abstract-Titel')).toHaveValue(teaser[lang].title);
        await expect(page.getByLabel('Abstract', { exact: true })).toHaveValue(teaser[lang].text);
      }
      // Die Landingpage sieht ein Besucher ohne Anmeldung.
      const visitor = await browser.newContext({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { 'X-Forwarded-For': ip } });
      const site = await visitor.newPage();
      const openHome = async (lang: 'de' | 'en') => {
        const listed = site.waitForResponse((res) => res.url().includes('/api/articles?'));
        await site.goto('/' + lang);
        await listed;
        return site.locator('#themen-liste a[href="/' + lang + '/themenartikel/' + id + '"]');
      };
      try {
        // REQ-162-AC2, REQ-162-AC4: Der Fokus-Eintrag zeigt Abstract-Titel und Abstract der Sprachfassung.
        for (const lang of ['en', 'de'] as const) {
          const link = await openHome(lang);
          await expect(link).toHaveText(teaser[lang].title);
          // Der innere Locator gilt relativ zum Listeneintrag.
          const entry = site.locator('#themen-liste > li').filter({ has: site.locator('a[href="/' + lang + '/themenartikel/' + id + '"]') });
          await expect(entry).toHaveCount(1);
          // Der Kurztext ist der Absatz nach der Überschrift; davor steht seit #164 die Themenzeile.
          await expect(entry.locator('.home-topic-copy > h3 + p')).toHaveText(teaser[lang].text);
          await expect(entry).not.toContainText(teaser[lang].article);
          await expect(entry).not.toContainText(teaser[lang].subtitle);
          // REQ-164-AC3: Das Topic der Sprachfassung steht oberhalb des Titels im Eintrag.
          const topic = entry.getByText(teaser[lang].topic, { exact: true });
          await expect(topic).toBeVisible();
          expect((await topic.boundingBox())!.y, 'Themenzeile über der Überschrift').toBeLessThan((await link.boundingBox())!.y);
        }
        // REQ-164-AC3, REQ-164-AC4: Die Redaktion löscht das englische Topic. Die englische Startseite zeigt den Eintrag
        // weiter mit Überschrift und Kurztext, aber ohne Themenzeile; die deutsche behält ihr Topic.
        await page.getByLabel('Sprachfassung').selectOption('en');
        await page.getByLabel('Artikel-Topic').fill('');
        await page.getByRole('button', { name: 'Speichern', exact: true }).click();
        await expect(page.getByRole('status')).toContainText('gespeichert');
        await page.reload();
        await page.getByLabel('Sprachfassung').selectOption('en');
        await expect(page.getByLabel('Artikel-Topic')).toHaveValue('');
        await expect(await openHome('en')).toHaveText(teaser.en.title);
        await expect(site.locator('#themen-liste')).toContainText(teaser.en.text);
        await expect(site.locator('#themen-liste').getByText(teaser.en.topic, { exact: true })).toHaveCount(0);
        await expect(site.locator('#themen-liste').getByText(teaser.de.topic, { exact: true })).toHaveCount(0);
        await openHome('de');
        await expect(site.locator('#themen-liste').getByText(teaser.de.topic, { exact: true })).toBeVisible();
        // REQ-162-AC2: Der Link führt per Tastatur zum Artikel; dort stehen weiterhin Artikeltitel und Untertitel.
        await site.locator('#themen-liste a[href="/de/themenartikel/' + id + '"]').press('Enter');
        await expect(site).toHaveURL(new RegExp('/de/themenartikel/' + id + '$'));
        await expect(site.getByRole('heading', { level: 1 })).toHaveText(title);
        await expect(site.locator('main article .article-subtitle')).toHaveText(teaser.de.subtitle);
        await expect(site.locator('main article')).not.toContainText(teaser.de.title);
        await expect(site.locator('main article')).not.toContainText(teaser.de.text);
        await page.getByRole('button',{name:'Zurücknehmen'}).press('Enter');
        await expect(page.getByRole('status')).toContainText('gespeichert');
        expect((await page.request.get('/de/themenartikel/'+id)).status()).toBe(404);
        // REQ-162-AC5: Der Entwurf mit gepflegtem Abstract erscheint nicht auf der Landingpage.
        await expect(await openHome('de')).toHaveCount(0);
        await expect(site.locator('#themen-liste')).not.toContainText(teaser.de.title);
      } finally { await visitor.close(); }
      await page.getByRole('button',{name:'Löschen',exact:true}).press('Enter');
      await page.getByRole('button',{name:'Endgültig löschen'}).press('Enter');
      await expect(page).toHaveURL(/\/redaktion\/themenartikel$/);
      await expect(page.getByRole('link',{name:title})).toHaveCount(0);
    } finally { await editor.send('DELETE',api+'/'+id); }
  });
});

// Anforderung #167 (REQ-167-AC8): Sprunglinks (#18) und sprachpassende Grafiken (#18, #19) sind Regeln jedes
// Themenartikels. Geprüft werden sie an einem hier angelegten Artikel, unabhängig von Wortlaut, Datum und Grafiken
// der Artikel „Vibe Coding“ und „KI in der Softwareentwicklung“.
test('REQ-167-AC8 REQ-18-AC2 REQ-18-AC3 REQ-19-AC3: Sprunglinks der Übersicht erreichen und fokussieren den Abschnitt; jede Sprachfassung liefert ihre eigene Grafik mit Alternativtext', async ({ editor, page, request }) => {
  const upload = async (rgb: [number, number, number]) => {
    const res = await editor.upload(api + '/media', { name: 'grafik.png', mimeType: 'image/png', buffer: pngImage(48, 32, rgb) });
    expect(res.status()).toBe(200);
    return ((await res.json()) as { src: string }).src;
  };
  const tag = uid();
  const image = {
    de: { src: await upload([220, 110, 20]), alt: 'Grafik der deutschen Fassung ' + tag },
    en: { src: await upload([20, 90, 200]), alt: 'Diagram of the English version ' + tag },
  };
  // Drei Abschnitte mit so viel Text, dass der letzte beim Öffnen außerhalb des Fensters liegt.
  const long = 'Ein Absatz mit genug Text, damit der Abschnitt mehrere Zeilen füllt. '.repeat(12);
  const sections = ['Erster Abschnitt', 'Zweiter Abschnitt', 'Dritter Abschnitt'].map((text, i) => ({
    kind: 'section', eyebrow: 'Teil ' + (i + 1), text, blocks: [{ kind: 'paragraph', text: long }, { kind: 'paragraph', text: long }],
  }));
  const version = (lang: 'de' | 'en') => ({
    title: (lang === 'de' ? 'Sprungziele ' : 'Jump targets ') + tag,
    blocks: [{ kind: 'paragraph', text: 'Einleitung' }, { kind: 'outline' }, { kind: 'image', ...image[lang] }, ...sections],
  });
  const created = await editor.send('POST', api, { de: version('de'), en: version('en'), status: 'published' });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { id: number };
  try {
    await page.goto('/de/themenartikel/' + id);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sprungziele ' + tag);
    // Abschnitte ohne eigenes Sprungziel heißen teil-1 bis teil-3; letzter und erster stehen für alle.
    await expect(page.locator('#teil-3-title'), 'Voraussetzung: letzter Abschnitt liegt außerhalb des Fensters').not.toBeInViewport();
    for (const n of [3, 1]) {
      await page.locator('a[href="#teil-' + n + '"]').click();
      await expect(page.locator('#teil-' + n), 'Abschnitt ' + n).toBeFocused();
      await expect(page.locator('#teil-' + n + '-title')).toBeInViewport();
    }

    for (const lang of ['de', 'en'] as const) {
      await page.goto('/' + lang + '/themenartikel/' + id);
      const img = page.getByRole('img', { name: image[lang].alt });
      await img.scrollIntoViewIfNeeded();
      await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), lang + ': Grafik ist geladen').toBe(true);
      expect(await img.getAttribute('src'), lang + ': Grafik der eigenen Fassung').toBe(image[lang].src);
      const res = await request.get(image[lang].src);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toMatch(/^image\//);
      const otherLang = lang === 'de' ? 'en' : 'de';
      await expect(page.getByRole('img', { name: image[otherLang].alt }), lang + ': keine Grafik der anderen Fassung').toHaveCount(0);
    }
    expect(image.de.src).not.toBe(image.en.src);
  } finally {
    await editor.send('DELETE', api + '/' + id);
  }
});
