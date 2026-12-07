# DESIGN_LINKEDIN · Beiträge, Bilder, Banner und Grafiken im Stil der Webseite

*Stand: 24. November 2026.* Gestaltungsbeschreibung für alles, was auf LinkedIn erscheint: Beitragsbilder, Dokumentbeiträge, Banner, Titelbilder und der Text dazu. Farben, Formen und Tonalität stammen aus [DESIGN.md](DESIGN.md) und den Tokens in [styles.css](app/frontend/src/styles.css). Diese Datei überträgt sie auf Bildformate, legt fest, wie Portraits freigestellt und Ebenen aufgebaut werden, und begründet die Regeln mit dem, was über den LinkedIn-Feed belegt ist. Die Belege stehen als `[Q1]` bis `[Q11]` in Abschnitt 14.

**Das Wichtigste in fünf Sätzen**

1. Das Bild hält den Daumen an, der Text liefert den Wert: LinkedIn bewertet, wie lange ein Beitrag betrachtet wird und ob er Wissen oder Rat enthält [Q2] [Q3].
2. Ein Bild, eine Aussage, auf dem Telefon lesbar. Dort erscheint das Bild auf etwa einem Drittel seiner Größe.
3. Ein Gesicht gehört ins Bild, wenn es zur Aussage passt: Fotos mit Gesichtern erhalten messbar mehr Reaktionen [Q6].
4. Bild oder Dokument hochladen statt nur einen Link teilen: Linkbeiträge haben die niedrigste Interaktionsrate und seit 2024 nur noch ein kleines Vorschaubild [Q4] [Q5].
5. Kein Köder, keine Wiederholung: LinkedIn reduziert Beiträge, die um Kommentare betteln oder Bekanntes wiederverwerten [Q1].

## 0. Porträt mit Aussage und Pointe

Für Beiträge mit Porträt, Einstieg und Pointe gilt Vorlage A als Standard. Für dieses Motiv gelten die folgenden Richtwerte. Visuelle Referenz: `.content/LinkedIn/LinkedIn-Vibe-Coding-Friseur.png` (nur lokal).

| Element | Vorgabe |
|---|---|
| Format | Querformat 2:1, Referenzgröße 1774 × 887 px. Das ist der Standard. Eine Hochformat-Fassung als Ausnahme steht unter der Tabelle. |
| Hintergrund | Durchgehende tiefblaue Fläche in `#0e293f`. |
| Einstieg | Links oben, in gebrochenem Weiß `#f4f6f7` und aufrechter, kräftiger Serifenschrift. Georgia Bold ist die reproduzierbare Annäherung an die Schrift der Referenz. Bei Referenzgröße mit 80–88 px und etwa 1,08–1,16 Zeilenhöhe beginnen. |
| Pointe | Darunter linksbündig, in Orange `#f39b56` und Georgia Italic in vergleichbarer Größe. Der Abstand zum Einstieg beträgt etwa eine halbe bis ganze Zeilenhöhe. Anführungszeichen sind wörtlicher Rede vorbehalten. |
| Textposition | Linker Rand etwa 4–5 % der Breite, erste sichtbare Zeile etwa 14–15 % unterhalb der Oberkante. Der Text belegt ungefähr die linke Bildhälfte und hat Abstand zu Haaren, Händen und Requisiten. |
| Porträt | Groß rechts, als freigestelltes Brustbild. Haarspitzen erhalten und nach oben etwas Luft lassen. Den Oberkörper bei Bedarf unten und rechts anschneiden. Die Augenhöhe folgt dem Motiv. Hände und Requisiten, die die Aussage tragen, vollständig zeigen. |
| Requisiten | Fotografisch glaubwürdig mit natürlicher Eigenfarbe, Licht, Material und Kontakt zur Hand. Bei einer Banane sind das beispielsweise eine natürliche Schale, ein sichtbarer Stiel und die korrekte Überdeckung durch die Finger. |
| Ebenen | Hintergrund, freigestellte Person und editierbarer Text. Einstieg und Pointe bleiben eigene Textelemente. Die Komposition besteht aus diesen drei Gruppen. |

**Warum diese Vorlage trägt.** Einstieg und Pointe bilden die Spannung, die im Feed zum Lesen des Beitragstexts führt. Die Schrift hält auf der Fläche einen Kontrast von 13,8 zu 1 (Einstieg) und 6,8 zu 1 (Pointe) und liegt damit deutlich über der Schwelle von 4,5 zu 1 für Fließtext [Q8]. Bei 80–88 px auf 1774 px Breite erscheint die Schrift auf einem Telefon mit rund 390 px Feedbreite etwa 18 px groß und bleibt ohne Antippen lesbar.

**Hochformat-Fassung als Ausnahme, 1080 × 1350 px.** Das Querformat ist der Standard für Vorlage A: Text und Porträt stehen nebeneinander, Geste und Requisite haben Platz, und die Serie bleibt im Feed einheitlich. Die Hochformat-Fassung kommt nur in Frage, wenn ein Motiv als Titelseite eines Dokumentbeitrags (Vorlage E) dient oder ausdrücklich für das Telefon gebaut wird. Dieselben drei Gruppen, übereinander angeordnet: Einstieg und Pointe oben links ab etwa 7 % Rand, das Porträt in der unteren Bildhälfte mit 70 bis 80 % der Bildbreite, unten angeschnitten. Einstieg in Georgia Bold mit 76–88 px in höchstens vier Zeilen, Pointe in höchstens zwei. Das Hochformat belegt im mobilen Feed bei gleicher Bildbreite das 2,5-Fache an Höhe. Dieser Vorteil wiegt die Einheitlichkeit der Serie nicht auf; innerhalb einer Serie wird das Format nicht gewechselt.

Für die Umsetzung zuerst den Freisteller ohne Schrift als PNG mit Alpha erzeugen. Danach Hintergrund und Text im Layoutwerkzeug setzen. Die Arbeitsdatei mit ihren Ebenen, beispielsweise als SVG mit eingebettetem Porträt und Textelementen, aufbewahren. Den Beitrag als PNG exportieren und im Feed-Maßstab prüfen.

## 1. Grundregeln

Jede Regel nennt ihren Grund. Gestaltungsregeln ohne Quellenangabe folgen aus [DESIGN.md](DESIGN.md).

1. **Eine Palette pro Vorlage.** Für Vorlage A gilt Abschnitt 0, für die übrigen Vorlagen Abschnitt 2. Orange erscheint genau einmal als grafischer Höhepunkt. Haut, Kleidung und Requisiten behalten ihre natürlichen Farben.
   *Warum:* Eine feste Palette macht die Beiträge einer Serie im Feed wiedererkennbar, bevor jemand den Namen liest. Ein einziger Akzent lenkt den Blick auf genau eine Stelle.
