import { describe, expect, it, vi } from 'vitest';
import type { components } from '../api/schema';
import { PREVIEW_KEY, hasContent, openPreview, previewDraft, previewPath } from './articlePreview';

// Anforderung #141: Vorschau für Themenartikel. Sollwerte aus der Spezifikation REQ-141 im Ticket.
// Der Editor übergibt seinen Bearbeitungsstand an die Vorschauseite der Webseite; dort liest ihn
// app/frontend/src/lib/articlePreview.ts unter demselben Schlüssel. Fidelity-Test: app/e2e/tests/141-themenartikel-vorschau.spec.ts.

type Text = components['schemas']['ArticleText'];
const text = (title: string, extra: Partial<Text> = {}): Text => ({ title, blocks: [{ kind: 'paragraph', text: `Absatz zu ${title}` }], ...extra });
const empty: Text = { title: '', blocks: [] };

function env(opened: unknown = {}) {
  const stored = new Map<string, string>();
  return {
    stored,
    storage: { setItem: (key: string, value: string) => void stored.set(key, value) },
    open: vi.fn((_url: string, _target: string) => opened),
  };
}

describe('REQ-141-AC1: Bearbeitungsstand für die Vorschau', () => {
  it('neuer, nie gespeicherter Entwurf: ungespeicherte Eingaben ohne Artikel-ID', () => {
    const de = text('Neuer Entwurf', { subtitle: 'Untertitel', layout: 'magazine' });
    expect(previewDraft({ de, en: empty, authorId: 7 })).toEqual({ de, authorId: 7, editorPath: '/redaktion/themenartikel/neu' });
  });

  it('gespeicherter Entwurf: aktueller Stand aus dem Editor mit Artikel-ID und Rückweg', () => {
    const de = text('Geänderter Titel');
    const en = text('Changed title');
    expect(previewDraft({ id: 12, de, en, authorId: 3 })).toEqual({ id: 12, de, en, authorId: 3, editorPath: '/redaktion/themenartikel/12' });
  });

  it('übergibt den Stand im Speicher des Tabs und öffnet die Vorschau in einem neuen Tab', () => {
    const e = env();
    const draft = previewDraft({ id: 12, de: text('Titel'), en: empty, authorId: 3 });
    expect(openPreview(draft, 'de', e)).toBe(true);
    expect(PREVIEW_KEY).toBe('ki.themenartikel.vorschau');
    expect(JSON.parse(e.stored.get(PREVIEW_KEY)!)).toEqual(draft);
    expect(e.open).toHaveBeenCalledExactlyOnceWith('/de/vorschau/themenartikel', '_blank');
  });
});

describe('REQ-141-AC3: gewählte Sprachfassung', () => {
  it('die Adresse der Vorschau folgt der Sprachfassung im Editor', () => {
    expect(previewPath('de')).toBe('/de/vorschau/themenartikel');
    expect(previewPath('en')).toBe('/en/vorschau/themenartikel');
    const e = env();
    openPreview(previewDraft({ de: text('Titel'), en: text('Title'), authorId: 1 }), 'en', e);
    expect(e.open).toHaveBeenCalledExactlyOnceWith('/en/vorschau/themenartikel', '_blank');
  });

  it('beide Fassungen reisen mit, damit jede Sprache ihren eigenen Inhalt zeigt', () => {
    const draft = previewDraft({ de: text('Titel'), en: text('Title', { subtitle: 'Subtitle' }), authorId: 1 });
    expect(draft.de.title).toBe('Titel');
    expect(draft.en).toEqual(text('Title', { subtitle: 'Subtitle' }));
  });
});

describe('REQ-141-AC6: leere Fassung und nicht geöffnete Vorschau', () => {
  it('eine Fassung ohne Titel, Untertitel und Inhalt gilt als leer', () => {
    expect(hasContent(empty)).toBe(false);
    expect(hasContent({ title: '   ', subtitle: ' ', blocks: [] })).toBe(false);
    expect(hasContent({ title: 'Titel', blocks: [] })).toBe(true);
    expect(hasContent({ title: '', subtitle: 'Untertitel', blocks: [] })).toBe(true);
    expect(hasContent({ title: '', blocks: [{ kind: 'paragraph', text: 'Absatz' }] })).toBe(true);
  });

  it('REQ-164-AC3: eine Fassung nur mit Artikel-Topic gilt als begonnen und wird gespeichert', () => {
    expect(hasContent({ title: '', topic: 'Qualität', blocks: [] })).toBe(true);
    expect(hasContent({ title: '', topic: '  ', blocks: [] })).toBe(false);
  });

  it('REQ-162-AC1: eine Fassung nur mit Abstract-Titel oder Abstract gilt als begonnen und wird gespeichert', () => {
    expect(hasContent({ title: '', abstractTitle: 'Teaser', blocks: [] })).toBe(true);
    expect(hasContent({ title: '', abstract: 'Kurztext', blocks: [] })).toBe(true);
    expect(hasContent({ title: '', abstractTitle: ' ', abstract: '  ', blocks: [] })).toBe(false);
  });

  it('eine leere englische Fassung wird nicht übergeben', () => {
    expect(previewDraft({ de: text('Titel'), en: { title: ' ', subtitle: '', blocks: [] }, authorId: 1 })).not.toHaveProperty('en');
  });

  it('blockiert der Browser das neue Fenster, meldet der Editor das', () => {
    expect(openPreview(previewDraft({ de: text('Titel'), en: empty, authorId: 1 }), 'de', env(null))).toBe(false);
  });

  it('lässt sich der Stand nicht ablegen, öffnet sich keine Vorschau', () => {
    const e = env();
    e.storage.setItem = () => {
      throw new Error('Speicher voll');
    };
    expect(openPreview(previewDraft({ de: text('Titel'), en: empty, authorId: 1 }), 'de', e)).toBe(false);
    expect(e.open).not.toHaveBeenCalled();
  });
});
