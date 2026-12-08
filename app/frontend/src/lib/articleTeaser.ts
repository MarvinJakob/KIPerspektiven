import type { components } from '../api/schema';

type Summary = components['schemas']['ArticleSummary'];

/**
 * Texte eines Themenartikels im Fokus-Eintrag der Startseite (Ticket #162). Der Abstract-Titel ersetzt die
 * Überschrift, das Abstract den Kurztext. Ein fehlendes, leeres oder nur aus Leerraum bestehendes Feld fällt einzeln
 * auf Artikeltitel bzw. Untertitel zurück; ohne Abstract und Untertitel bleibt der Kurztext leer (REQ-162-AC3).
 */
export function articleTeaser(entry: Summary): { title: string; text: string } {
  return {
    title: entry.abstractTitle?.trim() || entry.title,
    text: entry.abstract?.trim() || entry.subtitle?.trim() || '',
  };
}