2. **Eine Aussage pro Bild.** Eine Überschrift, höchstens eine Unterzeile. Wer das Bild im Feed zwei Sekunden sieht, hat die Aussage gelesen.
   *Warum:* LinkedIn modelliert, mit welcher Wahrscheinlichkeit ein Beitrag übersprungen wird, und misst dafür die Betrachtungsdauer ab dem Moment, in dem er zur Hälfte sichtbar ist [Q3]. Ein Bild, das sich nicht sofort erschließt, wird überscrollt.
3. **Personen sind freigestellt.** Kein Fotohintergrund, kein Büro, keine Unschärfe. Die Person steht auf der Markenfläche.
   *Warum:* Gesichter ziehen Aufmerksamkeit. In einer Auswertung von 1,1 Millionen Instagram-Fotos erhielten Bilder mit Gesichtern mit 38 % höherer Wahrscheinlichkeit Likes und mit 32 % höherer Wahrscheinlichkeit Kommentare [Q6]. Die Studie betrifft Instagram, nicht LinkedIn; sie stützt die Richtung, nicht die Zahl. Der Freisteller hält die Aufmerksamkeit beim Gesicht und bei der Aussage statt bei einem Hintergrund.
4. **Alles liegt auf eigenen Ebenen.** Text bleibt editierbarer Text, die Person ein eigenes Bildobjekt, jede Form ein eigenes Element. So entsteht aus einer Vorlage jedes weitere Format.
   *Warum:* Ein Motiv braucht mehrere Fassungen (quer, hoch, Dokumentseite). Mit getrennten Ebenen ist das Verschieben statt Neubauen.
5. **Flach und klar.** Flächen, Linien, Kreise, weiche Schatten. Keine Verläufe als Effekt, kein 3D, kein Leuchten, keine Stock-Symbole.
   *Warum:* Flächige Motive bleiben bei einem Drittel der Größe erkennbar. Austauschbare Symbolbilder sagen nichts über den Beitrag und kosten die Glaubwürdigkeit, die ein eigenes Motiv aufbaut.
6. **Das Bild behauptet, der Text belegt.** Der Beitragstext enthält die Erfahrung, das Beispiel oder den Rat hinter der Bildaussage (Abschnitt 13).
   *Warum:* LinkedIn nennt als Rangsignal, ob ein Beitrag „Wissen oder Rat“ liefert, und will Beiträge mit echter Einsicht und umsetzbaren Ideen zeigen [Q1] [Q2]. Schrift im Bild erreicht Vorlesehilfen nur über den Alternativtext [Q8]. Ob LinkedIn sie für die Einordnung des Beitrags liest, ist nicht belegt; der Beitragstext ist der sichere Ort für den Inhalt.
7. **Hochladen statt verlinken.** Bild oder Dokument direkt in den Beitrag laden. Der Link zum Artikel steht im Text.
   *Warum:* Linkbeiträge haben in der größten verfügbaren Auswertung die niedrigste Interaktionsrate aller Formate [Q4]. Seit 2024 zeigt LinkedIn bei organischen Linkbeiträgen nur noch ein kleines Vorschaubild; das gestaltete Motiv käme dort nicht zur Geltung [Q5].
8. **Kein Köder.** Keine Aufforderung wie „Kommentiere mit Ja“, kein Bild, das mehr verspricht als der Text hält, kein Motiv zweimal.
   *Warum:* LinkedIn reduziert ausdrücklich Beiträge, die auf Klicks zielen, um Zustimmung im Kommentar bitten, sich wiederholen oder wenig Substanz haben [Q1].

## 2. Farben

Für die Vorlagen B bis E gilt das Farbschema der Webseite aus den Tokens in [styles.css](app/frontend/src/styles.css). Vorlage A verwendet die Palette aus Abschnitt 0.

**Farbwerte der Seite**

| Token | Hell | Dunkel | Rolle im Bild |
|---|---|---|---|
| `--brand` | `#dc6e14` | `#dc6e14` | Orange für Flächen, Linien und Formen |
| `--brand-ink` | `#a64b08` | `#f39b56` | Orangefarbene Schrift |
| `--on-brand` | `#12263a` | `#12263a` | Schrift auf Orange |
| `--ink` | `#12263a` | `#eef2f5` | Überschrift und Text |
| `--muted` | `#596777` | `#b2bfcc` | Unterzeile, Angaben, Adresse |
| `--paper` | `#ffffff` | `#0d1d2b` | Grundfläche, Karten |
| `--soft` | `#f5f6f7` | `#162a3b` | Karten und Formen |
| `--warm` | `#fcf8f3` | `#1c292f` | Kopfflächen, Hinweise |
| `--line` | `#dde2e6` | `#344756` | Linien und Ringe |
| `--navy` | `#12263a` | `#12263a` | Dunkle Karte, dunkle Pille |

**Vier Farbschemata.** Jedes entspricht einer Fläche, die es auf der Seite gibt. Ein Bild nutzt genau ein Schema, eine Serie bleibt bei einem.

| Schema | Vorbild auf der Seite | Fläche | Formen | Überschrift | Betonte Zeile, Kennzeile | Unterzeile | Linien |
|---|---|---|---|---|---|---|---|
| **Hell** | Kopf der Startseite und der Artikel | `#fcf8f3` | `#ffffff`, `#f5f6f7` oder `#dc6e14` | `#12263a` | `#a64b08` | `#596777` | `#dde2e6` |
| **Dunkel** | Dunkle Darstellung der Seite | `#0d1d2b` | `#162a3b`, `#1c292f` oder `#dc6e14` | `#eef2f5` | `#f39b56` | `#b2bfcc` | `#344756` |
| **Navy** | Fazit-Karte in Artikeln | `#12263a` | `#dc6e14` | `#ffffff` | `#f39b56` | `#bdcbd7` | `#344756` |
| **Orange** | Meinungsaufruf in Artikeln | `#dc6e14` | `#12263a` oder weiße Karte | `#12263a` | keine zweite Farbe | `#12263a` | `#12263a` |

Regeln:

- **Hell ist der Standard für Grafiken und Diagramme**, weil die Seite hell startet. Dunkel und Navy eignen sich für Portraits und Aussagen, Orange für einen Höhepunkt je Serie.
- **Die Bildkante ist kein Gestaltungsmittel.** Im hellen LinkedIn-Feed liegt das Schema Hell fast ohne Kante auf Weiß (Kontrast 1,06 zu 1), im dunklen Feed gilt dasselbe für die dunklen Schemata. Jedes Bild muss deshalb ohne sichtbaren Rand funktionieren: Der Schutzrand aus Abschnitt 4 hält Text und Marke von der Kante fern. Für Portraits und Aussagen hebt sich eine dunkle Fläche im hellen Feed am stärksten ab.
- **Auf Orange steht Navy, nie Weiß.** Weiß auf Orange erreicht nur ein Kontrastverhältnis von etwa 3,3 zu 1, Navy auf Orange etwa 4,6 zu 1. Die Schwelle für Fließtext liegt bei 4,5 zu 1 [Q8]. Im Schema Orange trägt eine Navy-Pille mit weißer Schrift die Betonung, wie der Button im Meinungsaufruf.
- **Orangefarbene Schrift nutzt `--brand-ink`**, also `#a64b08` auf hellen und `#f39b56` auf dunklen Flächen. Das reine Orange `#dc6e14` steht als Schrift nur in großen Ziffern und im Punkt der Wortmarke.
- **Jedes Schriftpaar hält mindestens 4,5 zu 1.** Die Paare der Tabelle liegen zwischen 4,6 zu 1 (Navy auf Orange) und 15,4 zu 1 (Weiß auf Navy); Unterzeile und betonte Zeile im Schema Hell erreichen 5,5 zu 1. Eigene Farbkombinationen vor der Verwendung nachrechnen.
- **Schatten wie auf der Seite.** Hell: `0 8 32 −18` in Navy mit 20 % Deckkraft, für angehobene Elemente `0 24 60 −36` mit 55 %. Dunkel und Navy: `0 8 32 −16` in Schwarz mit 50 %, angehoben `0 24 60 −30` mit 80 %.

