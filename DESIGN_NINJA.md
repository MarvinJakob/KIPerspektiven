# DESIGN_NINJA · Neue Seiten im Nindo-Stil bauen

*Stand: 19. November 2026.* Bauanleitung für weitere Seiten in `.mock/design_nindo/`. Die Gestaltungsregeln (Farben, Typografie, Abstände) stehen in [DESIGN.md](DESIGN.md). Diese Datei sagt, **wie** eine neue Seite entsteht: Gerüst, Bausteine mit Markup, Regeln und Prüfliste. Alle Klassen existieren bereits in `styles.css`, alle Verhalten in `script.js`.

## 1. Grundregeln in fünf Sätzen

1. **Keine neuen Farben, keine neuen Grafiken.** Nur Tokens aus `styles.css` verwenden; Widgets bestehen aus Text, Linien und Flächen. Bilder nur, wenn der Autor sie liefert (`res/`).
2. **Orange ist die Marke.** `--accent` (cimt-Orange `#dc6e14`) für Aktionen, Fokus und Höhepunkte; kleine orangefarbene Schrift immer mit `--accent-text`. Auf Orange steht Navy, nie Weiß.
3. **Jedes Thema hat seine Tönung** und behält sie auf allen Seiten (Tabelle in Abschnitt 4).
4. **Eine Aussage pro Abschnitt, ein Weg weiter.** Überschrift mit Punkt, höchstens zwei Sätze Text, eine Aktion.
5. **Erst bestehende Bausteine kombinieren.** Neue CSS nur, wenn kein Baustein passt – dann als Token-basierte Klasse in `styles.css` ergänzen und hier dokumentieren, nie als `style=""`-Farbwert.

## 2. Seitengerüst

Neue Datei im selben Ordner anlegen, z. B. `data-analytics.html`. Das Gerüst ist auf allen Seiten gleich; nur `<title>`, `aria-current` und `<main>` ändern sich.

```html
<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Seitentitel · KI Perspektiven (Nindo-Stil)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <a class="skip" href="#inhalt">Zum Inhalt springen</a>

  <!-- KOPFZEILE: von index.html kopieren; aria-current="page" auf den aktiven Menüpunkt setzen -->
  <header class="site-header">…</header>

  <main id="inhalt">
    <!-- Abschnitte aus Abschnitt 3 -->
  </main>

  <!-- FUSSZEILE: von index.html kopieren -->
  <footer class="site-footer">…</footer>

  <script src="script.js"></script>
</body>
</html>
```

- Kopf- und Fußzeile **unverändert kopieren** (aus `index.html`), einschließlich des Dialogs `#cookie-dialog` direkt nach der Fußzeile. Auf Unterseiten zeigen Anker auf `index.html#…`, nicht auf `#…`.
- Die Kopfzeile folgt der Live-Seite: Wortmarke „ki.“, Themen-Menü (`[data-dropdown]`, Einträge mit Titel und Kurzbeschreibung), News, KI Readiness, Profil, DE/EN, Hell/Dunkel. Ein neues Thema kommt in das Themen-Menü und in die Spalte „Themen“ der Fußzeile – auf **allen** Seiten.
- `aria-current="page"`: Themenseiten markieren „Themen“, sonst den passenden Menüpunkt.
- Neue Seite in der Fußzeile **aller** Seiten und in der Tabelle der `README.md` des Mocks ergänzen.

## 3. Bausteine

Abstände zwischen Abschnitten liefert `.section` (120 px oben, mobil 80 px). Inhalt immer in `.container`.

### 3.1 Abschnittskopf

```html
<div class="section-head">            <!-- zentriert: class="section-head center" -->
  <p class="eyebrow">Kategorie</p>
  <h2 id="x-title">Aussage mit Punkt.</h2>
  <p>Ein bis zwei Sätze Einordnung.</p>
</div>
```

