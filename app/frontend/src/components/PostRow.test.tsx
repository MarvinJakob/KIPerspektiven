// @vitest-environment happy-dom
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import type { PostSummary } from '../api/client';
import { LangContext } from '../lib/lang';
import { PostList } from './PostRow';

// Anforderung #138, REQ-138-AC5: Beitragszeilen zeigen ein Vorschaubild nur bei vorhandenem Titelbild.
// Layout und Breiten der News-Seiten wurden bei der Umsetzung im Browser geprüft; eine eigene Spec gibt es nicht mehr.
const post = (slug: string, cover?: PostSummary['cover']): PostSummary => ({
  slug,
  lang: 'de',
  title: `Titel ${slug}`,
  summary: `Kurztext ${slug}`,
  publishedAt: '2026-11-24T08:00:00Z',
  featured: false,
  topics: [{ slug: 'softwareentwicklung', lang: 'de', title: 'KI in der Softwareentwicklung', label: 'Softwareentwicklung' }],
  translations: ['de'],
  cover,
});

const cover = { src: '/media/abc-960.jpg', srcset: '/media/abc-480.jpg 480w, /media/abc-960.jpg 960w', width: 960, height: 720, alt: 'Stadion von oben' };

function rows(posts: PostSummary[]) {
  const t = ((key: string) => key) as unknown as TFunction;
  const html = renderToStaticMarkup(
    <MemoryRouter>
      <LangContext.Provider value={{ lang: 'de', t }}>
        <PostList posts={posts} />
      </LangContext.Provider>
    </MemoryRouter>,
  );
  const root = new DOMParser().parseFromString(`<div id="root">${html}</div>`, 'text/html').getElementById('root')!;
  return [...root.querySelectorAll<HTMLAnchorElement>('a[href^="/de/blog/"]')];
}

describe('Beitragszeile', () => {
  it('REQ-138-AC5: in einer gemischten Liste erhält nur die Zeile mit Titelbild ein Bild', () => {
    const list = rows([post('ohne-bild'), post('mit-bild', cover), post('auch-ohne')]);
    expect(list.map((r) => r.querySelectorAll('img').length)).toEqual([0, 1, 0]);
    expect(list.map((r) => r.querySelectorAll('svg').length)).toEqual([0, 0, 0]);
  });
});
