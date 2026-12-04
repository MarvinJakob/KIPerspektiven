// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { components } from '../api/schema';
import { i18n } from '../i18n';
import { PREVIEW_KEY, previewWindow, type PreviewDraft } from '../lib/articlePreview';
import { LangContext, type Lang } from '../lib/lang';
import { ArticlePreviewPage } from './ArticlePreview';

// Anforderung #141: Vorschauseite für Themenartikel mit simulierter API. Sollwerte (Kennzeichnung, Hinweistexte,
// Anfrage) aus der Spezifikation REQ-141 im Ticket. Den Vergleich mit der veröffentlichten Artikelseite im Browser
// prüft der Fidelity-Test app/e2e/tests/141-themenartikel-vorschau.spec.ts.

type Text = components['schemas']['ArticleText'];
type Input = components['schemas']['ArticlePreviewInput'];

const de: Text = { title: 'Ungespeicherter Titel', subtitle: 'Deutscher Untertitel', blocks: [{ kind: 'paragraph', text: 'Ungespeicherter Absatz' }] };
const en: Text = { title: 'English title', subtitle: 'English subtitle', blocks: [{ kind: 'paragraph', text: 'English content' }] };
const draft: PreviewDraft = { id: 12, authorId: 3, de, en, editorPath: '/redaktion/themenartikel/12' };
const empty: Text = { title: '', blocks: [] };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ME = { id: 3, email: 'ada@example.test', displayName: 'Ada Autorin', roles: ['editor'], csrfToken: 'csrf-141' };
/** Antwort der Vorschau-Schnittstelle: die angefragte Fassung in der Form der Artikelseite. */
const published = (input: Input) => json({ lang: input.lang, content: input.lang === 'en' && input.en ? input.en : input.de, authorName: 'Ada Autorin', updated: '2026-12-04' });

let root: Root;
let host: HTMLElement;
let leave: ReturnType<typeof vi.fn<(target: string) => void>>;
const originalLeave = previewWindow.leave;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  leave = vi.fn<(target: string) => void>();
  previewWindow.leave = leave;
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  sessionStorage.clear();
  previewWindow.leave = originalLeave;
  vi.unstubAllGlobals();
});

/** Simulierte API: /api/auth/me und die Vorschau-Schnittstelle. Liefert die empfangenen Vorschau-Anfragen. */
function api(preview: (input: Input) => Response = published, me: () => Response = () => json(ME)) {
  const calls: { input: Input; csrf: string | null }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (req: Request) => {
    if (req.url.endsWith('/api/auth/me')) return me();
    if (req.url.endsWith('/api/admin/articles/preview') && req.method === 'POST') {
      const input = (await req.json()) as Input;
      calls.push({ input, csrf: req.headers.get('X-CSRF-Token') });
      return preview(input);
    }
    return json({ message: 'unbekannt' }, 404);
  }));
  return calls;
}

function open(lang: Lang = 'de', stored: PreviewDraft | null = draft) {
  if (stored) sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(stored));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = createRoot(host);
  act(() =>
    root.render(
      <MemoryRouter initialEntries={[`/${lang}/vorschau/themenartikel`]}>
        <LangContext.Provider value={{ lang, t: i18n.getFixedT(lang) }}>
          <QueryClientProvider client={client}>
            <Routes>
              <Route path="/:lang/vorschau/themenartikel" element={<ArticlePreviewPage />} />
            </Routes>
          </QueryClientProvider>
        </LangContext.Provider>
      </MemoryRouter>,
    ),
  );
}

const bar = () => host.querySelector('[role="region"][aria-label="Vorschau"]');
const back = () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Zurück zum Editor');
const text = () => host.textContent ?? '';
const shown = (expected: string) => vi.waitFor(() => expect(text()).toContain(expected), { timeout: 2000, interval: 5 });
const title = (expected: string) => vi.waitFor(() => expect(host.querySelector('article h1')?.textContent).toBe(expected), { timeout: 2000, interval: 5 });

