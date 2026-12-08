import type { components } from '../api/schema';

type Text = components['schemas']['ArticleText'];
export type PreviewLanguage = 'de' | 'en';

/**
 * Vorschau für Themenartikel (Ticket #141). Der Editor legt seinen Bearbeitungsstand unter diesem Schlüssel im
 * Speicher des Tabs ab und öffnet die Vorschauseite der Webseite in einem neuen Tab; der Browser gibt dem neuen
 * Tab eine Kopie des Speichers mit. Der Editor bleibt geöffnet, seine Eingaben bleiben unberührt.
 * Gleichlautend in app/frontend/src/lib/articlePreview.ts.
 */
export const PREVIEW_KEY = 'ki.themenartikel.vorschau';

/** Bearbeitungsstand für die Vorschau: beide Fassungen, gewählter Autor und der Rückweg zum Editor. */
export interface PreviewDraft {
  /** Gespeicherter Artikel; fehlt bei einem neuen Entwurf. */
  id?: number;
  authorId: number;
  de: Text;
  /** Fehlt, solange die englische Fassung leer ist. */
  en?: Text;
  editorPath: string;
}

/** Eine Fassung hat Inhalt, sobald Titel, Untertitel, Artikel-Topic (#164), Abstract-Titel, Abstract (#162) oder ein Baustein vorhanden ist. */
export const hasContent = (text: Text): boolean =>
  Boolean(text.title.trim() || text.subtitle?.trim() || text.topic?.trim() || text.abstractTitle?.trim() || text.abstract?.trim() || text.blocks.length);

/** Aktueller Stand des Editors, auch ungespeichert. Eine leere englische Fassung reist wie beim Speichern nicht mit. */
export function previewDraft({ id, de, en, authorId }: { id?: number; de: Text; en: Text; authorId: number }): PreviewDraft {
  return {
    ...(id !== undefined && { id }),
    de,
    ...(hasContent(en) && { en }),
    authorId,
    editorPath: `/redaktion/themenartikel/${id ?? 'neu'}`,
  };
}

/** Adresse der Vorschau auf der Webseite; die Sprache wählt die Fassung. */
export const previewPath = (language: PreviewLanguage): string => `/${language}/vorschau/themenartikel`;

interface PreviewEnv {
  storage: Pick<Storage, 'setItem'>;
  open: (url: string, target: string) => unknown;
}

/**
 * Übergibt den Stand und öffnet die Vorschau in einem neuen Tab. Liefert `false`, wenn sich der Stand nicht
 * ablegen lässt oder der Browser das neue Fenster blockiert. `env` ersetzen nur Tests.
 */
export function openPreview(draft: PreviewDraft, language: PreviewLanguage, env?: PreviewEnv): boolean {
  try {
    const { storage, open } = env ?? { storage: window.sessionStorage, open: (url: string, target: string) => window.open(url, target) };
    storage.setItem(PREVIEW_KEY, JSON.stringify(draft));
    return Boolean(open(previewPath(language), '_blank'));
  } catch {
    return false;
  }
}
