// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../i18n';
import { LangContext, type Lang } from '../lib/lang';
import { PostPage } from './Post';

// Unit-Test zu REQ-156-AC1 und REQ-156-AC2 (Ticket #156) über die Beitragsseite mit simulierter API.
// Die Beschriftungen sind im Ticket festgelegt und stehen hier unabhängig von den Sprachdateien.
const LABEL = { de: 'Zum Thema', en: 'View topic' } as const;
const HEADING = { de: 'Mehr zum Thema Softwareentwicklung', en: 'More on Software Development' } as const;
const TOPIC_LABEL = { de: 'Softwareentwicklung', en: 'Software Development' } as const;

const topicRef = (lang: Lang) => ({ slug: 'softwareentwicklung', lang, title: TOPIC_LABEL[lang], label: TOPIC_LABEL[lang] });
const summary = (slug: string, lang: Lang) => ({
  slug,
  lang,
  title: `Titel ${slug}`,
  summary: `Kurztext ${slug}`,
  publishedAt: '2026-12-01T08:00:00Z',
  featured: false,
  topics: [topicRef(lang)],
  translations: [lang],
});

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function render(lang: Lang) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (req: Request) => {
      const path = new URL(req.url).pathname;
      const body =
        path === '/api/posts/aktuell'
          ? { ...summary('aktuell', lang), bodyMarkdown: 'Text', readingMinutes: 3, updatedAt: '2026-12-01T08:00:00Z' }
          : path === '/api/topics/softwareentwicklung'
            ? {
                ...topicRef(lang),
                summary: '',
                intro: '',
                postCount: 2,
                translations: [lang],
                posts: [summary('aktuell', lang), summary('weiterer', lang)],
              }
            : undefined;
      if (!body) throw new Error(`unerwarteter Abruf ${path}`);
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  root = createRoot(host);
  act(() =>
    root.render(
      <MemoryRouter initialEntries={[`/${lang}/blog/aktuell`]}>
        <LangContext.Provider value={{ lang, t: i18n.getFixedT(lang) }}>
          <QueryClientProvider client={client}>
            <Routes>
              <Route path="/:lang/blog/:slug" element={<PostPage />} />
            </Routes>
          </QueryClientProvider>
        </LangContext.Provider>
      </MemoryRouter>,
    ),
  );
}

describe('Beitragsseite, Abschnitt „Mehr zum Thema“', () => {
  it.each([
    ['REQ-156-AC1', 'de'],
    ['REQ-156-AC2', 'en'],
  ] as const)('%s: Link neben der Überschrift trägt die Beschriftung der Sprache %s und führt zur Themenseite', async (_id, lang) => {
    render(lang);
    await vi.waitFor(() => expect(host.querySelector('#relatedHeading')?.textContent?.trim()).toBe(HEADING[lang]), {
      timeout: 2000,
      interval: 5,
    });
    const section = host.querySelector('#relatedHeading')!.closest('section')!;
    const toTopic = [...section.querySelectorAll('a')].filter((a) => a.getAttribute('href') === `/${lang}/themen/softwareentwicklung`);
    expect(toTopic.map((a) => a.textContent?.trim()), 'Beschriftung des Links zur Themenseite').toEqual([LABEL[lang]]);
    // Der aktuelle Beitrag erscheint nicht unter den weiteren Beiträgen des Themas.
    const rows = [...section.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(rows).toContain(`/${lang}/blog/weiterer`);
    expect(rows).not.toContain(`/${lang}/blog/aktuell`);
  });
});
