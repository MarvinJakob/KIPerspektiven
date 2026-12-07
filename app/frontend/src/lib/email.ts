/** Höchstlänge einer E-Mail-Adresse wie im Backend (service.MaxEmailLength) und in api/openapi.yaml. */
export const MAX_EMAIL_LENGTH = 254;

/**
 * Grobe Prüfung einer E-Mail-Adresse vor dem Senden (Kontaktformular, Beratungsanfrage): genau ein @, keine
 * Leerzeichen und ein Punkt in der Domain. Maßgeblich ist die strengere Prüfung im Backend (422).
 */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;