## 3. Schrift

Die Typografie der Webseite aus [styles.css](app/frontend/src/styles.css) gilt für die Vorlagen B bis E. Vorlage A verwendet die aufrechten und kursiven Serifenschnitte aus Abschnitt 0.

**Schriftfamilie** (Token `--font`):

```css
-apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI", Helvetica, Arial, sans-serif
```

Unter Windows ist das **Segoe UI Variable**, unter macOS die Systemschrift **SF Pro**. Im Gestaltungswerkzeug die Schrift des eigenen Systems wählen und innerhalb einer Serie nicht wechseln.

**Schriftrollen.** Jedes Textelement im Bild übernimmt die Werte einer Regel der Seite:

| Element im Bild | Regel der Seite | Gewicht | Laufweite | Zeilenhöhe | Weitere Vorgaben |
|---|---|---|---|---|---|
| Überschrift | `h1, h2` | 700 | −4,5 % | 1,08 | Linksbündig, höchstens drei Zeilen, Zeilen ausgewogen umbrechen |
| Sehr große Überschrift, ein bis drei Wörter | `.home-title` | 700 | −5,5 % | 1,0 | Nur wenn die Überschrift das Bild allein trägt |
| Betonte Zeile | wie Überschrift | 700 | −4,5 % | 1,08 | Gleiche Größe, nur die Farbe wechselt zu Orange |
| Zitat | `.vc-quote` | 700 | −4,5 % | 1,15 | Aufrecht, in deutschen Anführungszeichen |
| Unterzeile | `.lead` | 400 | 0 | 1,7 | Gedämpfte Textfarbe, höchstens zwei Zeilen |
| Zweite Zeile unter dem Titel | `.article-subtitle` | 600 | 0 | 1,3 | Textfarbe wie die Überschrift |
| Kennzeile | `.eyebrow` | 650 | +12 % | 1,5 | Großbuchstaben, Orange, davor ein orangefarbener Strich |
| Kartentitel, Beschriftung in Grafiken | `h3, h4` | 650 | −2,5 % | 1,25 | – |
| Große dekorative Ziffer | `.vc-number` | 250 | 0 | 0,9 | Orange, zum Beispiel „01“ |
| Kleine Nummer, Kennzahl | `.topic-number` | 700 | −5 % | 1,0 | Orange, Tabellenziffern |
| Schlagwort in einer Pille | `.choice-state` | 700 | 0 | 1,4 | Navy auf Orange |
| Wortmarke „ki.“ | `.brand-mark` | 750 | −9 % | 1,0 | Der Punkt in Orange `#dc6e14` |
| Name „KI Perspektiven“ | `.brand-name` | 700 | −2,5 % | 1,0 | Steht rechts neben der Wortmarke |
| Autorenzeile, Adresse | `.byline` | 650 Name, 400 Angaben | 0 | 1,5 | Angaben in gedämpfter Textfarbe |

Bietet das Werkzeug keine stufenlosen Gewichte, gilt: 650 wird Semibold (600), 750 wird Bold (700), 250 wird Light (300).

**Kennzeile mit Strich.** Wie auf der Seite steht vor der Kennzeile ein waagerechter Strich in `#dc6e14`. Seine Maße folgen der Schriftgröße: Breite 2,3-fach, Stärke ein Sechstel, Abstand zum Text 0,8-fach.

**Wortmarke.** „ki.“ und „KI Perspektiven“ stehen nebeneinander im Größenverhältnis 2,75 zu 1 (auf der Seite 44 px zu 16 px), der Abstand beträgt ein Viertel der Wortmarkengröße. Bei wenig Platz steht „ki.“ allein.

**Größen.** Die Seite skaliert Schrift mit der Fensterbreite, Bilder haben feste Maße. Ausgangswerte in Pixeln je Format:

| Format | Überschrift | Unterzeile | Kennzeile | Strich vor Kennzeile | Wortmarke „ki.“ |
|---|---|---|---|---|---|
| 1200 × 627 | 68 | 30 | 22 | 52 × 4 | 56 |
| 1080 × 1080 | 84 | 34 | 24 | 56 × 4 | 60 |
| 1080 × 1350 | 92 | 36 | 24 | 56 × 4 | 60 |
| 1584 × 396 | 56 | 26 | 20 | 46 × 3 | 48 |
| 1920 × 1080 | 110 | 46 | 32 | 74 × 5 | 88 |

**Mindestgröße.** Keine Schrift unter 28 px bei 1200 px Bildbreite: LinkedIn zeigt das Bild auf dem Telefon auf etwa einem Drittel der Größe, aus 28 px werden dort rund 9 px. Diese Untergrenze gilt nur für Kennzeile, Wortmarke und Adresse. Alles, was die Aussage trägt, ist mindestens doppelt so groß. In Dokumentbeiträgen (Vorlage E) gilt für Fließtext auf einer Seite mindestens 36 px bei 1080 px Breite, weil dort ganze Sätze gelesen werden.

## 4. Formate

| Zweck | Maß | Wann und warum |
|---|---|---|
| Beitrag quer, Porträt mit Pointe | 1774 × 887 | 2:1 gemäß der Friseur-Referenz. Standard für Vorlage A. |
| Beitrag hoch | 1080 × 1350 | 4:5. Größte Fläche im mobilen Feed. Für Aussagen ohne Person (Vorlage B) und als Ausnahme für Vorlage A (Abschnitt 0). |
| Beitrag quadratisch | 1080 × 1080 | Mehr Fläche als quer, sicher in jeder Darstellung. Für Grafiken und Diagramme. |
| Dokumentbeitrag (Karussell) | 1080 × 1350 je Seite, als PDF | Format mit der höchsten Interaktionsrate [Q4]. Alle Seiten gleich groß, höchstens 100 MB und 300 Seiten [Q7]. |
| Mehrere Bilder in einem Beitrag | 1080 × 1350 oder 1080 × 1080, alle gleich | Zweitstärkstes Format [Q4]. Alle Bilder im selben Seitenverhältnis und Schema. |
| Vorschaubild für Links | 1200 × 627 | Seitenverhältnis 1,91:1. LinkedIn zeigt es bei organischen Beiträgen nur noch klein [Q5]: ein Motiv, höchstens fünf Wörter. |
| Profilbanner | 1584 × 396 | Unten links verdeckt das Profilfoto etwa 400 × 200 px. |
| Titelbild für LinkedIn-Artikel | 1920 × 1080 | 16:9. |