Ein Teil der Überschrift darf hervorgehoben werden: `<span class="accent">Zweiter Gedanke.</span>` – höchstens einmal pro Seite im Hero und einmal im Abschluss.

### 3.2 Hero

**Startseite / Übersichten** – Panel mit Text links und Text-Widget rechts:

```html
<section class="hero" aria-labelledby="hero-title">
  <div class="container">
    <div class="hero-panel">
      <div class="hero-copy">
        <p class="eyebrow">Einordnung</p>
        <h1 id="hero-title">Erste Aussage.<br><span class="accent">Zweite Aussage.</span></h1>
        <p class="lead">Ein Satz, worum es geht.</p>
        <div class="actions">
          <a class="button" href="…">Hauptaktion</a>
          <a class="link-arrow" href="…">Nebenaktion</a>
        </div>
      </div>
      <div class="widget hero-widget" aria-label="Beschreibung des Beispiels"> <!-- 3.5 --> </div>
    </div>
  </div>
</section>
```

**Unterseite ohne Widget** – schlichter Kopf:

```html
<section class="page-hero" aria-labelledby="page-title">
  <div class="container">
    <nav class="breadcrumb" aria-label="Brotkrumen"><a href="index.html">Start</a><span aria-hidden="true">/</span><span aria-current="page">Seite</span></nav>
    <p class="eyebrow">Kategorie</p>
    <h1 id="page-title">Aussage.<br><span class="accent">Zweite Aussage.</span></h1>
    <p class="lead">Ein Satz Einordnung.</p>
  </div>
</section>
```

**Themenseite** – getöntes Panel mit großer Ziffer (`data-number`) und Autorenzeile:

```html
<section class="hero" aria-labelledby="topic-title">
  <div class="container">
    <div class="topic-panel tint-rose" data-number="03">
      <h1 id="topic-title">Data Analytics <span class="accent">mit KI</span></h1>
      <p class="lead">Untertitel, nur wenn die Quelle einen hat.</p>
      <div class="meta-row">
        <span class="byline"><img src="../../app/frontend/src/assets/marvin-jakob.jpg" alt="" width="40" height="40"><strong>Marvin Jakob</strong></span>
        <span>Stand: TT. Monat JJJJ · ca. N Min. Lesezeit</span>
      </div>
    </div>
  </div>
</section>
```

### 3.3 Zahlenleiste

Nur **belegbare** Werte, genau vier. Steht direkt unter dem Hero im selben `.container`.

```html
<p class="stats-label">Worum es auf einen Blick geht</p>
<div class="stats">
  <div class="stat"><strong>8</strong><span>Leitfragen im Readiness-Check</span></div>
  <!-- drei weitere .stat -->
</div>
```

### 3.4 Karten

Raster: `.card-grid` (zweispaltig, mobil einspaltig). Gerade Anzahl Karten bevorzugen.

```html
<article class="card tint-blue">                    <!-- data-status="live|soon" für Filter -->
  <span class="card-number" aria-hidden="true">01</span>
  <p class="eyebrow">Thema</p>
  <h3><a class="stretched" href="ziel.html">Kartentitel ohne Punkt</a></h3>
  <p class="question">Leitfrage in einem Satz?</p>
  <p>Ein Satz Nutzen.</p>
  <div class="card-foot">
    <span class="chip live">Veröffentlicht</span>
    <span class="link-arrow" aria-hidden="true">Zum Thema</span>
  </div>
</article>
```

- `a.stretched` macht die ganze Karte klickbar; pro Karte nur **ein** Link.
- Noch nicht verfügbar: `class="card tint-… is-soon"`, Titel ohne Link, `<span class="chip soon">In Vorbereitung</span>`, kein Pfeil.
- Die Stile für einen Kartenfilter (`.filters`, `.filter`, `.filter-count`) sind vorhanden, das Verhalten derzeit nicht, weil die Live-Seite keine Themenübersicht hat. Wer einen Filter braucht, ergänzt die Logik in `script.js`.

