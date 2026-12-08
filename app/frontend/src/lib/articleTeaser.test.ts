import { describe, expect, it } from 'vitest';
import { articleTeaser } from './articleTeaser';

// Anforderung #162: Abstract-Titel und Abstract für den Teaser unter „Aktuell im Fokus“.
// Sollwerte aus den Akzeptanzkriterien REQ-162-AC2 und REQ-162-AC3 im Ticket: Der Abstract-Titel ersetzt die
// Überschrift, das Abstract den Kurztext. Ein leeres Feld fällt einzeln auf Artikeltitel bzw. Untertitel zurück.

const article = { id: 1, title: 'Artikeltitel', subtitle: 'Untertitel' };

describe('Teaser-Texte eines Themenartikels', () => {
  it('REQ-162-AC2: Abstract-Titel und Abstract ersetzen Artikeltitel und Untertitel', () => {
    expect(articleTeaser({ ...article, abstractTitle: 'Teaser-Überschrift', abstract: 'Kurztext' })).toEqual({ title: 'Teaser-Überschrift', text: 'Kurztext' });
  });

  it.each([
    ['fehlender Abstract-Titel', { abstract: 'Kurztext' }, { title: 'Artikeltitel', text: 'Kurztext' }],
    ['fehlendes Abstract', { abstractTitle: 'Teaser-Überschrift' }, { title: 'Teaser-Überschrift', text: 'Untertitel' }],
    ['beide Felder fehlen (Artikel vor #162)', {}, { title: 'Artikeltitel', text: 'Untertitel' }],
    ['beide Felder geleert', { abstractTitle: '', abstract: '' }, { title: 'Artikeltitel', text: 'Untertitel' }],
    ['nur Leerraum', { abstractTitle: '  ', abstract: ' \n\t' }, { title: 'Artikeltitel', text: 'Untertitel' }],
  ])('REQ-162-AC3: %s fällt einzeln auf den Artikel zurück', (_name, fields, expected) => {
    expect(articleTeaser({ ...article, ...fields })).toEqual(expected);
  });

  it('REQ-162-AC3: ohne Abstract und ohne Untertitel bleibt der Kurztext leer', () => {
    expect(articleTeaser({ id: 1, title: 'Artikeltitel' })).toEqual({ title: 'Artikeltitel', text: '' });
    expect(articleTeaser({ id: 1, title: 'Artikeltitel', subtitle: ' ', abstractTitle: 'Teaser-Überschrift' })).toEqual({ title: 'Teaser-Überschrift', text: '' });
  });
});