**Formatwahl nach Interaktionsrate.** Durchschnittswerte aus laut Methodik 2,45 Millionen organischen Beiträgen von rund 26.000 Unternehmensseiten, gemessen als Reaktionen, Kommentare und geteilte Beiträge je Impression [Q4]:

| Format | 2025 | 3. Quartal 2026 |
|---|---|---|
| Dokument | 7,00 % | 6,40 % |
| Mehrere Bilder | 6,45 % | 6,40 % |
| Video | 6,00 % | 5,25 % |
| Einzelbild | 5,30 % | 4,70 % |
| Nur Text | 4,50 % | 3,50 % |
| Umfrage | 4,20 % | 3,60 % |
| Link | 3,25 % | 2,50 % |

Die Zahlen stammen von Unternehmensseiten mit 1.000 bis 1 Million Followern. Für ein persönliches Profil gilt die Reihenfolge als Orientierung, nicht der einzelne Wert. Daraus folgt: Ein Gedanke mit Pointe wird ein Einzelbild (Vorlage A oder B). Ein Gedanke mit mehreren Schritten, Beispielen oder einer Grafikfolge wird ein Dokument (Vorlage E).

LinkedIn veröffentlicht für organische Beitragsbilder keine verbindlichen Pixelmaße; Drittquellen nennen für 4:5 sowohl 1080 × 1350 als auch 1200 × 1500. Maßgeblich ist das Seitenverhältnis. Maße vor einer Serie in der jeweiligen Plattform gegenprüfen, sie ändern sich gelegentlich. Die Arbeitsdatei in doppelter Auflösung anlegen und für den Export halbieren.

**Schutzrand:** 6 % der kürzeren Bildseite an allen Rändern bleiben frei von Text und Marke (bei 1200 × 627 rund 38 px, praktisch 64 px links). Personen und Formen dürfen den Rand anschneiden. Bei mehreren Bildern in einem Beitrag kann LinkedIn die Bilder in der Übersicht beschneiden; die Aussage steht deshalb im mittleren Bereich und nie am Rand.

## 5. Ebenenaufbau

Für Vorlage A gelten die drei Gruppen aus Abschnitt 0. Vorlagen B bis E nutzen die folgenden Ebenengruppen. Die Namen bleiben innerhalb der jeweiligen Vorlage gleich.

| Nr. | Gruppe | Inhalt | Regel |
|---|---|---|---|
| 01 | `Hintergrund` | Eine Vollfläche in der Flächenfarbe des gewählten Schemas | Gesperrt. Keine Fotos, keine Texturen. |
| 02 | `Formen hinten` | Kreis, Ring, abgerundete Fläche, große Ziffer | Liegen hinter der Person, je Form eine Ebene. |
| 03 | `Person` | Freigestelltes Portrait mit transparentem Hintergrund | Je Person eine Ebene, Maske nicht anwenden, sondern erhalten. |
| 04 | `Schatten` | Weicher Kontaktschatten der Person | Eigene Ebene unter `Person`, damit er je Fläche anpassbar ist. |
| 05 | `Formen vorn` | Optional: Linie, Punkt oder Pille, die die Person überlappt | Höchstens ein Element. Nie über Gesicht oder Händen. |
| 06 | `Text` | Kennzeile, Überschrift, betonte Zeile, Unterzeile | Je Textelement eine Ebene, Text nicht in Pfade oder Pixel umwandeln. |
| 07 | `Marke` | Wortmarke „ki.“, Name, Adresse | Immer zuoberst, in allen Bildern einer Serie an derselben Stelle. |

Regeln für die Ebenen:

- **Text und Bild bleiben getrennt.** Kein Text ist Teil eines Bildes, kein Bild enthält eingebrannte Schrift. Das gilt auch für erzeugte Bilder: Motiv ohne Text erzeugen, Text danach als eigene Ebene setzen.
- **Tiefe entsteht durch Überlappung, nicht durch Effekte.** Die Person ragt aus der Form hinter ihr heraus, zum Beispiel mit Kopf und Schulter über den Rand eines Kreises. Mehr Tiefe braucht es nicht.
- **Text liegt vor der Person, berührt sie aber nicht.** Zwischen Textblock und Person bleibt mindestens der Schutzrand frei. Text läuft nie über Gesicht, Haare oder Hände.
- **Format wechseln heißt Ebenen verschieben.** Für ein neues Format werden nur Position und Größe der Gruppen angepasst, nichts wird neu gebaut.

## 6. Portraits freistellen

**Freisteller**

- Die Person wird vollständig vom Fotohintergrund gelöst und als PNG mit Transparenz oder als maskierte Ebene geführt.
- Haare mit weicher Maske freistellen: einzelne Strähnen bleiben erhalten, die Kontur wirkt nicht ausgeschnitten.
- Kein Farbsaum des alten Hintergrunds an Haaren, Schultern und Fingern. Saum entfernen, bevor die Person auf einer dunklen oder orangefarbenen Fläche steht, dort fällt er am stärksten auf.
- Keine helle Kontur, kein Schein, kein Rahmen um die Person.

**Echtheit**

- Das Porträt zeigt die Person, wie sie ist: Gesicht, Ausdruck und Proportionen bleiben unverändert. Bearbeitet werden Hintergrund, Licht und Requisite.
- LinkedIn will, dass hinter einem Beitrag erkennbar ein echter Mensch mit eigener Sicht steht [Q1]. Ein sichtbar künstliches Gesicht untergräbt genau das.
- Bilder aus KI-Werkzeugen tragen häufig Content Credentials (C2PA). LinkedIn zeigt dann am Bild ein Symbol, das für alle sichtbar ist und Werkzeug und KI-Anteil nennt [Q11]. Das ist kein Mangel. Es ist aber ein Grund, eine erzeugte Requisite im Beitragstext nicht als echtes Foto auszugeben.

**Ausschnitt**

- Brustbild oder Halbfigur. Die Person wird am unteren Bildrand angeschnitten, bei Bedarf zusätzlich am seitlichen Rand.
- Nie an Gelenken schneiden (Handgelenk, Ellenbogen, Hals). Der Kopf bleibt vollständig, über den Haaren bleibt Luft.
- Bei den übrigen Porträtmotiven liegen die Augen im oberen Drittel des Bildes. Für Vorlage A richtet sich die Augenhöhe nach Ausschnitt und Geste.
- Blick oder Körperdrehung zeigen zum Text, nicht aus dem Bild heraus.
- Gesten sind erwünscht, wenn sie die Aussage tragen. Hände vollständig zeigen.
- Das Gesicht bleibt auch auf dem Telefon erkennbar. Als Richtwert nimmt der Kopf mindestens ein Fünftel der Bildhöhe ein.

