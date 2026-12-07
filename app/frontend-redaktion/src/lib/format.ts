import type { components } from '../api/schema';

/**
 * Gemeinsame Bezeichnungen und Formate der Redaktion: Sprachnamen, Zeitpunkte in deutscher Zeit und Zahlen im
 * deutschen Zahlenformat.
 */
type Lang = components['schemas']['Lang'];

/** Deutsche Bezeichnung der Sprachfassungen. */
export const LANG_NAMES: Record<Lang, string> = { de: 'Deutsch', en: 'Englisch' };

/** Bezeichnung einer Sprache; ein unbekanntes Kürzel erscheint unverändert. */
export const langName = (lang: string): string => (LANG_NAMES as Record<string, string>)[lang] ?? lang;

// Tage und Uhrzeiten in deutscher Zeit, wie die Tageszähler des Backends (service.StatsZone).
const ZONE = 'Europe/Berlin';
const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: ZONE });
const timeFormat = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: ZONE });

/** Kalendertag eines Zeitpunkts in deutscher Zeit, z. B. „18.11.2026“. */
export const formatDateBerlin = (iso: string) => dateFormat.format(new Date(iso));

/** Uhrzeit eines Zeitpunkts in deutscher Zeit, z. B. „09:30“. */
export const formatTimeBerlin = (iso: string) => timeFormat.format(new Date(iso));

/** Zeitpunkt in deutscher Zeit, z. B. „18.11.2026, 09:30 Uhr“. */
export const formatAt = (iso: string) => `${formatDateBerlin(iso)}, ${formatTimeBerlin(iso)} Uhr`;

/** Ganze Zahlen mit deutscher Tausendertrennung. */
export const numberFormat = new Intl.NumberFormat('de-DE');

/** Ein vorhandener Wert, auch 0, als Zahl; ein fehlender Wert ist „Nicht verfügbar“, nicht 0 (REQ-65-AC4). */
export const formatCount = (value: number | null) => (value === null ? 'Nicht verfügbar' : numberFormat.format(value));
