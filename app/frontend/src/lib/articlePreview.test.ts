import { describe, expect, it } from 'vitest';
import type { components } from '../api/schema';
import { PREVIEW_KEY, editorTarget, isEmptyText, previewRequest, readPreviewDraft, type PreviewDraft } from './articlePreview';

// Anforderung #141: Vorschau für Themenartikel. Sollwerte aus der Spezifikation REQ-141 im Ticket.
// Der Editor legt den Bearbeitungsstand unter PREVIEW_KEY im Speicher des Tabs ab
// (app/frontend-redaktion/src/lib/articlePreview.ts). Fidelity-Test: app/e2e/tests/141-themenartikel-vorschau.spec.ts.

type Text = components['schemas']['ArticleText'];
const de: Text = { title: 'Deutscher Titel', subtitle: 'Deutscher Untertitel', blocks: [{ kind: 'paragraph', text: 'Deutscher Inhalt' }] };
const en: Text = { title: 'English title', subtitle: 'English subtitle', layout: 'wide', blocks: [{ kind: 'paragraph', text: 'English content' }] };
const draft: PreviewDraft = { id: 12, authorId: 3, de, en, editorPath: '/redaktion/themenartikel/12' };
const storage = (value: string | null) => ({ getItem: (key: string) => (key === PREVIEW_KEY ? value : null) });

describe('REQ-141-AC1: Bearbeitungsstand aus dem Editor', () => {
  it('liest den Stand unter dem mit dem Editor vereinbarten Schlüssel', () => {
    expect(PREVIEW_KEY).toBe('ki.themenartikel.vorschau');
    expect(readPreviewDraft(storage(JSON.stringify(draft)))).toEqual(draft);
  });

  it('ein neuer Entwurf hat weder Artikel-ID noch englische Fassung', () => {
    const fresh = { de, authorId: 3, editorPath: '/redaktion/themenartikel/neu' };
    expect(readPreviewDraft(storage(JSON.stringify(fresh)))).toEqual(fresh);
  });
});

describe('REQ-141-AC3: gewählte Sprachfassung', () => {
  it('die Anfrage nennt die Sprache der Vorschauadresse und beide Fassungen', () => {
    expect(previewRequest(draft, 'de')).toEqual({ lang: 'de', id: 12, authorId: 3, de, en });
    expect(previewRequest(draft, 'en')).toEqual({ lang: 'en', id: 12, authorId: 3, de, en });
  });

  it('ohne Artikel-ID und englische Fassung bleiben beide Angaben weg', () => {
    expect(previewRequest({ de, editorPath: '/redaktion/themenartikel/neu' }, 'de')).toEqual({ lang: 'de', de });
  });
});

describe('REQ-141-AC6: leere Fassung und fehlender Bearbeitungsstand', () => {
  it('eine Fassung ohne Titel, Untertitel und Inhalt ist leer', () => {
    expect(isEmptyText(undefined)).toBe(true);
    expect(isEmptyText({ title: '', blocks: [] })).toBe(true);
    expect(isEmptyText({ title: '  ', subtitle: ' ', blocks: [] })).toBe(true);
    expect(isEmptyText({ title: 'Titel', blocks: [] })).toBe(false);
    expect(isEmptyText({ title: '', subtitle: 'Untertitel', blocks: [] })).toBe(false);
    expect(isEmptyText({ title: '', blocks: [{ kind: 'outline' }] })).toBe(false);
  });

  it('ohne oder mit unlesbarem Stand gibt es keinen Entwurf', () => {
    expect(readPreviewDraft(storage(null))).toBeNull();
    expect(readPreviewDraft(storage('kein JSON'))).toBeNull();
    expect(readPreviewDraft(storage('null'))).toBeNull();
    expect(readPreviewDraft(storage(JSON.stringify({ editorPath: '/redaktion/themenartikel/neu' })))).toBeNull();
    expect(readPreviewDraft(storage(JSON.stringify({ de: { title: 7, blocks: [] } })))).toBeNull();
    expect(readPreviewDraft(storage(JSON.stringify({ de: { title: 'T', blocks: 'x' } })))).toBeNull();
    expect(readPreviewDraft(storage(JSON.stringify({ de, en: { title: 'T' } })))).toBeNull();
  });

  it('ein gesperrter Speicher gilt als fehlender Stand', () => {
    const blocked = {
      getItem: () => {
        throw new Error('gesperrt');
      },
    };
    expect(readPreviewDraft(blocked)).toBeNull();
  });
});

describe('REQ-141-AC4: Rückweg zum Editor', () => {
  it('führt zum Editor des Entwurfs', () => {
    expect(editorTarget(draft)).toBe('/redaktion/themenartikel/12');
    expect(editorTarget({ de, editorPath: '/redaktion/themenartikel/neu' })).toBe('/redaktion/themenartikel/neu');
  });

  it('führt ohne Stand oder bei fremdem Ziel zur Artikelverwaltung', () => {
    expect(editorTarget(null)).toBe('/redaktion/themenartikel');
    for (const editorPath of ['https://example.org/redaktion/themenartikel/1', '//example.org', '/de/blog', '/redaktion/benutzer', '/redaktion/themenartikel/../benutzer', '']) {
      expect(editorTarget({ de, editorPath })).toBe('/redaktion/themenartikel');
    }
  });
});