**Größe und Platz**

| Format | Platz der Person | Breite der Person |
|---|---|---|
| Quer, Vorlage A | Groß rechts, Text links | Rund die rechte Bildhälfte, an die Geste angepasst |
| Hoch, Vorlage A (Ausnahme) | Untere Hälfte, Text oben | 70 bis 80 % der Bildbreite |
| Quer, übrige Vorlagen | Rechts, Text links | 40 bis 45 % der Bildbreite |
| Quadratisch | Unten rechts, Text oben links | 55 bis 60 % der Bildbreite |
| Hoch, übrige Vorlagen | Untere Hälfte, Text oben | 70 bis 80 % der Bildbreite |
| Profilbanner | Rechts, linkes Drittel bleibt frei | 25 bis 30 % der Bildbreite |

**Licht und Farbe**

- Weiches Licht von vorn, keine harten Schlagschatten im Gesicht. Natürliche Hauttöne, keine Filter.
- In den Schemata Dunkel und Navy die Schattenpartien leicht aufhellen, damit dunkle Haare und Kleidung nicht mit der Fläche verschmelzen.
- Bei Vorlagen mit separater Schattenebene den Kontaktschatten stark weichzeichnen und leicht nach unten versetzen. Im Schema Hell Navy mit 20 % Deckkraft, in Dunkel und Navy Schwarz mit 50 %.

**Mehrere Personen**

- Jede Person liegt auf einer eigenen Ebene. Kopfgrößen und Augenhöhe angleichen, Lichtrichtung vereinheitlichen.
- Personen dürfen sich an den Schultern überlappen, Gesichter nie.

## 7. Grafische Elemente

Die Formensprache der Webseite: große Rundungen, Kapseln, dünne Linien, viel freie Fläche.

| Element | Gestaltung |
|---|---|
| Kreis hinter der Person | Vollfläche in einer Formfarbe des Schemas oder in Orange, Durchmesser etwa 85 % der Bildhöhe, darf den Rand anschneiden |
| Ring | Nur Kontur, 2 px bei 1200 px Bildbreite, in der Linienfarbe; zwei bis drei konzentrische Ringe wie im Netzdiagramm der Auswertung |
| Abgerundete Fläche | Eckenradius 36 px bei 1200 px Bildbreite, für Karten 28 px |
| Pille | Vollständig gerundet, Orange mit Navy-Schrift, für ein einzelnes Schlagwort |
| Strich | Orange, vor der Kennzeile oder als 4 px breite Linie links neben einem Zitat |
| Große Ziffer | Gewicht 250, Orange, für nummerierte Serien (Schriftrolle in Abschnitt 3) |
| Schatten | Weich und groß, nie hart, mit den Werten des Schemas aus Abschnitt 2 |

Diagramme und Bildschirmfotos stehen in jedem Schema auf einer weißen Karte (`#ffffff`) mit 28 px Radius und 28 px Innenabstand. Die Seite hält es mit ihren Grafikrahmen genauso, auch in der dunklen Darstellung.

**Diagramme für den Feed vereinfachen.** Ein Diagramm aus einem Artikel ist für einen breiten Bildschirm gebaut. Für LinkedIn bleibt eine Aussage übrig: höchstens fünf Datenreihen oder Balken, Beschriftung direkt an der Linie statt in einer Legende, die Kernzahl groß und in Orange. Die Überschrift nennt die Erkenntnis („Zwei von drei Projekten scheitern am Datenzugang“), nicht das Thema („Projektergebnisse nach Ursache“). Die Quelle der Zahlen steht klein auf der Karte und ausgeschrieben im Beitragstext.

Nicht verwenden: Roboter, leuchtende Gehirne, Leiterbahnen, Binärcode, Stockfotos, Symbolsammlungen, Verläufe in Regenbogenfarben, Glaseffekte auf Inhaltsflächen.

## 8. Vorlagen

**A · Portrait mit Aussage** (Standard für Beiträge)

- Aufbau gemäß Abschnitt 0, im Querformat 2:1. Links stehen Einstieg und Pointe, rechts das freigestellte Porträt. In der Hochformat-Ausnahme steht der Text oben und das Porträt unten. Der tiefblaue Hintergrund bleibt frei von Kreisen, Kennzeilen und Wortmarke.

**B · Aussage ohne Person**

- Schema Hell oder Navy. 02 Zwei bis drei Ringe, rechts angeschnitten, oder eine große Ziffer. 06 Überschrift über zwei Drittel der Breite, darunter eine Unterzeile. 07 Wortmarke unten links.

**C · Grafik oder Diagramm**

- Schema Hell. 02 Weiße Karte mit Schatten, darin die Grafik des Autors. 06 Kennzeile und kurze Überschrift über oder links neben der Karte. 07 Wortmarke unten links.

**D · Profil- und Seitenbanner**

- Schema Dunkel oder Navy. 02 Ringe rechts. 03 Person rechts, optional. 06 Eine einzige Zeile mittig bis rechts, linkes unteres Drittel bleibt für das Profilfoto frei. 07 Adresse rechts unten.

**E · Dokumentbeitrag (Karussell)**

Ein PDF mit Seiten im Format 1080 × 1350 px, das LinkedIn als blätterbares Dokument zeigt. Geeignet für einen Gedankengang in Schritten, eine Grafikfolge oder die Kurzfassung eines Artikels.

| Seite | Aufbau |
|---|---|
| 1 · Titel | Wie ein eigenständiges Beitragsbild nach Vorlage A (Hochformat) oder B. Im Feed ist nur diese Seite sicher zu sehen, sie entscheidet über das Weiterblättern. Sie nennt die Frage oder die These, nicht „Teil 1“. |
| 2 bis vorletzte | Je Seite ein Gedanke: Kennzeile mit Seitenzahl („02“ als große Ziffer oder kleine Nummer), Überschrift mit höchstens zwölf Wörtern, darunter höchstens drei Zeilen Text oder eine Grafik nach Vorlage C. |
| Letzte | Fazit in einem Satz im Schema Navy oder Orange, darunter Wortmarke und Adresse des Artikels. Eine echte Frage an die Leser ist erlaubt, eine Aufforderung zum Kommentieren nicht (Regel 8). |

- Ein Schema für alle Inhaltsseiten. Titel und Fazit dürfen ein zweites Schema nutzen, damit Anfang und Ende erkennbar sind.
- Sechs bis zehn Seiten. Das ist ein Erfahrungswert aus Praxisleitfäden, keine belegte Grenze; LinkedIn selbst erlaubt bis zu 300 Seiten [Q7]. Maßstab ist, ob jede Seite einen eigenen Gedanken trägt.
- Die Wortmarke steht auf jeder Seite an derselben Stelle. Einzelne Seiten werden als Bildschirmfoto weitergegeben und sollen ihre Herkunft behalten.
- Jede Seite versteht man ohne die vorige. Kein Satz läuft über den Seitenwechsel.
- LinkedIn fragt beim Hochladen nach einem Dokumenttitel. Er erscheint am Dokument und nennt das Thema in höchstens sechs Wörtern.
- Dokumentseiten erhalten keinen eigenen Alternativtext wie Bilder. Der Beitragstext fasst deshalb die Kernaussagen aller Seiten zusammen.