### 3.5 Text-Widget (statt Illustration)

Zeigt ein Beispiel als Oberfläche. Bausteine frei kombinieren:

```html
<div class="widget hero-widget" aria-label="Beispiel: …">
  <p class="bubble">Frage oder Auftrag in Nutzerworten.</p>
  <p class="check-line">Kurze Bestätigung</p>
  <ul class="row-list">
    <li><a href="…" class="tint-blue">
      <span class="row-badge" aria-hidden="true">01</span>
      <span><span class="row-title">Titel</span><span class="row-sub">Unterzeile</span></span>
      <span class="row-meta"><strong>4 Min.</strong>Lesezeit</span>
    </a></li>
  </ul>
</div>
```

Höchstens drei Zeilen. `.row-meta` verschwindet mobil – dort nichts Wichtiges unterbringen.

### 3.6 Höhepunkt-Panel (Orange)

Pro Seite **höchstens einmal**. Links Aussage, rechts Aktion oder interaktives Widget.

```html
<section class="section" aria-labelledby="hp-title">
  <div class="container">
    <div class="feature-panel">
      <div>
        <p class="eyebrow">Kategorie</p>
        <h2 id="hp-title">Aussage.</h2>
        <p class="lead">Ein bis zwei Sätze.</p>
        <ul class="fact-list"><li>Fakt</li><li>Fakt</li></ul>
        <div class="actions"><a class="button" href="…">Aktion</a></div>
      </div>
      <div><!-- z. B. .check-widget oder zweite Textspalte --></div>
    </div>
  </div>
</section>
```

Der KI-Readiness-Kurzcheck (`<div class="check-widget" id="kurzcheck-widget">`) funktioniert nur einmal pro Seite und nur mit dem kompletten Markup aus `index.html`.

### 3.7 Artikel

Zweispaltig mit klebendem Inhaltsverzeichnis (unter 1040 px ausgeblendet):

```html
<div class="container article-layout">
  <nav class="toc" aria-label="Inhalt dieser Seite">
    <p>INHALT</p>
    <ol><li><a href="#abschnitt-1">Abschnitt 1</a></li></ol>
  </nav>
  <article class="prose">
    <section id="abschnitt-1" aria-labelledby="h-1">
      <h2 id="h-1">Abschnittstitel</h2>
      <p class="article-lead">Erster Absatz, etwas größer.</p>
      <p>Fließtext.</p>
    </section>
  </article>
</div>
```

Jeder TOC-Link braucht ein Ziel mit passender `id`; `script.js` markiert den aktiven Eintrag automatisch.

Bausteine innerhalb von `.prose`:

| Baustein | Markup | Einsatz |
|---|---|---|
| Beispielkasten | `<figure class="note"><figcaption>IM BEISPIEL</figcaption><p>…</p></figure>` | Kursive Beispielpassagen der Quelle |
| Zitat | `<blockquote class="pull-quote"><p>„Text <span>Wort</span>.“</p></blockquote>` | Höchstens ein Zitat pro Artikel |
| Zitat als Überschrift | `<h2 class="quote-heading">„Zitat“<small>– Quelle</small></h2>` | Überschrift ist ein Zitat |
| Weiterlesen | `<a class="related" href="…"><small>WEITERLESEN</small><strong>Titel</strong><span aria-hidden="true">→</span></a>` | Verweis auf anderes Thema |
| Grafik | `<figure class="diagram"><a href="BILD" target="_blank" rel="noopener" aria-label="… in voller Größe öffnen (neues Fenster)"><img src="BILD" alt="Vollständige Beschreibung" width loading="lazy"></a><figcaption>…</figcaption></figure>` | Nur Grafiken des Autors aus `res/` |
| Sprungliste | `<ol class="perspective-index"><li><a href="#id"><span class="num">01</span><strong>Titel<small>Unterzeile</small></strong><span class="go" aria-hidden="true">→</span></a></li></ol>` | Übersicht über nummerierte Teile |
| Getönter Teil | `<article class="perspective tint-blue" id="…"><header><span class="card-number" aria-hidden="true">01</span><p class="eyebrow">RUBRIK</p><h2>…</h2></header><div>…</div></article>` | Nummerierte Kapitel |
| Aufruf | `<section class="opinion"><p class="eyebrow">…</p><h2>Frage?</h2><p>…</p><div class="actions"><a class="button" href="…">…</a></div></section>` | Ende des Artikels |

