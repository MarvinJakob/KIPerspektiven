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
// Ticket #164: Die Liste folgt der Reihenfolge der API (neueste Erstveröffentlichung zuerst), ist eine ungeordnete
// Liste ohne Nummern und zeigt je Eintrag das Artikel-Topic der Sprachfassung als Themenzeile über der Überschrift.
// Die beiden Artikel mit Themenadresse kommen wie alle Einträge aus der API und behalten Leitfrage und Kurztext.

const ARTICLE = { id: 4711, title: 'Redaktioneller Themenartikel', subtitle: 'Unterzeile' };
const VIBE = { id: 2, title: 'Vibe Coding', subtitle: 'Welcome to Vibe Coding', topicSlug: 'vibe-coding', topic: 'Vibe Coding' };
const SOFTWARE = { id: 1, title: 'AI in Software Development', topicSlug: 'softwareentwicklung', topic: 'Software Development' };
/** Antwort der simulierten API in der Reihenfolge der Erstveröffentlichung; einzelne Tests ersetzen sie. */
let items: object[];
const LANG: Lang = 'en';
const articlePath = (id: number) => `/${LANG}/themenartikel/${id}`;
const topicPath = (slug: string) => `/${LANG}/themen/${slug}`;

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  items = [ARTICLE, VIBE, SOFTWARE];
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
  // Je veröffentlichtem Themenartikel der simulierten API ein Eintrag
  await vi.waitFor(() => expect(rows()).toHaveLength(expectedRows), { timeout: 2000, interval: 5 });
}

const rows = () => [...host.querySelectorAll<HTMLLIElement>('#themen-liste > li')];
const targets = () => rows().map((li) => li.querySelector('a')?.getAttribute('href'));
const row = (path: string) => rows().find((li) => li.querySelector('a')?.getAttribute('href') === path)!;
/** Themenzeile eines Eintrags: der Absatz vor der Überschrift. */
const kicker = (li: HTMLLIElement) => {
  const before = li.querySelector('h3')?.previousElementSibling;
  return before?.tagName === 'P' ? before.textContent : null;
};

