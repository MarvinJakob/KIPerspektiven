// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PasswordInput } from './PasswordInput';

// Anforderung #6: Das Startpasswort ist maskiert und nur beim Gedrückthalten des Icons lesbar.
// Beobachtbar ist die Maskierung am Feldtyp: `password` zeigt Punkte, `text` zeigt Klartext.
// Bis #167 prüfte app/e2e/tests/06-passwort-maskieren.spec.ts dieselben Abläufe im Browser; die Regel braucht
// kein Backend und liegt seitdem auf dieser Ebene.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PASSWORD = 'geheim-start-42';
const REVEAL = 'Passwort anzeigen, solange gedrückt';

let root: Root;
let host: HTMLElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<PasswordInput id="startpasswort" defaultValue={PASSWORD} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const field = () => host.querySelector<HTMLInputElement>('#startpasswort')!;
const reveal = () => host.querySelector<HTMLButtonElement>(`button[aria-label="${REVEAL}"]`)!;
/** Zeigerereignis der linken Maustaste auf dem Icon. `pointerout` mit Ziel außerhalb meldet React als Verlassen. */
const pointer = (type: string, init: PointerEventInit = {}) =>
  act(() => void reveal().dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, ...init })));

describe('Passwortfeld mit Anzeige nur beim Gedrückthalten', () => {
  it('REQ-6-AC1: ohne Bedienung ist das Passwort maskiert', () => {
    expect(field().type).toBe('password');
    expect(field().value).toBe(PASSWORD);
    expect(reveal().getAttribute('aria-controls')).toBe('startpasswort');
  });

  it('REQ-6-AC2: Gedrückthalten zeigt das Passwort, Loslassen maskiert es sofort', () => {
    pointer('pointerdown');
    expect(field().type, 'gedrückt').toBe('text');
    expect(field().value).toBe(PASSWORD);
    pointer('pointerup');
    expect(field().type, 'losgelassen').toBe('password');
  });

  it('REQ-6-AC3: Verlassen des Icons bei gedrückter Taste und Abbruch maskieren sofort', () => {
    pointer('pointerdown');
    expect(field().type).toBe('text');
    pointer('pointerout', { relatedTarget: document.body });
    expect(field().type, 'Zeiger hat das Icon verlassen').toBe('password');
    pointer('pointerup');
    expect(field().type, 'Loslassen außerhalb').toBe('password');

    pointer('pointerdown');
    expect(field().type).toBe('text');
    pointer('pointercancel');
    expect(field().type, 'abgebrochen').toBe('password');
  });

  it('REQ-6-AC3: ein kurzer Klick schaltet keine dauerhafte Anzeige ein; andere Maustasten zeigen nichts', () => {
    for (let i = 0; i < 2; i++) {
      pointer('pointerdown');
      pointer('pointerup');
      act(() => reveal().click());
      expect(field().type, `nach Klick ${i + 1}`).toBe('password');
    }
    pointer('pointerdown', { button: 2 });
    expect(field().type, 'rechte Maustaste').toBe('password');
  });

  it('REQ-6-AC4: die Leertaste zeigt das Passwort, solange sie gedrückt ist', () => {
    const key = (type: string) => act(() => void reveal().dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true })));
    key('keydown');
    expect(field().type, 'Leertaste gedrückt').toBe('text');
    key('keyup');
    expect(field().type, 'Leertaste losgelassen').toBe('password');
  });
});