Nach dem Artikel folgt „Mehr Themen.“ als `<section class="more">` mit zwei Karten (3.4) und `link-arrow` „Alle Themen ansehen“.

### 3.8 Über mich und Abschluss

```html
<div class="about">
  <img src="../../app/frontend/src/assets/marvin-jakob.jpg" alt="" width="88" height="88">
  <div><p class="eyebrow">Über mich</p><h2>Name</h2><p>Ein Satz.</p></div>
  <a class="link-arrow" href="…">Mehr über mich</a>
</div>

<section class="cta" aria-labelledby="cta-title">
  <div class="container">
    <h2 id="cta-title">Aussage.<br><span class="accent">Zweite Aussage.</span></h2>
    <p>Ein Satz.</p>
    <div class="actions"><a class="button" href="…">Hauptaktion</a><a class="button ghost" href="…">Nebenaktion</a></div>
  </div>
</section>
```

### 3.9 Buttons, Links, Platzhalter

| Element | Markup |
|---|---|
| Primär | `<a class="button" href>` · klein in Kopfzeile: `button small` |
| Sekundär mit Rahmen | `<a class="button ghost" href>` |
| Textlink mit Pfeil | `<a class="link-arrow" href>` (Pfeil kommt aus CSS, nicht ins Label schreiben) |
| Status | `<span class="chip live">` · `<span class="chip soon">` |
| Ziel fehlt im Mock | `href="#" data-placeholder="Kurzer Hinweis, was fehlt."` – zeigt eine Meldung |

Pro Abschnitt höchstens **ein** Primärbutton.

### 3.10 Weitere Bausteine der Live-Inhalte

Vorbilder stehen in den genannten Seiten; Markup von dort kopieren.

| Baustein | Klassen | Vorbild |
|---|---|---|
| Einfache Seite mit schmaler Spalte | `.container.page.narrow`, darin `h1`, `.lead` | `news.html`, `kontakt.html` |
| Leerer Zustand | `.empty` mit `h2`/`h3`, Text und optional `.link-arrow` | `news.html`, `ki-readiness.html` |
| Tabelle (auch aus Markdown) | `.table-wrap` (scrollt seitlich) um `<table>` | `datenschutz.html` |
| Formular | `.form`, je Feld `.field` mit `label`, Eingabe und `.field-error`; Erfolg als `.success` | `kontakt.html` |
| Zustimmung per Haken | `.check` mit Checkbox und Label | `readiness-auswertung.html` |
| Aufklappliste | `<details class="dim">` mit `summary` (`.num`, Titel, Kurzfrage) und `.dim-body` | `ki-readiness.html` |
| Drei Stufen nebeneinander | `.levels-grid` mit `.level-card` | `ki-readiness.html` |
| Ablaufanzeige | `.stepper` mit acht Schritten (`data-step`) | `readiness-*.html` |
| Auswahl als Karten | `fieldset.level-options` mit `label.level-option` und Radio | `readiness-*.html` |
| Nutzenliste | `.benefits` (orange getönt, Häkchen) | `readiness-*.html` |
| Hinweiszeile | `.notice` | `readiness-*.html` |
| Netzdiagramm und Ergebnis | `.result-grid`, `.radar-card`, `.result-table`, `.box` | `readiness-auswertung.html` |
| Profilkopf, Rolle, Fakten, Angebote | `.profile-hero`, `.tags`, `.role-card`, `.facts`, `.offer` mit `.offer-detail` | `profil.html` |