## 9. Text im Bild

- Deutsch, „du“-Form, trockener Humor ist erlaubt.
- Überschriften sind Aussagen mit Punkt oder Fragen mit Fragezeichen. Höchstens zwölf Wörter.
- Die betonte Zeile ist der zweite Gedanke oder die Pointe, nie nur Dekoration.
- Wörtliche Rede in deutschen Anführungszeichen: „Computer, einmal schön machen, bitte.“
- Keine erfundenen Zahlen, Zitate oder Kundenstimmen.
- Der Beitragstext wiederholt die Bildaussage nicht wörtlich, er führt sie weiter.
- **Das Bild verspricht nur, was der Text hält.** Eine Zuspitzung im Bild braucht ihre Einordnung im Beitrag. LinkedIn stuft Beiträge zurück, die auf den Klick zielen [Q1].
- **Konkret schlägt allgemein.** „KI ersetzt keine Prozesskenntnis“ ist eine Meinung, die jeder teilt. Eine Beobachtung aus einem Projekt, ein Vergleich oder ein Alltagsbild (der Friseur, der Obstkorb) gibt dem Leser einen Grund stehenzubleiben.
- **Keine Angaben, die veralten oder fehlen dürfen.** Datum, Adresse und Handlungsaufruf gehören in den Beitragstext. Ins Bild gehört nur, was zur Aussage beiträgt.

## 10. Export und Ablage

- Export als PNG, Farbraum sRGB. Arbeitsdatei mit allen Ebenen aufbewahren.
- Dokumentbeiträge als PDF mit eingebetteten Schriften exportieren, alle Seiten im selben Format [Q7]. Vor dem Hochladen prüfen, ob die Schrift auf einem fremden Gerät unverändert erscheint.
- Dateiname: `LinkedIn-<Thema>-<Motiv>-<Breite>x<Höhe>.png`, zum Beispiel `LinkedIn-KI-Readiness-Assistent-1200x627.png`.
- **Alternativtext zu jedem Bild.** Er nennt zuerst den Text im Bild im Wortlaut, danach das Motiv in einem Satz: „Text: ‚Sag mal: Wann warst du eigentlich das letzte Mal beim Friseur?‘ Darunter in Orange: ‚Computer, einmal schön machen, bitte.‘ Porträt mit zerzausten Haaren, die Hand zupft an einer Strähne, der Blick ist skeptisch.“ Der Alternativtext wird nach dem Hochladen über die Schaltfläche „Alt-Text“ unter dem Bild eingetragen [Q10].
- **Warum selbst schreiben:** Fehlt der Alternativtext, kann LinkedIn automatisch einen erzeugen [Q10]. Der beschreibt das Motiv, kennt aber weder die Aussage noch die Pointe. Bilder von Text sind ohne Alternativtext für Vorlesehilfen leer [Q8].
- LinkedIn nennt keine Längengrenze für den Alternativtext [Q10]. Zwei Sätze genügen; Vorlesehilfen lesen ihn ohne Pause vor.

## 11. Prüfliste

**Bild**

1. Die grafischen Elemente nutzen die Palette der Vorlage aus Abschnitt 0 oder 2. Der Hintergrund ist eine Vollfläche.
2. Orange erscheint genau einmal als Höhepunkt. Auf Orange steht Navy.
3. Jede Person ist sauber freigestellt: keine Säume, Haare erhalten, kein Schnitt an Gelenken. Das Gesicht ist unverändert.
4. Der Blick führt zum Text. Text berührt weder Gesicht noch Hände.
5. Jedes Textelement ist eine eigene, editierbare Ebene. Im Motiv selbst steht keine Schrift.
6. Vorlage A nutzt aufrechte Serifen für den Einstieg und orangefarbene Kursive für die Pointe. Vorlagen B bis E folgen der Website-Typografie in Abschnitt 3.
7. Die Ebenen entsprechen der gewählten Vorlage.
8. Der Schutzrand ist eingehalten. Wenn die Vorlage eine Wortmarke vorsieht, steht sie an der Stelle der Serie.
9. Das Bild ist auf ein Drittel verkleinert noch lesbar und in zwei Sekunden verstanden. Geprüft auf dem Telefon, im hellen und im dunklen Feed.
10. Jedes Schriftpaar hält mindestens 4,5 zu 1 Kontrast.

**Beitrag**

11. Das Format passt zum Inhalt: ein Gedanke als Einzelbild, eine Folge als Dokument. Bild oder Dokument ist hochgeladen, nicht nur verlinkt.
12. Die ersten rund 140 Zeichen des Beitragstexts tragen allein und wiederholen das Bild nicht.
13. Der Text enthält eine Erfahrung, ein Beispiel oder einen Rat. Er hält, was das Bild verspricht.
14. Keine Aufforderung zum Kommentieren, Liken oder Teilen. Eine Frage am Ende ist ernst gemeint.
15. Alternativtext ist geschrieben und nennt den Text im Bild im Wortlaut.
16. Der Artikel wird nur einmal geteilt: entweder automatisch oder von Hand mit Bild (Abschnitt 13).

## 12. Kurzfassung für Bildwerkzeuge

**Vorlage A · Porträt mit Aussage und Pointe**

```text
Erzeuge zuerst aus [PORTRÄTFOTO] einen fotorealistischen Freisteller als
transparentes PNG. Gesicht, Ausdruck, Kleidung und Geste erhalten. Haare
sauber freistellen und die für die Aussage wichtigen Hände und
[REQUISITE] vollständig und mit natürlichem Licht darstellen.

Setze danach ein Layout mit 1774 × 887 px auf. Hintergrund: #0e293f.
Platziere das Porträt groß rechts, mit Luft über den Haaren und Beschnitt
am unteren Rand. Setze links ab rund 76 px die editierbaren Textebenen.
Einstieg: Georgia Bold in #f4f6f7. [EINSTIEG]
Pointe darunter: Georgia Italic in #f39b56. [POINTE]
Prüfe Abstand zwischen Text und Motiv. Verwende nur Hintergrund, Person
und Text. Speichere die Arbeitsebenen und exportiere den Beitrag als PNG.

Nur für die Hochformat-Ausnahme stattdessen 1080 × 1350 px: Einstieg und Pointe
oben links ab rund 76 px Rand, Einstieg in höchstens vier Zeilen. Das
Porträt steht in der unteren Bildhälfte mit 70 bis 80 % der Bildbreite
und ist unten angeschnitten.
```

**Bausteine für Vorlagen B bis E**

