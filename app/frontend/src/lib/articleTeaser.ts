import type { components } from '../api/schema';
import type { HomeTopic } from '../i18n/home';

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

/** Ein Eintrag unter „Aktuell im Fokus“: Themenzeile, verlinkte Überschrift, Kurztext und Pfad ohne Sprachpräfix. */
export interface FocusEntry {
  /** Artikel-Topic der Sprachfassung; leer entfällt die Themenzeile (REQ-164-AC4). */
  topic: string;
  title: string;
  text: string;
  path: string;
}

/**
 * Eintrag eines veröffentlichten Themenartikels (Ticket #164). Ein Artikel mit Themenadresse erscheint unter
 * `/themen/<slug>` und behält Leitfrage und Kurztext der Startseite (`fixed`); alle übrigen zeigen ihre Teaser-Texte
 * unter `/themenartikel/<id>`. Das Topic kommt in beiden Fällen aus dem Artikel.
 */
export function focusEntry(entry: Summary, fixed: HomeTopic[]): FocusEntry {
  const topic = entry.topic?.trim() ?? '';
  if (!entry.topicSlug) return { topic, ...articleTeaser(entry), path: `/themenartikel/${entry.id}` };
  const known = fixed.find((item) => item.slug === entry.topicSlug);
  const texts = known ? { title: known.question, text: known.text } : articleTeaser(entry);
  return { topic, ...texts, path: `/themen/${entry.topicSlug}` };
}
