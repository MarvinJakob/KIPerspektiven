import { useMemo, type ReactNode, type Ref } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiError, previewArticle } from '../api/client';
import { ArticleView } from '../components/ArticleView';
import { Icon } from '../components/Icon';
import { Loading } from '../components/Status';
import { editorTarget, isEmptyText, previewRequest, previewWindow, readPreviewDraft } from '../lib/articlePreview';
import { useLang } from '../lib/lang';
import { useHead, usePageFocus } from '../lib/page';
import './ArticlePreview.css';

// Die Leiste und die Hinweise gehören zum Werkzeug der Redaktion und sind wie das Redaktionssystem deutsch.
const NO_DRAFT = 'Für diese Ansicht liegt kein Bearbeitungsstand vor. Bitte die Vorschau im Editor über „Vorschau“ öffnen.';
const EMPTY = {
  de: 'Die deutsche Fassung ist noch leer. Bitte im Editor Titel und Inhalt eingeben.',
  en: 'Die englische Fassung ist noch leer. Auf der Website erscheint in diesem Fall die deutsche Fassung.',
};
const VERSION = { de: 'Deutsche Fassung', en: 'Englische Fassung' };

/** Hinweis zu einem fehlgeschlagenen Abruf; nur ein Lade- oder Serverfehler lässt sich erneut versuchen. */
function failure(error: unknown): { text: string; retry: boolean } {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 401 || status === 403) return { text: 'Für die Vorschau ist eine Anmeldung mit Redaktionsberechtigung erforderlich.', retry: false };
  if (status === 422) return { text: `Die Vorschau kann diesen Stand noch nicht anzeigen: ${(error as ApiError).message}`, retry: false };
  if (status === 404) return { text: 'Der Artikel zu dieser Vorschau ist nicht mehr vorhanden.', retry: false };
  return { text: 'Die Vorschau konnte nicht geladen werden. Die Eingaben im Editor bleiben erhalten.', retry: true };
}

function Hint({ text, titleRef, onRetry }: { text: string; titleRef: Ref<HTMLHeadingElement>; onRetry?: () => void }) {
  return (
    <div className="container intro" lang="de">
      <div className="empty" role={onRetry ? 'alert' : 'status'}>
        <span className="empty-icon">
          <Icon name="info" />
        </span>
        <h1 className="empty-title" tabIndex={-1} ref={titleRef}>
          Keine Vorschau
        </h1>
        <p>{text}</p>
        {onRetry && (
          <button className="btn btn-secondary press" type="button" onClick={onRetry}>
            Erneut versuchen
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Vorschau eines Themenartikels vor der Veröffentlichung (Ticket #141) unter /<sprache>/vorschau/themenartikel.
 * Die Seite zeigt den Bearbeitungsstand aus dem Editor der Redaktion mit denselben Bausteinen wie die
 * Artikelseite (ArticleView). Die Sprache der Adresse wählt die Fassung. Das Backend liefert die Seite und
 * die Darstellung nur an Konten mit Redaktionsberechtigung aus; gespeichert wird nichts.
 */
export function ArticlePreviewPage() {
  const { lang } = useLang();
  const heading = usePageFocus<HTMLHeadingElement>();
  const draft = useMemo(() => readPreviewDraft({ getItem: (key) => window.sessionStorage.getItem(key) }), []);
  const empty = draft !== null && isEmptyText(lang === 'en' ? draft.en : draft.de);
  const preview = useQuery({
    queryKey: ['article-preview', lang, draft],
    queryFn: () => previewArticle(previewRequest(draft!, lang)),
    enabled: draft !== null && !empty,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  useHead('Vorschau');

  let body: ReactNode;
  if (!draft) body = <Hint text={NO_DRAFT} titleRef={heading} />;
  else if (empty) body = <Hint text={EMPTY[lang]} titleRef={heading} />;
  else if (preview.data) body = <ArticleView article={preview.data} titleRef={heading} />;
  else if (preview.isFetching) body = <Loading />;
  else {
    const { text, retry } = failure(preview.error);
    body = <Hint text={text} titleRef={heading} onRetry={retry ? () => void preview.refetch() : undefined} />;
  }

  return (
    <>
      <section className="preview-bar" role="region" aria-label="Vorschau" lang="de">
        <div className="container preview-bar-inner">
          <p>
            <strong>Vorschau</strong>
            <span>
              {VERSION[lang]} · Nur für die Redaktion sichtbar
            </span>
          </p>
          <button className="btn btn-secondary press" type="button" onClick={() => previewWindow.leave(editorTarget(draft))}>
            Zurück zum Editor
          </button>
        </div>
      </section>
      {body}
    </>
  );
}