describe('REQ-141-AC1: gekennzeichnete Vorschau mit dem Bearbeitungsstand', () => {
  it('zeigt den ungespeicherten Stand aus dem Editor unter einer Vorschauleiste', async () => {
    const calls = api();
    open();
    await title('Ungespeicherter Titel');
    expect(host.querySelector('article')?.textContent).toContain('Ungespeicherter Absatz');
    expect(calls).toEqual([{ input: { lang: 'de', id: 12, authorId: 3, de, en }, csrf: 'csrf-141' }]);
    expect(bar()?.textContent).toContain('Vorschau');
    expect(bar()?.textContent).toContain('Deutsche Fassung');
    expect(bar()?.textContent).toContain('Nur für die Redaktion sichtbar');
    // Die Leiste steht vor dem Artikel und gehört nicht zu ihm.
    const article = host.querySelector('article')!;
    expect(bar()!.compareDocumentPosition(article) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(article.contains(bar())).toBe(false);
    expect(document.title).toBe('KI Perspektiven Vorschau');
  });
});

describe('REQ-141-AC2: Darstellung der Artikelseite', () => {
  it('nutzt den Artikelkopf der Artikelseite mit Untertitel, Autor und Stand', async () => {
    api();
    open();
    await title('Ungespeicherter Titel');
    const head = host.querySelector('article[lang="de"] > header.article-head')!;
    expect(head.querySelector('.article-subtitle')?.textContent).toBe('Deutscher Untertitel');
    expect(head.querySelector('.byline strong')?.textContent).toBe('Ada Autorin');
    expect(head.querySelector('.byline time')?.getAttribute('datetime')).toBe('2026-12-04');
    expect(host.querySelector('article .managed-article p')?.textContent).toBe('Ungespeicherter Absatz');
  });

  it('ohne Untertitel entfällt die Untertitelzeile', async () => {
    api();
    open('de', { ...draft, de: { title: 'Nur Titel', blocks: de.blocks } });
    await title('Nur Titel');
    expect(host.querySelector('.article-subtitle')).toBeNull();
  });
});

describe('REQ-141-AC3: gewählte Sprachfassung', () => {
  it('die englische Vorschauadresse zeigt Titel, Untertitel und Inhalt der englischen Fassung', async () => {
    const calls = api();
    open('en');
    await title('English title');
    expect(calls[0].input.lang).toBe('en');
    expect(host.querySelector('article[lang="en"] .article-subtitle')?.textContent).toBe('English subtitle');
    expect(host.querySelector('article')?.textContent).toContain('English content');
    expect(host.querySelector('article')?.textContent).not.toContain('Ungespeicherter Absatz');
    expect(bar()?.textContent).toContain('Englische Fassung');
  });
});

describe('REQ-141-AC4: Rückkehr zum Editor', () => {
  it('„Zurück zum Editor“ ist eine Schaltfläche und verlässt die Vorschau zum Editor des Entwurfs', async () => {
    api();
    open();
    await title('Ungespeicherter Titel');
    expect(back()?.getAttribute('type')).toBe('button');
    act(() => back()!.click());
    expect(leave).toHaveBeenCalledExactlyOnceWith('/redaktion/themenartikel/12');
  });
});

describe('REQ-141-AC6: Hinweise statt Artikel', () => {
  const hint = async (expected: string) => {
    await shown(expected);
    expect(host.querySelector('article')).toBeNull();
    expect(bar(), 'Vorschauleiste bleibt sichtbar').not.toBeNull();
    expect(back(), 'Rückweg bleibt erreichbar').toBeDefined();
  };

  it('leere deutsche Fassung', async () => {
    const calls = api();
    open('de', { ...draft, de: empty });
    await hint('Die deutsche Fassung ist noch leer. Bitte im Editor Titel und Inhalt eingeben.');
    expect(calls).toEqual([]);
  });

  it('leere englische Fassung', async () => {
    const calls = api();
    open('en', { id: 12, authorId: 3, de, editorPath: '/redaktion/themenartikel/12' });
    await hint('Die englische Fassung ist noch leer. Auf der Website erscheint in diesem Fall die deutsche Fassung.');
    expect(calls).toEqual([]);
  });

  it('Ladefehler mit erneutem Versuch', async () => {
    let fail = true;
    api((input) => (fail ? json({ message: 'Interner Fehler.' }, 500) : published(input)));
    open();
    await hint('Die Vorschau konnte nicht geladen werden. Die Eingaben im Editor bleiben erhalten.');
    fail = false;
    const retry = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Erneut versuchen')!;
    act(() => retry.click());
    await title('Ungespeicherter Titel');
  });

  it('kein Bearbeitungsstand: Hinweis und Rückweg zur Artikelverwaltung', async () => {
    const calls = api();
    open('de', null);
    await hint('Für diese Ansicht liegt kein Bearbeitungsstand vor. Bitte die Vorschau im Editor über „Vorschau“ öffnen.');
    expect(calls).toEqual([]);
    act(() => back()!.click());
    expect(leave).toHaveBeenCalledExactlyOnceWith('/redaktion/themenartikel');
  });

  it('abgelaufene Sitzung', async () => {
    const calls = api(published, () => json({ message: 'Anmeldung erforderlich.' }, 401));
    open();
    await hint('Für die Vorschau ist eine Anmeldung mit Redaktionsberechtigung erforderlich.');
    expect(calls).toEqual([]);
  });

  it('fehlende Redaktionsberechtigung', async () => {
    api(() => json({ message: 'Keine Berechtigung für diesen Bereich.' }, 403));
    open();
    await hint('Für die Vorschau ist eine Anmeldung mit Redaktionsberechtigung erforderlich.');
  });

  it('A1: nicht speicherbarer Stand nennt die Meldung des Speicherns', async () => {
    api(() => json({ message: 'Bitte einen Alternativtext für Bild 1 eingeben.' }, 422));
    open();
    await hint('Die Vorschau kann diesen Stand noch nicht anzeigen: Bitte einen Alternativtext für Bild 1 eingeben.');
  });
});
