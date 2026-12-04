import createClient from 'openapi-fetch';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { components, paths } from './schema';
import type { Lang } from '../lib/lang';

export type Topic = components['schemas']['Topic'];
export type TopicRef = components['schemas']['TopicRef'];
export type TopicDetail = components['schemas']['TopicDetail'];
export type PostSummary = components['schemas']['PostSummary'];
export type Post = components['schemas']['Post'];
export type Image = components['schemas']['Image'];
export type AuditOverview = components['schemas']['AuditOverview'];
export type AuditDimensionSummary = components['schemas']['AuditDimensionSummary'];
export type AuditDimension = components['schemas']['AuditDimension'];
export type AuditLevel = components['schemas']['AuditLevel'];
export type AuditQuestion = components['schemas']['AuditQuestion'];
export type AuditCategory = components['schemas']['AuditCategory'];
export type AuditLevelInfo = components['schemas']['AuditLevelInfo'];

/** Fehler mit HTTP-Status, z. B. 404 für unbekannte oder nicht öffentliche Inhalte. */
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404;

// Typsicherer Client aus openapi.yaml. fetch wird erst beim Aufruf aufgelöst, damit Tests es ersetzen können.
const client = createClient<paths>({
  baseUrl: typeof window !== 'undefined' ? window.location.origin : '',
  fetch: (req) => globalThis.fetch(req),
});

/**
 * Führt zur Anmeldung, wenn die Sitzung bei aktivem Zugangsschutz (Ticket #49) abläuft, während die
 * Seite offen ist. Danach geht es zur aktuellen Seite zurück. Als Objekt, damit Tests es ersetzen können.
 */
export const session = {
  expired() {
    const here = window.location.pathname + window.location.search;
    window.location.assign('/redaktion/anmelden?weiter=' + encodeURIComponent(here));
  },
};

async function unwrap<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await p;
  if (response.status === 401 && typeof window !== 'undefined') session.expired();
  if (error !== undefined || data === undefined) {
    const msg = (error as { message?: string } | undefined)?.message ?? response.statusText;
    throw new ApiError(response.status, msg);
  }
  return data;
}

/** Prüft, ob eine Redaktionssitzung besteht. Die Sitzung wird dabei nicht verändert. */
export async function hasEditorialSession(): Promise<boolean> {
  try {
    const { response } = await client.GET('/api/auth/me');
    return response.ok;
  } catch {
    return false;
  }
}

export const useArticles = (lang: Lang) =>
  useQuery({
    queryKey: ['articles', lang],
    queryFn: () => unwrap(client.GET('/api/articles', { params: { query: { lang } } })).then(list => list.items),
    staleTime: 0,
  });

export const useArticle = (id: number, lang: Lang) =>
  useQuery({
    queryKey: ['article', id, lang],
    queryFn: () => unwrap(client.GET('/api/articles/{id}', { params: { path: { id }, query: { lang } } })),
    staleTime: 0,
  });

/** Veröffentlichter Themenartikel einer Themenadresse (Ticket #136); 404, wenn das Thema keinen hat. */
export const useTopicArticle = (slug: string, lang: Lang, enabled = true) =>
  useQuery({
    queryKey: ['topic-article', slug, lang],
    queryFn: () => unwrap(client.GET('/api/topics/{slug}/article', { params: { path: { slug }, query: { lang } } })),
    enabled,
    staleTime: 0,
  });

export const useTopics = (lang: Lang) =>
  useQuery({
    queryKey: ['topics', lang],
    queryFn: () => unwrap(client.GET('/api/topics', { params: { query: { lang } } })).then((d) => d.items),
  });

export const useTopic = (slug: string, lang: Lang) =>
  useQuery({
    queryKey: ['topic', slug, lang],
    queryFn: () => unwrap(client.GET('/api/topics/{slug}', { params: { path: { slug }, query: { lang } } })),
  });

export const usePosts = (lang: Lang, featured = false) =>
  useQuery({
    queryKey: ['posts', lang, featured],
    queryFn: () =>
      unwrap(client.GET('/api/posts', { params: { query: { lang, featured } } })).then((d) => d.items),
  });

/**
 * Blogübersicht portionsweise (Ticket #75): Jede Seite enthält höchstens 20 Beiträge; `nextCursor` setzt
 * die Liste fort. Ein erneuter Versuch nach einem Fehler fordert dieselbe Portion an.
 */