Die Bausteine im Gestaltungswerkzeug gemäß Abschnitt 8 auswählen und platzieren. Die eckigen Klammern ersetzen. Die Fassung nutzt das Schema Dunkel. Für das Schema Hell `#0d1d2b` durch `#fcf8f3`, `#162a3b` durch `#f5f6f7`, `#eef2f5` durch `#12263a`, `#b2bfcc` durch `#596777` und `#f39b56` durch `#a64b08` ersetzen. Für Vorlage E je Seite ein Bild im Format 1080 × 1350 px erzeugen, die Ebene 03 weglassen und die Seiten anschließend zu einem PDF zusammenfügen.

```text
Erstelle ein Bild im Format [1200 × 627 px] im Stil der Webseite KI Perspektiven.

Stil: flach, ruhig, viel freie Fläche. Vollfläche in #0d1d2b. Genau ein
orangefarbener Akzent in #dc6e14. Große Rundungen, dünne Linien, weiche Schatten.
Keine Verläufe, kein 3D, kein Leuchten, keine Roboter, keine Leiterbahnen,
keine Stockfotos. Nur diese Farben verwenden: #0d1d2b, #162a3b, #dc6e14,
#f39b56, #eef2f5, #b2bfcc, #344756.

Ebenen, von hinten nach vorn, jede einzeln bearbeitbar:
01 Hintergrund: Vollfläche #0d1d2b.
02 Formen hinten: ein Kreis in #162a3b oder #dc6e14 hinter der Person,
   Durchmesser etwa 85 % der Bildhöhe, rechts angeschnitten.
03 Person: [Portraitfoto] vollständig freigestellt mit transparentem Hintergrund,
   Haare mit weicher Kante, kein Farbsaum, keine Kontur. Brustbild, rechts im Bild,
   40 bis 45 % der Bildbreite, unten angeschnitten, Blick zum Text. Kopf und
   Schulter ragen über den Kreis hinaus.
04 Schatten: weicher Kontaktschatten unter der Person, eigene Ebene.
05 Formen vorn: leer.
06 Text, linksbündig im linken Bereich, jedes Element als eigene editierbare
   Textebene, nicht in das Bild einrechnen. Schrift für alle Texte: die
   Systemschrift der Webseite (Segoe UI Variable unter Windows, SF Pro unter
   macOS), serifenlos, aufrecht, nie kursiv.
   Kennzeile: Gewicht 650, Großbuchstaben, Laufweite +12 %, #f39b56, davor ein
   waagerechter Strich in #dc6e14: [KENNZEILE]
   Überschrift: Gewicht 700, Laufweite −4,5 %, Zeilenhöhe 1,08, #eef2f5: [ÜBERSCHRIFT]
   Betonte Zeile: gleiche Schrift und Größe, #f39b56: [ZWEITER GEDANKE]
   Unterzeile, falls vorhanden: Gewicht 400, Zeilenhöhe 1,7, #b2bfcc: [UNTERZEILE]
07 Marke unten links: Wortmarke „ki.“ in Gewicht 750, Laufweite −9 %, #eef2f5,
   der Punkt in #dc6e14; rechts daneben „KI Perspektiven“ in Gewicht 700.

Schutzrand: 6 % an allen Seiten ohne Text. Text berührt weder Gesicht noch Hände.
```

## 13. Beitragstext und Veröffentlichung

Das Bild ist die halbe Arbeit. LinkedIn wertet aus, worum es im Beitrag geht, ob er Wissen oder Rat enthält, wie lange er betrachtet wird und wie sachlich das Gespräch darunter verläuft [Q2].

**Aufbau des Texts**

| Teil | Vorgabe | Warum |
|---|---|---|
| Erste Zeilen | Die These, eine Beobachtung oder ein Widerspruch in rund 140 Zeichen. Kein „Ich freue mich, mitzuteilen“. | Danach kürzt LinkedIn mit „…mehr“. Die Grenze liegt laut Drittquellen bei etwa 140 Zeichen auf dem Telefon und 210 am Rechner; LinkedIn nennt keine offizielle Zahl [Q9]. Zeilenumbrüche ziehen die Grenze nach vorn. |
| Hauptteil | Ein Gedanke, belegt mit einem Beispiel aus der eigenen Arbeit. Fließtext in kurzen Absätzen mit Leerzeile, keine nummerierten Listen und keine Unterpunkte; Argumente gehen mit Übergängen ineinander über. Fachbegriffe beim ersten Auftreten erklären. | „Wissen oder Rat“ ist ein von LinkedIn genanntes Rangsignal [Q2]. Die Plattform will Beiträge mit echter Einsicht und umsetzbaren Ideen zeigen [Q1]. |
| Schluss | Die Folgerung in einem Satz. Eine Frage nur, wenn die Antwort interessiert. | Aufforderungen wie „Kommentiere, wenn du zustimmst“ wertet LinkedIn als Köder und reduziert die Verbreitung [Q1]. |
| Link | Am Ende des Texts, nach dem Inhalt. Der Beitrag funktioniert auch für Leser, die nicht klicken. | LinkedIn begründet die verkleinerte Linkvorschau damit, Mitglieder auf der Plattform und beim eigenen Kommentar zu halten [Q5]. Ob ein Link im Text zusätzlich Reichweite kostet, beantworten Drittauswertungen widersprüchlich. |
| Schlagwörter | Höchstens drei, am Ende, nur thematisch passende. | LinkedIn nennt keine empfohlene Anzahl. Die Plattform ordnet Inhalte inzwischen über Sprachmodelle ein [Q1]; es liegt nahe, dass der Wortlaut des Texts mehr zählt als die Markierung. |

**Länge.** Der Text ist so lang, wie der Gedanke braucht. Für ein Motiv nach Vorlage A sind das als Richtwert 600 bis 1.200 Zeichen. Ein Dokumentbeitrag kommt mit weniger aus, weil die Seiten den Inhalt tragen; die Kernaussagen stehen trotzdem im Text (Abschnitt 8).

**Sprache.** Deutsch, „du“-Form, dieselbe Tonalität wie auf der Seite. Der Text stammt erkennbar von einer Person: eigene Erfahrung, eigene Haltung, eigene Formulierung. LinkedIn nennt als Ziel, dass Mitglieder im Feed auf echte Menschen mit eigenem Standpunkt treffen [Q1].

**Nach dem Veröffentlichen**

- Kommentare am selben Tag beantworten, mit einer Aussage statt mit „Danke!“. Wie sachlich und fachlich das Gespräch verläuft, ist ein Rangsignal [Q2].
- Keine Absprachen zum gegenseitigen Kommentieren, keine automatisierten Kommentare, keine Werkzeuge, die Interaktion erzeugen. LinkedIn geht ausdrücklich dagegen vor [Q1].
- Nach einer Woche die Beitragsstatistik notieren: Impressionen, Reaktionen, Kommentare, Format und Vorlage. Die eigene Reihe sagt mehr als jeder Branchenwert, weil die Benchmarks von Unternehmensseiten stammen [Q4].

**Automatisches Teilen und gestaltete Beiträge**

