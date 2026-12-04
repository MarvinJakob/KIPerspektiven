import type { components } from '../api/schema';
import type { Lang } from './lang';

type Text = components['schemas']['ArticleText'];
export type ArticlePreviewInput = components['schemas']['ArticlePreviewInput'];

/**
 * Vorschau für Themenartikel (Ticket #141). Der Editor der Redaktion legt seinen Bearbeitungsstand unter diesem
 * Schlüssel im Speicher des Tabs ab und öffnet die Vorschauseite in einem neuen Tab; der Browser gibt dem neuen
 * Tab eine Kopie des Speichers mit. Gleichlautend in app/frontend-redaktion/src/lib/articlePreview.ts.
 */
export const PREVIEW_KEY = 'ki.themenartikel.vorschau';

const ARTICLES = '/redaktion/themenartikel';

/** Bearbeitungsstand aus dem Editor: beide Fassungen, gewählter Autor und der Rückweg zum Editor. */
export interface PreviewDraft {
  /** Gespeicherter Artikel; fehlt bei einem neuen Entwurf. */
  id?: number;
  authorId?: number;
  de: Text;
  /** Fehlt, solange die englische Fassung leer ist. */
  en?: Text;
  editorPath: string;
}

const isText = (value: unknown): value is Text =>
  typeof value === 'object' && value !== null && typeof (value as Text).title === 'string' && Array.isArray((value as Text).blocks);

/** Liest den Bearbeitungsstand; `null`, wenn keiner vorliegt, er unlesbar ist oder der Speicher gesperrt ist. */
export function readPreviewDraft(storage: Pick<Storage, 'getItem'>): PreviewDraft | null {
  try {
    const value: unknown = JSON.parse(storage.getItem(PREVIEW_KEY) ?? 'null');
    if (typeof value !== 'object' || value === null) return null;
    const { id, authorId, de, en, editorPath } = value as Record<string, unknown>;
    if (!isText(de) || (en !== undefined && !isText(en))) return null;
    return {
      ...(typeof id === 'number' && { id }),
      ...(typeof authorId === 'number' && { authorId }),
      de,
      ...(en !== undefined && { en }),
      editorPath: typeof editorPath === 'string' ? editorPath : '',
    };
  } catch {
    return null;
  }
}

/** Eine Fassung ohne Titel, Untertitel und Inhalt ist leer (REQ-141-AC6). */
export const isEmptyText = (text: Text | undefined): boolean =>
  !text || (!text.title.trim() && !text.subtitle?.trim() && text.blocks.length === 0);

/** Anfrage an die Vorschau-Schnittstelle für die Sprache der Vorschauadresse. */
export function previewRequest(draft: PreviewDraft, lang: Lang): ArticlePreviewInput {
  return {
    lang,
    ...(draft.id !== undefined && { id: draft.id }),
    ...(draft.authorId !== undefined && { authorId: draft.authorId }),
    de: draft.de,
    ...(draft.en && { en: draft.en }),
  };
}

/** Rückweg: der Editor des Entwurfs, sonst die Artikelverwaltung. Fremde Ziele aus dem Speicher gelten nicht. */
export function editorTarget(draft: PreviewDraft | null): string {
  return draft && /^\/redaktion\/themenartikel\/(neu|[1-9][0-9]*)$/.test(draft.editorPath) ? draft.editorPath : ARTICLES;
}

/** Verlässt die Vorschau. Als Objekt, damit Tests es ersetzen können. */
export const previewWindow = {
  /**
   * Schließt den Tab der Vorschau, sodass der Editor mit seinen Eingaben wieder vorn steht. Ohne öffnenden
   * Editor (Adresse direkt aufgerufen) oder wenn sich der Tab nicht schließen lässt, führt der Weg zu `target`.
   */
  leave(target: string) {
    const opener = window.opener as Window | null;
    if (opener && !opener.closed) {
      window.close();
      window.setTimeout(() => window.location.assign(target), 500);
      return;
    }
    window.location.assign(target);
  },
};
