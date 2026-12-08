// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../i18n';
import { LangContext } from '../lib/lang';

// Unit-Tests zu REQ-167-AC4 (Ticket #167): mobiles Hauptmenü der öffentlichen Kopfzeile. Sollwerte aus DESIGN.md
// („Mobiles Menü: Button mit aria-expanded und aria-controls. Schließt bei Linkwahl, Klick außerhalb,
// Fokuswechsel aus dem Header und Esc. Bei Esc Fokus zum Menübutton zurückgeben.“). Ob der Button bis 650 px
// sichtbar ist und das Menü Navigation und Sprachwahl zeigt, prüft app/e2e/tests/167-hauptmenue-mobil.spec.ts
// im Browser; hier gilt der Zustand des Menüs unabhängig von der Breite.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Themen und Artikel kommen aus der API; die Kopfzeile wird ohne Backend geprüft.
vi.mock('../api/client', async (original) => ({
  ...(await original<typeof import('../api/client')>()),
  useTopics: () => ({ data: [] }),
  useArticles: () => ({ data: [] }),
}));

const { Header } = await import('./Header');

let root: Root;
let host: HTMLElement;
let outside: HTMLButtonElement;
let path = '';

function Location() {
  path = useLocation().pathname;
  return null;
}

beforeEach(() => {
  host = document.createElement('div');
  outside = document.createElement('button');
  document.body.append(host, outside);
  root = createRoot(host);
  act(() =>
    root.render(
      <LangContext.Provider value={{ lang: 'de', t: i18n.getFixedT('de') }}>
        <MemoryRouter initialEntries={['/de']}>
          <Header />
          <Location />
        </MemoryRouter>
      </LangContext.Provider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  outside.remove();
});

const toggle = () => [...host.querySelectorAll('button')].find((b) => b.textContent === 'Menü')!;
const menu = () => document.getElementById(toggle().getAttribute('aria-controls') ?? '')!;
const isOpen = () => toggle().getAttribute('aria-expanded') === 'true' && menu().classList.contains('is-open');
const isClosed = () => toggle().getAttribute('aria-expanded') === 'false' && !menu().classList.contains('is-open');
const click = (el: Element) => act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })));
const link = (name: string) => [...menu().querySelectorAll('a')].find((a) => a.textContent === name)!;

describe('REQ-167-AC4: mobiles Hauptmenü', () => {
  it('der Menübutton klappt Navigation und Sprachwahl auf und wieder zu', () => {
    expect(isClosed(), 'anfangs geschlossen').toBe(true);
    // Das gesteuerte Element enthält Navigation und Sprachwahl.
    expect(['News', 'KI Readiness', 'Profil'].map((name) => link(name)?.getAttribute('href'))).toEqual(['/de/blog', '/de/themen/ai-audit', '/de/profil']);
    expect(menu().querySelector('[role="group"][aria-label="Sprache"]')).not.toBeNull();

    click(toggle());
    expect(isOpen(), 'nach dem ersten Klick offen').toBe(true);
    click(toggle());
    expect(isClosed(), 'nach dem zweiten Klick geschlossen').toBe(true);
  });

  it('die Wahl eines Ziels öffnet die Zielseite und schließt das Menü', () => {
    click(toggle());
    click(link('Profil'));
    expect(path).toBe('/de/profil');
    expect(isClosed()).toBe(true);
  });

  it('ein Klick außerhalb schließt das Menü; Esc schließt es und gibt den Fokus an den Menübutton zurück', () => {
    click(toggle());
    click(outside);
    expect(isClosed(), 'Klick außerhalb').toBe(true);

    click(toggle());
    link('News').focus();
    act(() => void link('News').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
    expect(isClosed(), 'Esc').toBe(true);
    expect(document.activeElement).toBe(toggle());
    expect(path, 'Esc wechselt die Seite nicht').toBe('/de');
  });
});