export const usePostFeed = (lang: Lang) =>
  useInfiniteQuery({
    queryKey: ['posts', lang, 'feed'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(client.GET('/api/posts', { params: { query: pageParam ? { lang, cursor: pageParam } : { lang } } })),
    getNextPageParam: (last) => last.nextCursor,
  });

export const usePost = (slug: string, lang: Lang) =>
  useQuery({
    queryKey: ['post', slug, lang],
    queryFn: () => unwrap(client.GET('/api/posts/{slug}', { params: { path: { slug }, query: { lang } } })),
  });

export const useAudit = (lang: Lang) =>
  useQuery({
    queryKey: ['audit', lang],
    queryFn: () => unwrap(client.GET('/api/audit', { params: { query: { lang } } })),
  });

export type ReadinessResultInput = components['schemas']['ReadinessResultInput'];

/**
 * Speichert das Ergebnis der Selbsteinschätzung anonym oder aktualisiert es (Ticket #130). Nur nach
 * Einwilligung aufrufen. Bewusst ohne unwrap: Ein Fehler darf weder zur Anmeldung führen noch die
 * Auswertung stören.
 */
export async function saveReadinessResult(body: ReadinessResultInput) {
  const { response } = await client.POST('/api/readiness-results', { body });
  if (!response.ok) throw new ApiError(response.status, response.statusText);
}

/** Löscht das gespeicherte Ergebnis, wenn die Einwilligung zurückgenommen wird (Ticket #130). */
export async function deleteReadinessResult(key: string) {
  const { response } = await client.DELETE('/api/readiness-results/{key}', { params: { path: { key } } });
  if (!response.ok) throw new ApiError(response.status, response.statusText);
}

export type ConsultationRequestInput = components['schemas']['ConsultationRequestInput'];

/**
 * Fragt ein kostenloses Beratungsgespräch an (Ticket #136). Bewusst ohne unwrap: Ein Fehler führt nicht zur
 * Anmeldung, sondern zu einer Meldung im Formular, das sich erneut senden lässt.
 */
export async function requestConsultation(body: ConsultationRequestInput) {
  const { response } = await client.POST('/api/consultation-requests', { body });
  if (!response.ok) throw new ApiError(response.status, response.statusText);
}

export const useAuditDimension = (slug: string, lang: Lang) =>
  useQuery({
    queryKey: ['auditDimension', slug, lang],
    queryFn: () =>
      unwrap(client.GET('/api/audit/dimensions/{slug}', { params: { path: { slug }, query: { lang } } })),
  });

export type ContactMessageInput = components['schemas']['ContactMessageInput'];

/**
 * Sendet eine Nachricht der Kontaktseite (Anforderung #4). Wie requestConsultation ohne unwrap: Ein Fehler
 * führt nicht zur Anmeldung, sondern zu einer Meldung im Formular, das sich erneut senden lässt.
 */
export async function sendContactMessage(body: ContactMessageInput) {
  const { response } = await client.POST('/api/contact-messages', { body });
  if (!response.ok) throw new ApiError(response.status, response.statusText);
}

export type ArticlePreviewInput = components['schemas']['ArticlePreviewInput'];
export type PublishedArticle = components['schemas']['PublishedArticle'];

/**
 * Vorschau eines Themenartikels (Ticket #141): liefert den Bearbeitungsstand aus dem Editor in der Form der
 * Artikelseite, ohne zu speichern. Verlangt eine Sitzung mit Redaktionsberechtigung; das CSRF-Token der Sitzung
 * kommt aus /api/auth/me. Bewusst ohne unwrap: Eine abgelaufene Sitzung führt nicht zur Anmeldung, sondern zu
 * einem Hinweis in der Vorschau.
 */
export async function previewArticle(body: ArticlePreviewInput): Promise<PublishedArticle> {
  const message = (error: unknown, response: Response) => (error as { message?: string } | undefined)?.message ?? response.statusText;
  const me = await client.GET('/api/auth/me');
  if (!me.data) throw new ApiError(me.response.status, message(me.error, me.response));
  const { data, error, response } = await client.POST('/api/admin/articles/preview', { body, headers: { 'X-CSRF-Token': me.data.csrfToken } });
  if (!data) throw new ApiError(response.status, message(error, response));
  return data;
}
