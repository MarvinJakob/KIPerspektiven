import createClient from 'openapi-fetch';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components, paths } from './schema';

export type Me = components['schemas']['Me'];
export type Role = components['schemas']['Role'];

/** Fehler mit HTTP-Status und der Meldung des Backends. */
export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export const isStatus = (e: unknown, status: number) => e instanceof ApiError && e.status === status;

/** Meldung des Backends bei einem abgelehnten Aufruf (Status unter 500), sonst der allgemeine Ersatztext. */
export const failure = (e: unknown, fallback: string) => (e instanceof ApiError && e.status < 500 ? e.message : fallback);

// CSRF-Token der aktuellen Sitzung. Es kommt aus /api/auth/me bzw. der Anmeldung und geht bei jedem
// schreibenden Aufruf im Header X-CSRF-Token mit (ARCHITECTURE.md, Abschnitt 4).
let csrfToken = '';
export const setCsrfToken = (t: string) => {
  csrfToken = t;
};

// Typsicherer Client aus openapi.yaml. fetch wird erst beim Aufruf aufgelöst, damit Tests es ersetzen können.
export const client = createClient<paths>({
  baseUrl: typeof window !== 'undefined' ? window.location.origin : '',
  fetch: (req) => globalThis.fetch(req),
  credentials: 'same-origin',
});

client.use({
  onRequest({ request }) {
    if (request.method !== 'GET' && csrfToken) request.headers.set('X-CSRF-Token', csrfToken);
    return request;
  },
});

/**
 * Daten einer Antwort oder ApiError mit Status und Meldung des Backends. Bei Antworten ohne Inhalt (etwa nach dem
 * Löschen) ist das Ergebnis `undefined`.
 */
export async function unwrap<T>(p: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await p;
  if (!response.ok) {
    const msg = (error as { message?: string } | undefined)?.message ?? response.statusText;
    throw new ApiError(response.status, msg);
  }
  return data as T;
}

/**
 * Anfrageteile für das Hochladen einer Datei als multipart/form-data (Feld `file`). Den Content-Type mit Boundary
 * setzt der Browser.
 */
export const fileBody = (file: File) => ({
  body: { file: file.name },
  bodySerializer: () => {
    const data = new FormData();
    data.append('file', file, file.name);
    return data;
  },
});

export const ME_KEY = ['me'] as const;

/** Angemeldete Person. `null` bedeutet: nicht angemeldet oder Sitzung abgelaufen. */
export const useMe = () =>
  useQuery({
    queryKey: ME_KEY,
    queryFn: async (): Promise<Me | null> => {
      try {
        const me = await unwrap(client.GET('/api/auth/me'));
        setCsrfToken(me.csrfToken);
        return me;
      } catch (e) {
        if (isStatus(e, 401)) {
          setCsrfToken('');
          return null;
        }
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });

export const useLogin = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; password: string }) => unwrap(client.POST('/api/auth/login', { body })),
    onSuccess: (me) => {
      setCsrfToken(me.csrfToken);
      qc.clear();
      qc.setQueryData(ME_KEY, me);
    },
  });
};

export const useLogout = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => unwrap(client.POST('/api/auth/logout')),
    onSettled: () => {
      setCsrfToken('');
      qc.clear();
      qc.setQueryData(ME_KEY, null);
    },
  });
};

// Rechte und Startseite je Rolle (Ticket #64)
export { can, homeFor } from '../lib/permissions';