describe('Startseite', () => {
  it('REQ-132-AC1 REQ-132-AC2 REQ-132-AC4: jede Themenzeile führt zum Artikel in der Sprache der Seite', async () => {
    await render(LANG);
    expect(targets()).toEqual([articlePath(ARTICLE.id), topicPath('vibe-coding'), topicPath('softwareentwicklung')]);
  });

  it('REQ-164-AC1: die Einträge stehen in der Reihenfolge der API, die Themeneinträge je einmal mit Leitfrage und Kurztext', async () => {
    items = [VIBE, { id: 12, title: 'Neuer' }, SOFTWARE, { id: 11, title: 'Älter' }];
    await render(LANG, 4);
    expect(targets()).toEqual([topicPath('vibe-coding'), articlePath(12), topicPath('softwareentwicklung'), articlePath(11)]);
    // Leitfrage und Kurztext der englischen Startseite (Ticket #34), nicht Titel und Untertitel des Artikels.
    const software = row(topicPath('softwareentwicklung'));
    expect(software.querySelector('h3 a')?.textContent).toBe('If AI takes the boring work off our hands, will software development finally become more creative?');
    expect(software.querySelector('h3 + p')?.textContent).toBe('How agent teams build software with clear tests and gates – and where people keep the responsibility.');
    expect(row(topicPath('vibe-coding')).textContent).not.toContain(VIBE.subtitle);
  });

  it('REQ-164-AC2: die Liste ist ungeordnet und zeigt keine laufenden Nummern', async () => {
    await render(LANG);
    expect(host.querySelector('#themen-liste')?.tagName).toBe('UL');
    for (const li of rows()) {
      const texts = [...li.querySelectorAll('*')].filter((el) => el.children.length === 0).map((el) => el.textContent?.trim());
      expect(texts.filter((text) => /^\d+$/.test(text ?? ''))).toEqual([]);
    }
  });

  it('REQ-164-AC3 REQ-164-AC5: das Topic der Sprachfassung steht als Themenzeile über der Überschrift', async () => {
    items = [{ ...ARTICLE, topic: 'Quality' }, VIBE, SOFTWARE];
    await render(LANG);
    expect(rows().map(kicker)).toEqual(['Quality', 'Vibe Coding', 'Software Development']);
    // Titel und Untertitel bleiben eigene Angaben des Eintrags.
    const entry = row(articlePath(ARTICLE.id));
    expect(entry.querySelector('h3 a')?.textContent).toBe(ARTICLE.title);
    expect(entry.querySelector('h3 + p')?.textContent).toBe(ARTICLE.subtitle);
  });

  it('REQ-164-AC4: ohne Topic entfällt die Themenzeile, Titel und Untertitel bleiben sichtbar', async () => {
    items = [ARTICLE, { id: 4712, title: 'Nur Leerraum', topic: '  ' }, { ...VIBE, topic: '' }];
    await render(LANG);
    expect(rows().map(kicker)).toEqual([null, null, null]);
    expect(rows().map((li) => li.querySelectorAll('.home-topic-copy > p').length)).toEqual([1, 0, 1]);
    expect(row(articlePath(ARTICLE.id)).querySelector('h3 a')?.textContent).toBe(ARTICLE.title);
    expect(row(articlePath(ARTICLE.id)).querySelector('h3 + p')?.textContent).toBe(ARTICLE.subtitle);
    expect(row(topicPath('vibe-coding')).querySelector('h3 a')?.textContent).toBe('You describe what you want and AI writes the code. What could possibly go wrong?');
  });

  it('REQ-131-AC4: die Schaltfläche im Einstieg ist ein Link zur Seite „KI Readiness“ der Sprache', async () => {
    await render(LANG);
    const actions = [...host.querySelectorAll<HTMLElement>('.home-hero a, .home-hero button')];
    expect(actions.map((el) => [el.tagName, el.getAttribute('href')])).toEqual([['A', `/${LANG}/themen/ai-audit`]]);
  });

  it('REQ-162-AC2: der Fokus-Eintrag zeigt den Abstract-Titel als Link zum Artikel und das Abstract als Kurztext', async () => {
    items = [{ ...ARTICLE, abstractTitle: 'Überschrift des Teasers', abstract: 'Kurztext des Teasers' }, VIBE, SOFTWARE];
    await render(LANG);
    const entry = row(articlePath(ARTICLE.id));
    const link = entry.querySelector('h3 a');
    expect(link?.textContent).toBe('Überschrift des Teasers');
    expect(link?.getAttribute('href')).toBe(`/${LANG}/themenartikel/${ARTICLE.id}`);
    expect([...entry.querySelectorAll('.home-topic-copy > p')].map((p) => p.textContent)).toEqual(['Kurztext des Teasers']);
    expect(entry.textContent).not.toContain(ARTICLE.title);
    expect(entry.textContent).not.toContain(ARTICLE.subtitle);
  });

  it('REQ-162-AC3: ohne Abstract-Felder stehen Artikeltitel und Untertitel im Eintrag, ohne Untertitel kein Kurztext', async () => {
    items = [ARTICLE, { id: 4712, title: 'Artikel ohne Untertitel' }];
    await render(LANG, 2);
    const [withSubtitle, bare] = rows();
    expect(withSubtitle.querySelector('h3 a')?.textContent).toBe(ARTICLE.title);
    expect(withSubtitle.querySelector('.home-topic-copy > p')?.textContent).toBe(ARTICLE.subtitle);
    expect(bare.querySelector('h3 a')?.textContent).toBe('Artikel ohne Untertitel');
    expect(bare.querySelector('.home-topic-copy > p')).toBeNull();
  });
});
