# Testbestand

Stand: Anforderung #167 (08.12.2026), davor #154 (07.12.2026). Die Tests prüfen die Features der Seite. Nicht jeder frühere Fehler und nicht jeder Grenzfall hat einen eigenen Test (AGENTS.md, Abschnitt 2). Frühere Kürzungen (#94, #111) stehen in der Versionsgeschichte dieser Datei.

## Regeln

- **Bleibt:** je Feature der Hauptablauf über die maßgebliche Schnittstelle, der Zugriffsschutz für personenbezogene Daten und Redaktionsfunktionen sowie die wichtigste Fehlermeldung eines Formulars.
- **Entfällt:** Pixel-, Breiten-, Typografie- und Kontrastprüfungen, Varianten je Viewport, Sprache oder Farbschema ohne eigenes Feature, Negativprüfungen entfernter Inhalte, Prüfungen einzelner früherer Fehler, simulierte Netz- und Speicherfehler, reine Tastatur- und Touch-Varianten desselben Ablaufs.
- **Inhalte sind kein Feature:** Der Wortlaut einzelner Artikel, Seiten und Übersetzungen, Golden-Dateien, Momentaufnahmen der Produktionsseite und Pixel statischer Grafiken werden bei der Umsetzung einmalig geprüft und im Ticket nachgewiesen. Dauerhafte Tests prüfen Regeln, zum Beispiel Lesezeit, Sprachwahl oder Sichtbarkeit.
- **Zeitgesteuerte Abläufe** (geplante Veröffentlichung, geplantes Teilen, Löschfristen) prüfen die Go-Tests mit kontrollierter Uhr. Fidelity-Tests warten nicht auf den Zeitplaner.
- **Eine Regel, eine Ebene:** Was ein Unit- oder Go-Test je Variante prüft, wiederholt die Fidelity-Spec nur mit einem repräsentativen Fall.
- Eine neue Spec nennt in ihrer Kopfzeile `// Abdeckung …` ihre Einstiegsmodule und wird hier ihrem Feature zugeordnet.
- Go-Tests mit Datenbank öffnen sie über `internal/store/storetest`: Das Schema wird je Testprogramm einmal migriert und je Test kopiert.

## Umfang vor und nach #154

| Suite | Ausgang `b1b25e3` | Nach #154 | Entfernt |
|---|---|---|---|
| Fidelity (Playwright) | 157 Tests in 39 Specs (einschließlich 3 Anmeldungen im Setup) | 102 Tests in 34 Specs | 55 Tests, 5 Specs |
| Vitest `app/frontend` | 166 Testdeklarationen in 24 Dateien | 106 in 17 Dateien | 60 Deklarationen, 7 Dateien |
| Vitest `app/frontend-redaktion` | 81 in 10 Dateien, mit #155 eine weitere | 70 in 9 Dateien | 12 Deklarationen, 1 Datei |
| Go `app/backend` | 111 Testfunktionen, mit #155 weitere 2 | 98 | 15 |
| Prozesswerkzeuge `tools` | 60 Tests in 11 Dateien | 46 Tests in 7 Dateien | 14 Tests, 4 Dateien |

Mit #159 entfielen die 17 nicht mehr aufgerufenen Skripte des früheren Agentenprozesses unter `tools/` und ihr Test `worker.test.mjs`. Die Prozesswerkzeuge haben seitdem 45 Tests in 6 Dateien.

