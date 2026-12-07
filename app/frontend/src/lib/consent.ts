import { useSyncExternalStore } from 'react';
import { CONSENT_KEY, LANG_KEY, THEME_KEY } from './storageKeys';

/**
 * Cookie-Einstellungen (Ticket #56). Drei Auswahlmodi:
 *  - none: keine Cookies und kein Web Storage, die Auswahl gilt nur im Arbeitsspeicher
 *  - necessary: nur begründet erforderliche Zugriffe (§ 25 Abs. 2 TDDDG)
 *  - all: zusätzlich die in OPTIONAL_PURPOSES beschriebenen optionalen Zwecke
 * Optionale Zwecke gibt es derzeit nicht, deshalb erscheint kein automatisches Banner.
 */
export type ConsentMode = 'none' | 'necessary' | 'all';

export interface ConsentRecord {
  mode: ConsentMode;
  /** ISO-Zeitpunkt der Entscheidung */
  at: string;
  /** Konfigurationsversion, bei neuen Zwecken erhöhen */
  version: number;
}

export const CONSENT_VERSION = 1;
export { CONSENT_KEY };
/** Produktfrist, keine gesetzliche Pauschalfrist. */
export const CONSENT_MAX_AGE_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Eigene Speicherschlüssel, die bei „Nur für diesen Besuch“ (Modus none) entfernt werden. */
export const PREFERENCE_KEYS = [LANG_KEY, THEME_KEY] as const;

/** Optionale Zwecke (Analyse, Marketing, Drittanbieter). Leer, solange keine eingesetzt werden. */
export const OPTIONAL_PURPOSES: readonly string[] = [];
export const hasOptionalPurposes = () => OPTIONAL_PURPOSES.length > 0;

const isMode = (v: unknown): v is ConsentMode => v === 'none' || v === 'necessary' || v === 'all';

/**
 * Gültig ist eine Entscheidung mit bekanntem Modus in der aktuellen Konfigurationsversion, solange die Frist läuft;
 * „all“ nur, wenn es optionale Zwecke gibt.
 */
function isValid(v: Partial<ConsentRecord>, now: number): v is ConsentRecord {
  if (!isMode(v.mode) || typeof v.at !== 'string' || v.version !== CONSENT_VERSION) return false;
  if (v.mode === 'all' && !hasOptionalPurposes()) return false;
  const age = now - Date.parse(v.at);
  return age >= 0 && age <= CONSENT_MAX_AGE_DAYS * DAY_MS;
}

function parse(raw: string | null, now: number): ConsentRecord | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ConsentRecord>;
    return isValid(v, now) ? { mode: v.mode, at: v.at, version: v.version } : null;
  } catch {
    return null;
  }
}

function readStored(now = Date.now()): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    const record = parse(raw, now);
    if (!record && raw !== null) localStorage.removeItem(CONSENT_KEY);
    return record;
  } catch {
    return null;
  }
}

let memory: ConsentRecord | null | undefined;
const listeners = new Set<() => void>();

/** Gültige Entscheidung oder null (keine, abgelaufen, ungültig oder alte Konfigurationsversion). */
export function getConsent(): ConsentRecord | null {
  if (memory === undefined) memory = readStored();
  else if (memory && memory.mode !== 'none' && !isValid(memory, Date.now())) memory = null;
  return memory;
}

/** Nur bei ausdrücklichem „Nur für diesen Besuch“ (Modus none) werden Sprache und Darstellung nicht gespeichert. */
export const canPersistPreferences = () => getConsent()?.mode !== 'none';

export function removePreferences() {
  for (const key of PREFERENCE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* blockiert */
    }
  }
}

/**
 * Speichert die Auswahl. „all“ wird ohne optionale Zwecke zu „necessary“. „none“ gilt nur im Arbeitsspeicher,
 * entfernt Sprach-, Darstellungs- und Auswahlschlüssel und leert den sessionStorage (auch einen abgelegten
 * Vorschaustand, lib/articlePreview.ts).
 */
export function setConsent(mode: ConsentMode, now = new Date()) {
  if (mode === 'all' && !hasOptionalPurposes()) mode = 'necessary';
  const record: ConsentRecord = { mode, at: now.toISOString(), version: CONSENT_VERSION };
  memory = record;
  try {
    if (mode === 'none') {
      localStorage.removeItem(CONSENT_KEY);
      removePreferences();
      sessionStorage.clear();
    } else {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(record));
    }
  } catch {
    /* blockiert: die Auswahl gilt dann nur bis zum Neuladen */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useConsent(): ConsentRecord | null {
  return useSyncExternalStore(subscribe, getConsent, getConsent);
}
