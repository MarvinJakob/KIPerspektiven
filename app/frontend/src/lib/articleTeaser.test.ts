import { describe, expect, it } from 'vitest';
import { articleTeaser, focusEntry } from './articleTeaser';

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

// Anforderung #164: Eintrag unter „Aktuell im Fokus“ mit Artikel-Topic. Sollwerte aus REQ-164-AC3, REQ-164-AC4 und
// der Spezifikation im Ticket: Artikel mit Themenadresse behalten Leitfrage, Kurztext und Ziel `/themen/<slug>`.
describe('Eintrag unter „Aktuell im Fokus“', () => {
  const fixed = [{ slug: 'vibe-coding' as const, title: 'unbenutzt', question: 'Leitfrage', text: 'Kurztext der Startseite' }];

  it('REQ-164-AC3: Themenartikel ohne Themenadresse mit Topic, Teaser-Texten und Ziel /themenartikel/<id>', () => {
    expect(focusEntry({ ...article, id: 7, topic: ' Qualität ', abstractTitle: 'Teaser-Überschrift' }, fixed)).toEqual({
      topic: 'Qualität', title: 'Teaser-Überschrift', text: 'Untertitel', path: '/themenartikel/7',
    });
  });

  it.each([
    ['fehlendes Topic', {}],
    ['geleertes Topic', { topic: '' }],
    ['nur Leerraum', { topic: ' \n' }],
  ])('REQ-164-AC4: %s ergibt keine Themenzeile, Titel und Untertitel bleiben', (_name, fields) => {
    expect(focusEntry({ ...article, ...fields }, fixed)).toEqual({ topic: '', title: 'Artikeltitel', text: 'Untertitel', path: '/themenartikel/1' });
  });

  it('REQ-164-AC1 REQ-164-AC5: Artikel mit Themenadresse behält Leitfrage, Kurztext und Themenadresse; das Topic kommt aus dem Artikel', () => {
    const entry = { ...article, topicSlug: 'vibe-coding', topic: 'Vibe Coding', abstractTitle: 'Teaser-Überschrift', abstract: 'Kurztext' };
    expect(focusEntry(entry, fixed)).toEqual({ topic: 'Vibe Coding', title: 'Leitfrage', text: 'Kurztext der Startseite', path: '/themen/vibe-coding' });
    expect(focusEntry({ ...entry, topic: '' }, fixed).topic).toBe('');
  });

  it('Themenadresse ohne festen Eintrag: Teaser-Texte des Artikels unter seiner Themenadresse', () => {
    expect(focusEntry({ ...article, topicSlug: 'neues-thema' }, fixed)).toEqual({ topic: '', title: 'Artikeltitel', text: 'Untertitel', path: '/themen/neues-thema' });
  });
});