Laufzeit des Ausgangsstands im Release Gate [47828100432](https://github.com/MarvinJakob/KIPerspektiven/actions/runs/47828100432): Fidelity-Job 192 s (Image bauen 94 s, Akzeptanztests 71 s bei 246 s Testzeit auf 4 Workern), Backend 26 s (Go-Tests 13 s), Frontends 15 s und 11 s, Prozesswerkzeuge 7 s. Die Messwerte nach der Änderung stehen im Ticket #154.

## Umfang vor und nach #167

#167 schließt Lücken (Anmeldung mit Sperre, Abmelden, mobiles Hauptmenü, Sitemap, Beitrag löschen) und baut Doppelprüfungen ab.

| Suite | Ausgang `3fff444` | Nach #167 | Änderung |
|---|---|---|---|
| Fidelity (Playwright) | 102 Tests in 35 Specs (einschließlich 3 Anmeldungen im Setup) | 92 Tests in 33 Specs | 13 entfernt, 3 neu; 3 Specs entfernt, 1 neu |
| Vitest `app/frontend` | 166 Tests in 19 Dateien | 169 in 20 Dateien | `Header` neu (3) |
| Vitest `app/frontend-redaktion` | 79 Tests in 9 Dateien | 85 in 10 Dateien | `PasswordInput` neu (5), `Statistics` +1 |
| Go `app/backend` | 103 Testfunktionen | 112 | 9 neu: `internal/auth` (3), `internal/http` (2), `internal/web` (3), `internal/service` (1) |
| Prozesswerkzeuge `tools` | 45 Tests in 6 Dateien | unverändert | – |

Laufzeit des Ausgangsstands im Release Gate [48080433353](https://github.com/MarvinJakob/KIPerspektiven/actions/runs/48080433353): Akzeptanztests 62 s bei 204 s Testzeit auf 4 Workern. Die Messwerte nach der Änderung stehen im Ticket #167.

### Entfernte und verlagerte Fidelity-Tests (#167)

| Test | Grund | Dieselbe Regel prüft jetzt |
|---|---|---|
| `24-sprache` REQ-24-AC4, `16-darstellung` REQ-16-AC3 | Dieselbe Regel wie REQ-78-AC3 (gespeicherte Wahl mit Einwilligung) | Fidelity `78-speicherwahl` REQ-78-AC3: Sprache und Darstellung über `/`, Darstellung auf `/redaktion/anmelden` |
| `18-vibe-coding` REQ-18-AC1, `19-softwareentwicklung` REQ-19-AC1 | Wortlaut, Datum und Gliederung einzelner Artikel; kein Feature | Regeln für Kopf, Autor, Stand und Lesezeit: Unit `ArticleView`, `articleMeta`; Fidelity `67-themenartikel` (Inhalt eines angelegten Artikels) |
| `18-vibe-coding` REQ-18-AC2 | hing an den Abschnitten von „Vibe Coding“ | Fidelity `67-themenartikel` REQ-167-AC8: Sprunglinks an einem angelegten Artikel |
| `18-vibe-coding` REQ-18-AC3, `19-softwareentwicklung` REQ-19-AC3 | hing an den Grafiken der beiden Artikel | Fidelity `67-themenartikel` REQ-167-AC8: eigene Grafik mit Alternativtext je Sprachfassung |
| `28-benutzer` „Oberfläche als Admin“ | legte wie `64-rollen-profile` ein Konto in der Oberfläche an | Fidelity `64-rollen-profile` „Oberfläche als Admin“: Übersicht, Rollenwahl, Anmeldung des neuen Kontos, Rollenänderung, eigene Admin-Rolle, keine eigene Deaktivierung |
| `140-tagesdurchschnitt` „mit festen Tageswerten“ | ersetzte die API; Regel ohne Backend | Unit `Statistics` (Zeitraumwechsel, Datenlücke, IP-Hinweis), `visitorAverage`. Die Variante bei 360 px entfällt (Variante je Viewport). |
| `06-passwort-maskieren` | reines Verhalten der Komponente ohne Backend | Unit `PasswordInput` (Gedrückthalten, Loslassen, Verlassen, Abbruch, kurzer Klick, Leertaste) |
| `77-zeichenzaehler` REQ-77-AC1 und die zweite Einfügevariante aus REQ-77-AC4 | Grenzwerte ohne Backend | Unit `messageLength`; Fidelity `77-zeichenzaehler` behält einen Fall mit Zwischenablage |
| `108-browsertitel` Direktaufruf je Seite, Inhaltstitel von Beitrag und Themenseite | Titel je Seite prüft bereits die Unit-Ebene | Go `TestPublicPageTitles`, `TestRenderSeparatesTabAndSocialTitle`, `TestREQ108AC1InhaltstitelVonBeitragUndThema`; Unit `lib/page`. Fidelity `108-browsertitel` behält den Seiten- und Sprachwechsel. |

Der Tooltip in `65-tageswerte-grafik` bleibt trotz ersetzter API ein Fidelity-Test: Er bestimmt den Tag aus der Zeigerposition über der gerenderten Grafik und braucht dafür Layout und Zeigerereignisse des Browsers.

## Entfernte Gruppen (#154)

Vollständig entfernt:

| Gruppe | Tests | Grund |
|---|---|---|
| Specs `119-profil-conference-speaker`, `131-startseite-readiness-schaltflaeche`, `132-themenpfeil`, `138-news-desktop-layout` | 25 | Wortlaut einer Liste, Farben, Abstände und Breiten in Pixeln, Varianten je Breite und Sprache. Schaltfläche und Pfeil der Startseite prüft `34-startseite-kurzcheck` je einmal. |
| Spec `147-fidelity-tests-entwurf`, Go-Tests `TestREQ147…` mit Vorlage und `TestREQ155AC6…` (mit #155 hinzugekommen) | 2 + 6 + 2 | Wortlaut, Grafiken, Status und einmalige Umstellung eines einzelnen Artikels; kein Feature. Anlage und einmalige Überführung prüft `TestREQ136AC1…`. |
| Go: `TestREQ64AC10…`, `TestREQ136AC2…`, `TestREQ75SeitengroesseIstZwanzig`, `TestREQ90AC4FehlerWirdProtokolliert`, `TestNewsOverviewTitle`, `TestREQ124AC11…`, `TestREQ124AC5VorschaubildDatei` | 7 | Einmalige Datenmigration, Inhalt eines Artikels, Konstante gleich Sollwert, simulierter Datenbankausfall, Wiederholung von `TestPublicPageTitles`, Momentaufnahme der Produktionsseite, Abmessungen einer Bilddatei. |
| Vitest `design`, `consentTexts`, `i18n/news`, `i18n/profile`, `content/legal/datenschutz`, `ArticleByline`, `Post`, Redaktion `PageViewsChart` | 8 Dateien | CSS-Regeln und Farbwerte als Text, wörtliche Oberflächentexte, Pflichtangaben mit fest hinterlegten Sollwerten (bleiben in `74-datenschutz`), Negativprüfungen entfernter Inhalte, Wiederholung von `ArticleView`. |
| Vitest `ArticleView`: Golden-Dateien unter `src/test/golden/` | 5 Dateien | Wortgetreuer Vergleich der überführten Artikel aus #136; einmalige Prüfung der Überführung. Die Regeln für Formatierung, sichere Links, Nummerierung und Lesetext bleiben. |
| Gekürzte Vitest-Dateien `AccountMenu`, `MobileToc`, `PostRow`, `footer`, `i18n/readiness`, `articleMeta`, `messageLength`, `theme`, `Blog`, `Home`, Redaktion `navigation`, `Statistics`, `linkedin` | 13 Dateien | Varianten je Sprache, wörtliche Texte, CSS als Text, Negativprüfungen entfernter Inhalte, Wiederholungen anderer Unit-Tests. |
| `tools/design-doc`, `fidelity-diamond`, `fidelity-guardrails`, `test-pyramid`; gekürzt `caddy-log`, `release-blockers`, `release-gate` | 14 | Wortlaut von DESIGN.md, Pixel statischer Grafiken ohne geprüftes Werkzeug, Versionsmuster des Caddy-Images, doppelte Prüfung derselben Workflow-Zeile. |

Gekürzte Specs (Tests vorher → nachher):

| Spec | Tests | Entfernt |
|---|---|---|
| `103-seitenleiste` | 4 → 3 | Lage und Hintergrundfarbe der Leiste; Ziele und Markierung laufen im Test zum Einklappen mit |
| `104-ninja-design` | 3 → 1 | Farbwerte hell und dunkel |
| `108-browsertitel` | 4 → 3 | englische Variante des Direktaufrufs (Seitennamen je Sprache in `lib/page.test.tsx`) |
| `121-kontomenue` | 5 → 3 | Lage und Fläche bei drei Breiten und zwei Farbschemata, Zusammenspiel der Menüs, Leertaste, Tab, Fokusrahmen (Schließwege in `AccountMenu.test.tsx`) |
| `124-strukturierte-daten` | 9 → 2 | Seitentypen, Titelbild, noindex und bisherige Kopfangaben (Go-Tests `TestREQ124…`) |
| `136-wysiwyg-editor` | 9 → 3 | Inhalt und Gestaltung der überführten Artikel, Backend-Ablehnung (Go-Tests `TestREQ136…`), Werkzeugleiste bei 375 px, Verlassen-Warnung |
| `141-themenartikel-vorschau` | 6 → 5 | Positionen und Maße aller Elemente in drei Layouts und zwei Breiten, Ladefehler, Tastaturvariante (`ArticlePreview.test.tsx`, Go-Tests `TestREQ141…`); Rückkehr zum Editor läuft im Test zur Sprachfassung mit |
| `18-vibe-coding` | 3 → 3 | Sprunglinks: erster und letzter Eintrag statt aller fünf |
| `22-kontakt` | 4 → 4 | Leerzustand und Ladefehler des Eingangs |
| `23-readiness` | 7 → 5 | wortgetreuer Vergleich mit dem Mock; „ohne Einwilligung wird nichts übertragen“ läuft im Test der Auswertung mit |
| `27-beratung` | 4 → 3 | Anfrage und Feldfehler laufen in einem Durchgang der Selbsteinschätzung |
| `34-startseite-kurzcheck` | 4 → 4 | Position des Hero; neu: Schaltfläche „KI Readiness“ und Pfeil der Themenzeile |
| `54-footer` | 2 → 1 | englische Variante (`footer.test.ts`) |
| `65-tageswerte-grafik` | 2 → 1 | Negativprüfung der entfernten Tagestabelle |
| `74-datenschutz` | 4 → 2 | Verweise aus Kontaktformular und Selbsteinschätzung |
| `76-news` | 3 → 2 | englische Variante der Navigation |

## Features der Seite und ihre Tests

### Öffentliche Webseite

| Feature | Fidelity (`app/e2e/tests`) | Unit |
|---|---|---|
| Startseite mit Themenliste und KI-Readiness-Kurzcheck | `34-startseite-kurzcheck` (4): Einstieg mit Schaltfläche „KI Readiness“, Themenzeilen mit Pfeil, Kurzcheck mit Ergebnis, Sprachwechsel | `Home` |
| „Aktuell im Fokus“: neueste Erstveröffentlichung zuerst, Liste ohne Nummern, Artikel-Topic (#164) | `34-startseite-kurzcheck` (in den 4 Tests): ungeordnete Liste ohne Nummern, bestehende Themeneinträge je einmal in ihrer Reihenfolge, Themenzeile DE/EN; `67-themenartikel` (in den Tests zu Inhalt und Editor): Reihenfolge nach Veröffentlichung und Bearbeiten, Artikel-Topic im Editor je Sprachfassung, Eintrag ohne Topic, Speichern ohne Schreibrecht | `articleTeaser`, `Home`, Redaktion `articlePreview`, Go `TestREQ164…` |
| Themenartikel: Inhalt, Sprunglinks der Übersicht, eigene Grafik je Sprachfassung | `67-themenartikel` (4): Inhalt und Status öffentlich, Zugriffsschutz, Editor, Sprunglinks und Grafiken an einem angelegten Artikel (#167). Der Wortlaut von „Vibe Coding“ und „Softwareentwicklung“ ist kein Feature. | `ArticleBlocks`, `ArticleView`, `articleMeta`, Go `TestArticleValidation`, `TestREQ136…` |
| Abstract-Titel und Abstract im Teaser der Startseite (#162) | `67-themenartikel` (in den Tests zu Inhalt und Editor): Pflege im Editor je Sprachfassung, Teaser DE/EN mit Weg zum Artikel, Artikel ohne Abstract, Entwurf, Speichern ohne Schreibrecht | `articleTeaser`, `Home`, Redaktion `articlePreview`, Go `TestREQ162…`, `TestREQ64APIRechteJePfad` |
| Bildgröße in Themenartikeln (#155) | – (Maße bei der Umsetzung einmalig nachgewiesen, Ticket #155) | `ArticleBlocks`, `articleDoc`, Go `TestArticleValidation` |
| Vorschau für Themenartikel | `141-themenartikel-vorschau` (5): Vorschau mit ungespeichertem Stand, gleicher Aufbau wie die veröffentlichte Seite, Sprachfassung mit Rückkehr zum Editor, Hinweis bei leerer Fassung, Zugriffsschutz | `articlePreview` (beide Frontends), `ArticlePreview`, Go `TestREQ141…` |
| News: Übersicht, Beitrag, Nachladen | `20-blog` (4), `75-blog-nachladen` (1), `76-news` (2) | `Blog`, `Post`, `PostRow`, `PostAuthor`, Go `TestREQ75…` |
| Mobiles Inhaltsverzeichnis | `98-mobiles-inhaltsverzeichnis` (3): Abschnitte, Markierung, Sprung | `toc`, `MobileToc` |
| Profil | `17-profil` (2): Inhalt DE/EN, Einstiege und Kontaktziele | – |
| KI-Selbsteinschätzung (Readiness) | `23-readiness` (5): Übersicht mit Aufklappen und Einstieg, Dimension, Bewertung, Auswertung ohne Übertragung, Speicherung mit Einwilligung | `i18n/readiness` |
| Beratungsanfrage | `27-beratung` (3): Anfrage mit Feldfehler, Zugriffsschutz, Verwaltung mit Löschen | Go `TestREQ90AC5…` |
| Kontaktformular mit Zeichenzähler | `22-kontakt` (4): Senden, Feldfehler, Zugriffsschutz, Eingang; `77-zeichenzaehler` (1): Zähler und gekürztes Einfügen | `messageLength` |
| Sprache | `24-sprache` (3): Präfix, Wechsel, Browsersprache; gespeicherte Wahl in `78-speicherwahl` | – |
| Mobiles Hauptmenü bis 650 px (#167) | `167-hauptmenue-mobil` (1): Aufklappen von Navigation und Sprachwahl bei 375 px, Zielwahl schließt das Menü | `Header` |
| Sitemap und `robots.txt` (#167, #168) | – (Go-Test über die Routen der Web-Schicht) | Go `TestREQ167AC5…`: veröffentlichte Beiträge und Themenartikel je Sprachfassung, keine Entwürfe und zurückgenommenen Beiträge; `robots.txt` mit Verweis auf die Sitemap |
| Browsertitel | `108-browsertitel` (1): Seiten- und Sprachwechsel | `lib/page`, Go `web/meta_test.go` (Titel je Seite, Inhaltstitel) |
| Strukturierte Daten und Vorschaubild | `124-strukturierte-daten` (2): Startseite mit abrufbarem Vorschaubild, Beitrag mit Sonderzeichen | Go `TestREQ124…` |
| Darstellung hell/dunkel, Schriften vom eigenen Server | `16-darstellung` (2), `104-ninja-design` (1) | `theme` |
| Cookie-Dialog und Speicherwahl | `78-speicherwahl` (2): gespeicherte Wahl gilt für Sprache und Darstellung über `/` und in der Redaktion; Verzicht stellt nichts wieder her | – |
| Footer und Datenschutzerklärung | `54-footer` (1), `74-datenschutz` (2): Pflichtangaben DE/EN | `footer` |

### Redaktionssystem

| Feature | Fidelity | Unit |
|---|---|---|
| Kontomenü am Kontosymbol und Anmeldung über die Anmeldeseite (#121, #109) | `121-kontomenue` (3): Öffnen und Schließen, Weg über die Anmeldeseite samt Direktaufruf von `/redaktion`, bestehende Sitzung; `support/auth.setup.ts` (3), `21-redaktion-beitraege` REQ-21-AC1 | `AccountMenu`, Go `TestREQ109AC4…`, `TestREQ64…` |
| Anmeldung mit falschen Zugangsdaten, Sperre nach Fehlversuchen, Abmelden (#167) | `121-kontomenue` (im Anmeldetest): falsches Passwort mit Meldung und ohne Sitzung, „Abmelden“ beendet die Sitzung auch für das bisherige Cookie | Go `TestREQ167AC1AC3…`, `TestREQ167AC2…` (`internal/http`, `internal/auth`): 10 Fehlversuche je IP-Adresse, 15 Minuten, Zurücksetzen nach Erfolg, mit kontrollierter Uhr |
| Einklappbare Seitenleiste und überlagernde Navigation in der schmalen Ansicht (#103) | `103-seitenleiste` (3): Ziele mit Einklappen und gespeichertem Zustand, Navigation unter 900 px, Ziele und Zugriffsschutz für Marketing | `lib/navigation` |
| Beiträge schreiben, veröffentlichen, zurücknehmen, löschen, Titelbild | `21-redaktion-beitraege` (7), darunter Löschen in der Beitragsliste mit Rückfrage (#167) | `PostParts`, Go `TestREQ167AC6…` |
| Themenartikel im WYSIWYG-Editor (#136) | `136-wysiwyg-editor` (3): Speichern ohne Änderung erhält den Inhalt, Schreiben und Formatieren, Layout-Elemente und Links | `articleDoc`, Go `TestREQ136…` |
| Veröffentlichung auf die Minute planen | `84-minuten` (1): Termin im Editor | Go `TestREQ84…` |
| Benutzer, Rollen, Autorenprofil, maskiertes Startpasswort | `28-benutzer` (3), `64-rollen-profile` (5) | `permissions`, `PasswordInput`, Go `TestREQ64…` |
| Statistik mit Tageswerten und Tagesdurchschnitt der Besucher | `26-statistik` (3), `65-tageswerte-grafik` (1), `140-tagesdurchschnitt` (1): Kennzahl gegen das echte Backend | `chartDays`, `visitorAverage`, `Statistics`, Go `TestREQ26…` |
| Nachrichten löschen und Löschfristen | `90-nachrichten-loeschen` (3) | Go `TestREQ90…` |
| LinkedIn: verbinden und Beiträge teilen | `85-linkedin` (3): Rechte, Verbindung, Teilen | `lib/linkedin`, Go `TestREQ85…` |

### Prozesswerkzeuge

| Werkzeug | Tests |
|---|---|
| Testauswahl im Merge Gate | `tools/affected-tests.test.mjs`, `tools/e2e-phases.test.mjs` |
| Release Gate, Ticketübergabe, Release-Blocker | `tools/release-gate.test.mjs`, `tools/release-handover.test.mjs`, `tools/release-blockers.test.mjs` |
| Zugriffsprotokoll (Caddy) | `tools/caddy-log.test.mjs` |