Die Anwendung teilt neue News- und Blogbeiträge bei der ersten Veröffentlichung automatisch auf dem verbundenen Profil, und zwar mit Titel und Link ([app/README.md](app/README.md), Abschnitt „Automatisch auf LinkedIn teilen“). Daraus entsteht ein Beitrag ohne gestaltetes Bild. Für einen Artikel mit Motiv nach dieser Datei gilt:

- Den Artikel nur einmal teilen. Zwei Beiträge zum selben Artikel am selben Tag sind die Wiederholung, die LinkedIn zurückstuft [Q1].
- Bekommt ein Artikel ein gestaltetes Bild, den Beitrag von Hand veröffentlichen: Bild oder Dokument hochladen, Text nach diesem Abschnitt schreiben, Link ans Ende. Das automatische Teilen ist eine Einstellung für alle Artikel (Redaktion → Einstellungen → Social Media → LinkedIn). Sie wird vor der Veröffentlichung dieses Artikels ausgeschaltet und danach wieder eingeschaltet; bereits veröffentlichte Artikel teilt die Anwendung nachträglich nicht.
- Für alle übrigen Artikel bleibt es beim automatischen Beitrag. Ein Vorschaubild des Artikels folgt den Vorgaben für 1200 × 627 in Abschnitt 4, damit auch die kleine Linkvorschau zur Serie passt.

## 14. Belege

Die Belege wurden am 24. November 2026 geprüft. Offizielle Aussagen von LinkedIn sind als solche gekennzeichnet; alles Übrige sind Auswertungen Dritter.

| Kürzel | Quelle | Was sie belegt | Einordnung |
|---|---|---|---|
| Q1 | LinkedIn Newsroom, [„How LinkedIn Is Improving the Feed to Show More Relevant, Authentic Professional Content“](https://news.linkedin.com/2026/ImprovingTheFeed), 12. März 2026 | Der Feed ordnet Inhalte mit Sprachmodellen ein und soll Beiträge mit Einsicht und umsetzbaren Ideen zeigen. Reduziert werden wiederverwertete, auf Klicks zielende und substanzarme Beiträge, Kommentarköder, Kommentarautomatisierung und Absprachen. | Offiziell |
| Q2 | LinkedIn-Hilfe, [„LinkedIn relevance – Optimizing the member experience“](https://www.linkedin.com/help/linkedin/answer/a1339724) | Rangsignale: Thema des Beitrags und ob er Wissen oder Rat liefert, Sachlichkeit des Gesprächs, Aktualität, Betrachtungsdauer, Interaktionen. | Offiziell |
| Q3 | LinkedIn Engineering, [„Understanding dwell time to improve LinkedIn feed ranking“](https://engineering.linkedin.com/blog/2020/understanding-feed-dwell-time), 2020 | LinkedIn modelliert das Überspringen eines Beitrags aus der Betrachtungsdauer; gemessen wird, sobald der Beitrag zur Hälfte sichtbar ist. | Offiziell, älter. Das Rangsystem wurde seither erneuert [Q1]; die Betrachtungsdauer nennt LinkedIn weiterhin als Signal [Q2]. |
| Q4 | Socialinsider, [„2026 LinkedIn Benchmarks“](https://www.socialinsider.io/blog/linkedin-industry-benchmarks/), Stand 6. November 2026 | Interaktionsraten je Format aus organischen Beiträgen von rund 26.000 Unternehmensseiten. | Anbieterstudie. Nur Unternehmensseiten mit 1.000 bis 1 Million Followern; für persönliche Profile gilt die Reihenfolge als Orientierung. Die Seite nennt in der Einleitung 1,3 Millionen, in der Methodik 2,45 Millionen Beiträge. |
| Q5 | Social Media Today, [„LinkedIn Updates Link Previews in Organic Posts With Smaller Images“](https://www.socialmediatoday.com/news/linkedin-updates-link-previews-in-organic-posts-with-smaller-images/717571/), 30. Mai 2024 | Organische Beiträge mit externem Link zeigen nur noch ein kleines Vorschaubild; bezahlte Beiträge behalten das große. LinkedIn begründet das damit, Mitglieder auf der Plattform zu halten. | Fachpresse mit Zitat aus der LinkedIn-Hilfe |
| Q6 | Bakhshi, Shamma, Gilbert: „Faces Engage Us“, CHI 2014; [Mitteilung der Georgia Tech](https://www.news.gatech.edu/news/2014/03/20/face-it-instagram-pictures-faces-are-more-popular) | Fotos mit Gesichtern erhalten mit 38 % höherer Wahrscheinlichkeit Likes und mit 32 % höherer Wahrscheinlichkeit Kommentare (1,1 Millionen Instagram-Fotos). | Begutachtete Studie, aber zu Instagram und von 2014 |
| Q7 | LinkedIn-Hilfe, [Hilfeartikel 97459 zu Dokumenten in Beiträgen](https://www.linkedin.com/help/linkedin/answer/97459) | Dokumentbeiträge: PDF, PPT, PPTX, DOC, DOCX; höchstens 100 MB und 300 Seiten; einheitliche Seitengröße. | Offiziell |
| Q8 | W3C, [Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/), Erfolgskriterien 1.1.1, 1.4.3 und 1.4.5 | Textalternativen für Bilder; Mindestkontrast 4,5 zu 1 für Text und 3 zu 1 für großen Text; Schrift in Bildern ist ohne Alternativtext nicht zugänglich. | Norm |
| Q9 | AuthoredUp, [Beitrag zu den Zeichengrenzen auf LinkedIn](https://authoredup.com/blog/linkedin-character-limit), stellvertretend für mehrere Werkzeuganbieter | Kürzung des Beitragstexts nach etwa 140 Zeichen auf dem Telefon und etwa 210 am Rechner. | Richtwert Dritter, keine offizielle Zahl; andere Anbieter nennen abweichende Werte. Vor dem Veröffentlichen in der Vorschau prüfen. |
| Q10 | LinkedIn-Hilfe, [„Add alternative text to images for accessibility“](https://www.linkedin.com/help/linkedin/answer/a519856) | Alternativtext über die Schaltfläche unter dem Bild; keine genannte Längengrenze; LinkedIn kann fehlenden Alternativtext automatisch ergänzen. | Offiziell |
| Q11 | LinkedIn-Hilfe, [„Content credentials“](https://www.linkedin.com/help/linkedin/answer/a6282984) | Bilder und Videos mit C2PA-Signatur erhalten ein für alle sichtbares Symbol mit Angaben zu Werkzeug und KI-Anteil. LinkedIn erkennt nicht alle KI-Inhalte. | Offiziell |

**Was nicht belegt ist.** Für die beste Uhrzeit, die ideale Seitenzahl eines Dokuments, die Zahl der Schlagwörter und die Wirkung eines Links im Text gibt es nur widersprüchliche oder nicht nachprüfbare Angaben. Diese Datei nennt dort Erfahrungswerte und kennzeichnet sie als solche. Maßgeblich ist die eigene Beitragsstatistik.
