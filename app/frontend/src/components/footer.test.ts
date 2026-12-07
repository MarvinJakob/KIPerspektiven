import { describe, expect, it } from 'vitest';
import { i18n } from '../i18n';
import { footerPages, footerTopics } from './footer';

// Anforderung #54: Öffentlicher Footer „Kompakt mit Themen“. Sollwerte laut Ticket #54 (Ziele und Reihenfolge).
// Texte, Anordnung und Jahreszeile prüft der Fidelity-Test app/e2e/tests/54-footer.spec.ts.
describe('Footer', () => {
  it.each(['de', 'en'] as const)(
    'REQ-54-AC1/AC3 REQ-76-AC2: Themen und Seitenlinks in fester Reihenfolge innerhalb der Sprachfassung (%s)',
    (lang) => {
      const t = i18n.getFixedT(lang);
      expect(footerTopics(lang, t).map((link) => link.to)).toEqual([
        `/${lang}/themen/softwareentwicklung`,
        `/${lang}/themen/ai-audit`,
        `/${lang}/themen/vibe-coding`,
      ]);
      expect(footerPages(lang, t).map((link) => link.to)).toEqual([
        `/${lang}/blog`,
        `/${lang}/kontakt`,
        `/${lang}/impressum`,
        `/${lang}/datenschutz`,
      ]);
    },
  );
});