Formulare im Mock übertragen nichts: Die Prüfung läuft in `script.js`, die Bestätigung trägt den Zusatz „(Mock: nichts übertragen)“.

## 4. Tönungen

Klasse auf Karte, Panel, Zeile oder Kapitel setzen; sie färbt Fläche (`--tint-bg`), Eyebrow, Titel und Ziffer (`--tint`).

| Klasse | Bedeutung | Nicht verwenden für |
|---|---|---|
| (Orange, über `.feature-panel`, `.note`, `.related`, `.bubble`) | Marke, Höhepunkt, Beispiele | Themenkarten |
| `tint-blue` | Softwareentwicklung | – |
| `tint-violet` | Vibe Coding | – |
| `tint-rose` | Data Analytics | – |
| `tint-teal` | Modelle und Kosten, Bestätigungen | – |

Neues Thema: freie Tönung wählen oder eine neue in beiden Themen (`:root` und `[data-theme="light"]`) als `--t-name-bg` / `--t-name` plus `.tint-name` anlegen und in dieser Tabelle sowie in [DESIGN.md](DESIGN.md) eintragen.

## 5. Texte

- Deutsch, „du“-Form, sachlich mit trockenem Humor, wenn die Quelle ihn hat.
- Überschriften: Aussage mit Punkt („Mehr Themen.“). Kartentitel: Substantiv ohne Punkt. Leitfragen enden mit „?“.
- Aktionen nennen das Ziel: „Zum Thema“, „Themen entdecken“, „Selbsteinschätzung starten“.
- Inhalte stammen aus `content/`. Quelltexte nicht inhaltlich ändern; nur Rechtschreibung und Zeichensetzung korrigieren und die Korrekturen in der README des Mocks festhalten.
- Keine erfundenen Kennzahlen, Zitate oder Kundenstimmen.
- Datum als „Stand: 16. November 2026“; Lesezeit grob mit 200 Wörtern pro Minute.

## 6. Barrierefreiheit

- Jede Seite: genau ein `h1`, Überschriften ohne Sprünge, jede `section` mit `aria-labelledby` oder `aria-label`.
- Dekorative Ziffern und Pfeile mit `aria-hidden="true"`.
- Profilfoto mit `alt=""` (Name steht daneben); Grafiken mit vollständiger Beschreibung im `alt`.
- Interaktive Elemente sind `<a>` oder `<button>`, nie `<div onclick>`. Umschalter mit `aria-pressed`, Statusmeldungen mit `aria-live="polite"`.
- Bedeutung nie nur über Farbe: Status steht immer als Wort im Chip.

## 7. Prüfliste vor dem Abschluss

1. Seite über einen lokalen Webserver aus dem Projektverzeichnis öffnen (`/.mock/design_nindo/<seite>.html`), nicht als Datei – sonst laufen Skripte und Pfade nicht wie vorgesehen.
2. Breite 1280 px und 375 px, jeweils **dunkel und hell** (Umschalter in der Kopfzeile): kein seitliches Scrollen (`document.documentElement.scrollWidth === innerWidth`), keine überlappenden Ziffern.
3. Konsole ohne Fehler.
4. Alle Links: Ziel vorhanden oder `data-placeholder` gesetzt. Inhaltsverzeichnis springt an die richtigen Stellen.
5. Orange nur als Fläche, Linie, große Schrift oder über `--accent-text`; Primärbutton hat Navy-Text.
6. Keine neuen Farbwerte oder Bilder im HTML; `grep -n "#[0-9a-f]\{6\}" neue-seite.html` liefert nichts.
7. Kopf- und Fußzeile auf allen Seiten gleich, neue Seite in Fußzeilen und `README.md` des Mocks eingetragen.
