// Abdeckung (Testauswahl im Merge Gate, #55): app/frontend/index.html app/frontend/public/vorschaubild-1200x630.png
import type { APIRequestContext } from '@playwright/test';
import { expect, fullText, test, uid } from '../support/fixtures';

// Anforderung #124: strukturierte Daten (JSON-LD), Standard-Vorschaubild und Datumsangaben im HTML des Direktaufrufs.
// Sollwerte aus den Akzeptanzkriterien und Entscheidungen E1/E2 im Ticket #124, Seitennamen aus der Tabelle in #108.
// Die Regeln je Seitentyp (WebPage, ProfilePage, Titelbild, noindex, bisherige Kopfangaben) prüfen die Go-Tests
// TestREQ124… in app/backend/internal/web/structured_test.go. Hier bleiben Startseite und Beitrag gegen das echte Backend.
const SITE = 'KI Perspektiven';
const IMAGE = '/vorschaubild-1200x630.png';
const ALT = { de: 'Logo von KI Perspektiven', en: 'KI Perspektiven logo' } as const;
type Lang = 'de' | 'en';
type Json = Record<string, unknown>;

const unescape = (s: string) =>
  s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Erste HTML-Antwort einer Adresse, ausgewertet ohne Browser und ohne JavaScript. */
async function head(request: APIRequestContext, url: string, status = 200) {
  const res = await request.get(url);
  expect(res.status(), url).toBe(status);
  const html = await res.text();
  const meta: Record<string, string> = {};
  for (const m of html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)">/g)) meta[m[1]] = unescape(m[2]);
  const title = unescape(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
  const canonical = unescape(html.match(/<link rel="canonical" href="([^"]*)">/)?.[1] ?? '');
  const hreflang = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]*)">/g)].map((m) => `${m[1]} ${m[2]}`);
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  return { html, meta, title, canonical, hreflang, blocks, count: html.split('application/ld+json').length - 1 };
}

/** Der einzige JSON-LD-Block der Seite als gültiges JSON. */
function one(h: Awaited<ReturnType<typeof head>>, hint: string): Json {
  expect(h.count, `${hint}: genau ein JSON-LD-Block`).toBe(1);
  expect(h.blocks, `${hint}: genau ein JSON-LD-Block`).toHaveLength(1);
  const ld = JSON.parse(h.blocks[0]) as Json;
  expect(ld['@context'], `${hint}: @context`).toBe('https://schema.org');
  return ld;
}

const website = (base: string, lang: Lang) => ({ '@type': 'WebSite', name: SITE, url: `${base}/${lang}`, inLanguage: lang });

function expectDefaultImage(h: Awaited<ReturnType<typeof head>>, base: string, lang: Lang, hint: string) {
  expect(
    {
      'og:image': h.meta['og:image'],
      'twitter:image': h.meta['twitter:image'],
      'og:image:width': h.meta['og:image:width'],
      'og:image:height': h.meta['og:image:height'],
      'og:image:alt': h.meta['og:image:alt'],
      'twitter:card': h.meta['twitter:card'],
    },
    `REQ-124-AC5: Standard-Vorschaubild auf ${hint}`,
  ).toEqual({
    'og:image': base + IMAGE,
    'twitter:image': base + IMAGE,
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': ALT[lang],
    'twitter:card': 'summary_large_image',
  });
}

test('REQ-124-AC1 REQ-124-AC5: Startseite beschreibt die Website und nennt das abrufbare Standard-Vorschaubild', async ({ request, baseURL }) => {
  for (const lang of ['de', 'en'] as const) {
    const h = await head(request, `/${lang}`);
    const ld = one(h, `/${lang}`);
    expect(ld, `REQ-124-AC1: WebSite auf /${lang}`).toMatchObject(website(baseURL!, lang));
    expect(ld.url, 'REQ-124-AC1: url entspricht canonical').toBe(h.canonical);
    expect(h.title, 'REQ-124-AC11: Tab-Titel unverändert').toBe(SITE);
    expectDefaultImage(h, baseURL!, lang, `/${lang}`);
  }
  const res = await request.get(baseURL + IMAGE);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/png');
  const png = await res.body();
  expect(png.subarray(1, 4).toString('ascii'), 'PNG-Signatur').toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)], 'Breite und Höhe aus dem PNG-Kopf').toEqual([1200, 630]);
});

test('REQ-124-AC2 REQ-124-AC3 REQ-124-AC8 REQ-124-AC9: Beitrag ohne Titelbild ist BlogPosting mit Daten aus der API, auch mit Sonderzeichen', async ({ page, request, posts, baseURL }) => {
  const tag = uid();
  // Nur deutsche Fassung; Titel und Zusammenfassung mit Anführungszeichen, <, > und </script> (REQ-124-AC9).
  const text = {
    ...fullText('de', tag),
    title: `"Zitat" <b>fett</b> </script><script>window.__req124 = 1</script> & ${tag}`,
    summary: `Kurz: </SCRIPT> "a" > b < c ${tag}`,
  };
  const post = await posts.create({ texts: [text] });
  await posts.publish(post.id);
  const api = (await (await request.get(`/api/posts/${post.slug}?lang=de`)).json()) as { title: string; summary: string; publishedAt: string; updatedAt: string };
  expect(api.title).toBe(text.title);
  expect(api.publishedAt, 'publishedAt aus der API ist ISO 8601').toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
  expect(api.updatedAt, 'updatedAt aus der API ist ISO 8601').toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);

  const person = { '@type': 'Person', name: 'Marvin Jakob', url: `${baseURL}/de/profil` };
  // Auch unter /en/… wird die deutsche Fassung angezeigt und beschrieben (REQ-124-AC8).
  for (const lang of ['de', 'en'] as const) {
    const url = `/${lang}/blog/${post.slug}`;
    const h = await head(request, url);
    const ld = one(h, url);
    expect(ld, `REQ-124-AC2: BlogPosting auf ${url}`).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: text.title,
      description: text.summary,
      datePublished: api.publishedAt,
      dateModified: api.updatedAt,
      inLanguage: 'de',
      mainEntityOfPage: `${baseURL}/de/blog/${post.slug}`,
      image: baseURL + IMAGE,
      author: person,
      publisher: person,
    });
    expect(ld.mainEntityOfPage, 'REQ-124-AC8: mainEntityOfPage entspricht canonical').toBe(h.canonical);
    expect(h.hreflang.some((x) => x.startsWith('en ')), 'REQ-124-AC8: keine englische Fassung behauptet').toBe(false);
    expect(h.meta['article:published_time'], 'REQ-124-AC3').toBe(api.publishedAt);
    expect(h.meta['article:modified_time'], 'REQ-124-AC3').toBe(api.updatedAt);
    expect(h.title, 'REQ-124-AC11: Tab-Titel unverändert').toBe(`${SITE} ${text.title}`);
    expectDefaultImage(h, baseURL!, 'de', url);
    // REQ-124-AC9: Der Block endet erst an seinem eigenen schließenden Tag.
    expect(h.blocks[0], 'REQ-124-AC9: kein „<“ im JSON-LD-Block').not.toContain('<');
  }

  // REQ-124-AC9 im Browser: genau ein Block, als JSON lesbar, und der Text aus dem Titel wurde nicht ausgeführt.
  await page.goto(`/de/blog/${post.slug}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(tag);
  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts).toHaveCount(1);
  expect((JSON.parse((await scripts.textContent())!) as Json).headline).toBe(text.title);
  expect(await page.evaluate(() => (window as unknown as { __req124?: number }).__req124), 'Text aus dem Titel wurde nicht als Skript ausgeführt').toBeUndefined();
});
