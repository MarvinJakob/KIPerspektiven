// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../i18n';
import { LangContext, type Lang } from '../lib/lang';
import { Home } from './Home';

// Unit-Tests zur Startseite: Ziele der Themenzeilen (Ticket #132) und der Schaltfläche im Einstieg (Ticket #131).
// Sollwerte stammen aus den Tickets: `/themen/<slug>` und `/themenartikel/<id>` sowie die Seite „KI Readiness“
// (`/themen/ai-audit`), jeweils in der Sprache der Seite. Die Tests laufen auf Englisch, damit ein fest auf
// Deutsch verdrahtetes Ziel auffällt. Gestaltung und Klickfläche prüfen die Fidelity-Tests im Browser.
// Ticket #162: Der Fokus-Eintrag eines Themenartikels zeigt Abstract-Titel und Abstract (REQ-162-AC2, REQ-162-AC3).

const ARTICLE = { id: 4711, title: 'Redaktioneller Themenartikel', subtitle: 'Unterzeile' };
/** Antwort der simulierten API; einzelne Tests ersetzen sie. */
let items: object[];
const SLUGS = ['softwareentwicklung', 'vibe-coding'] as const;
const LANG: Lang = 'en';

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  items = [ARTICLE];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (req: Request) => {
      const url = new URL(req.url);
      if (url.pathname !== '/api/articles') throw new Error(`unerwarteter Abruf ${url.pathname}`);
      return new Response(JSON.stringify({ items }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function render(lang: Lang, expectedRows = 3) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = createRoot(host);
  act(() =>
    root.render(
      <MemoryRouter initialEntries={[`/${lang}`]}>
        <LangContext.Provider value={{ lang, t: i18n.getFixedT(lang) }}>
          <QueryClientProvider client={client}>
            <Home />
          </QueryClientProvider>
        </LangContext.Provider>
      </MemoryRouter>,
    ),
  );
  // Zwei feste Themen plus die redaktionellen Themenartikel aus der simulierten API
  await vi.waitFor(() => expect(rows()).toHaveLength(expectedRows), { timeout: 2000, interval: 5 });
}

const rows = () => [...host.querySelectorAll<HTMLLIElement>('#themen-liste > li')];

describe('Startseite', () => {
  it('REQ-132-AC1 REQ-132-AC2 REQ-132-AC4: jede Themenzeile führt zum Artikel in der Sprache der Seite', async () => {
    await render(LANG);
    const targets = rows().map((li) => li.querySelector('a')?.getAttribute('href'));
    expect(targets).toEqual([...SLUGS.map((slug) => `/${LANG}/themen/${slug}`), `/${LANG}/themenartikel/${ARTICLE.id}`]);
  });

  it('REQ-131-AC4: die Schaltfläche im Einstieg ist ein Link zur Seite „KI Readiness“ der Sprache', async () => {
    await render(LANG);
    const actions = [...host.querySelectorAll<HTMLElement>('.home-hero a, .home-hero button')];
    expect(actions.map((el) => [el.tagName, el.getAttribute('href')])).toEqual([['A', `/${LANG}/themen/ai-audit`]]);
  });

  it('REQ-162-AC2: der Fokus-Eintrag zeigt den Abstract-Titel als Link zum Artikel und das Abstract als Kurztext', async () => {
    items = [{ ...ARTICLE, abstractTitle: 'Überschrift des Teasers', abstract: 'Kurztext des Teasers' }];
    await render(LANG);
    const entry = rows()[2];
    const link = entry.querySelector('h3 a');
    expect(link?.textContent).toBe('Überschrift des Teasers');
    expect(link?.getAttribute('href')).toBe(`/${LANG}/themenartikel/${ARTICLE.id}`);
    expect([...entry.querySelectorAll('.home-topic-copy > p')].map((p) => p.textContent)).toEqual(['Kurztext des Teasers']);
    expect(entry.textContent).not.toContain(ARTICLE.title);
    expect(entry.textContent).not.toContain(ARTICLE.subtitle);
  });

  it('REQ-162-AC3: ohne Abstract-Felder stehen Artikeltitel und Untertitel im Eintrag, ohne Untertitel kein Kurztext', async () => {
    items = [ARTICLE, { id: 4712, title: 'Artikel ohne Untertitel' }];
    await render(LANG, 4);
    const [withSubtitle, bare] = rows().slice(2);
    expect(withSubtitle.querySelector('h3 a')?.textContent).toBe(ARTICLE.title);
    expect(withSubtitle.querySelector('.home-topic-copy > p')?.textContent).toBe(ARTICLE.subtitle);
    expect(bare.querySelector('h3 a')?.textContent).toBe('Artikel ohne Untertitel');
    expect(bare.querySelector('.home-topic-copy > p')).toBeNull();
  });
});
