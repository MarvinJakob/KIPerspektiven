package service

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"
	"reflect"
	"regexp"
	"strings"
	"testing"
	"unicode/utf16"

	"ki-web/backend/internal/api"
)

// Unit-Tests zu Ticket #147: Themenartikel „Fidelity Tests“ als Entwurf im Redaktionssystem.
// Sollwerte stammen aus der Spezifikation REQ-147 und aus der verbindlichen Textvorlage des Autors
// (testdata/fidelity-tests-v1_de.md, Stand 7. Dezember 2026), nicht aus dem Code.

const fidelityTitle = "Fidelity Tests"

// Grafiken in der Reihenfolge der Bildmarkierungen der Vorlage: Adresse auf der Webseite und Originaldatei in res.
var fidelityGraphics = []struct{ public, original string }{
	{"artikelbild-test-pyramid", "test-pyramid"},
	{"artikelbild-fidelity-guardrails", "fidelity-guardrails"},
	{"artikelbild-fidelity-diamond", "fidelity-diamond"},
}

// part ist ein Baustein in der Form, in der Vorlage und Artikel verglichen werden.
type part struct {
	Kind    string   // h1, paragraph, example, image
	Label   string   // Beschriftung eines Beispielkastens
	Text    string   // Text; die Absätze eines Beispielkastens sind durch eine Leerzeile getrennt
	Alt     string   // Alternativtext einer Grafik
	Italics []string // kursiv gesetzte Stellen eines Absatzes
}

var (
	templateImage  = regexp.MustCompile(`^!\[([^\]]*)\]\([^)]*\)$`)
	templateItalic = regexp.MustCompile(`\*([^*]+)\*`)
)

// readTemplate liest die Vorlage nach den Regeln der Spezifikation: Die erste Überschrift ist der Titel, die erste
// Zwischenüberschrift der Untertitel. Zeilen mit „//“ sind Gestaltungshinweise des Autors und begrenzen die
// Beispielblöcke; die Überschrift eines Beispielblocks wird seine Beschriftung (Entscheidung vom 07.12.2026).
func readTemplate(t *testing.T) (title, subtitle, stand string, parts []part) {
	t.Helper()
	raw, err := os.ReadFile("testdata/fidelity-tests-v1_de.md")
	if err != nil {
		t.Fatal(err)
	}
	var example *part
	for _, line := range strings.Split(strings.ReplaceAll(string(raw), "\r\n", "\n"), "\n") {
		line = strings.TrimSpace(line)
		switch {
		case line == "":
		case strings.HasPrefix(line, "//"):
			if strings.HasSuffix(line, "Ende") {
				if example == nil {
					t.Fatalf("Vorlage: Blockende ohne Beispielblock: %q", line)
				}
				parts = append(parts, *example)
				example = nil
			} else {
				example = &part{Kind: "example"}
			}
		case strings.HasPrefix(line, "# "):
			title = line[2:]
		case strings.HasPrefix(line, "## ") && subtitle == "":
			subtitle = line[3:]
		case strings.HasPrefix(line, "## ") && example != nil:
			example.Label = line[3:]
		case strings.HasPrefix(line, "## "):
			parts = append(parts, part{Kind: "h1", Text: line[3:]})
		case strings.HasPrefix(line, "*Stand:"):
			stand = strings.Trim(line, "*")
		case templateImage.MatchString(line):
			parts = append(parts, part{Kind: "image", Alt: templateImage.FindStringSubmatch(line)[1]})
		case example != nil:
			if example.Text != "" {
				example.Text += "\n\n"
			}
			example.Text += templateItalic.ReplaceAllString(line, "$1")
		default:
			p := part{Kind: "paragraph", Text: templateItalic.ReplaceAllString(line, "$1")}
			for _, m := range templateItalic.FindAllStringSubmatch(line, -1) {
				p.Italics = append(p.Italics, m[1])
			}
			parts = append(parts, p)
		}
	}
	if example != nil {
		t.Fatal("Vorlage: Beispielblock ohne Ende")
	}
	return title, subtitle, stand, parts
}

// partsOf bringt die gespeicherten Bausteine in die Vergleichsform. Positionen der Formatierungsbereiche zählen
// UTF-16-Codeeinheiten (REQ-136-AC8).
func partsOf(t *testing.T, blocks []api.ArticleBlock) []part {
	t.Helper()
	var parts []part
	for i, b := range blocks {
		p := part{Kind: string(b.Kind), Label: b.Label, Text: b.Text, Alt: b.Alt}
		units := utf16.Encode([]rune(b.Text))
		for _, span := range b.Spans {
			if span.Start < 0 || span.End > len(units) || span.Start >= span.End {
				t.Fatalf("Baustein %d: Formatierungsbereich %d–%d liegt außerhalb des Textes", i+1, span.Start, span.End)
			}
			if !span.Italic || span.Bold || span.Underline || span.Href != "" {
				t.Fatalf("Baustein %d: unerwartete Formatierung %+v; die Vorlage kennt nur kursive Stellen", i+1, span)
			}
			p.Italics = append(p.Italics, string(utf16.Decode(units[span.Start:span.End])))
		}
		parts = append(parts, p)
	}
	return parts
}

// importedFidelity führt die Anlage aus und liefert den Entwurf „Fidelity Tests“ aus der Redaktion.
func importedFidelity(t *testing.T, e *Editorial) api.EditorArticle {
	t.Helper()
	ctx := context.Background()
	if err := e.ImportTopicArticles(ctx); err != nil {
		t.Fatalf("Anlage: %v", err)
	}
	found := fidelityDrafts(t, e)
	if len(found) != 1 {
		t.Fatalf("REQ-147-AC1: „%s“ muss genau einmal in der Redaktion stehen, gefunden %d", fidelityTitle, len(found))
	}
	return found[0]
}

func fidelityDrafts(t *testing.T, e *Editorial) []api.EditorArticle {
	t.Helper()
	ctx := context.Background()
	list, err := e.Articles(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var found []api.EditorArticle
	for _, item := range list.Items {
		if item.Title != fidelityTitle {
			continue
		}
		a, err := e.Article(ctx, item.Id)
		if err != nil {
			t.Fatal(err)
		}
		found = append(found, a)
	}
	return found
}

func TestREQ147AC1AC5EntwurfGehoertMarvinJakobUndIstNichtOeffentlich(t *testing.T) {
	e, pub, _, accounts, admin := newArticleTest(t)
	ctx := context.Background()
	author := mustCreate(t, accounts, "autor@example.test", RoleEditor)
	if _, err := accounts.SetDisplayName(ctx, author.ID, "Marvin Jakob"); err != nil {
		t.Fatal(err)
	}
	a := importedFidelity(t, e)
	if a.Status != "draft" || a.AuthorId != author.ID {
		t.Fatalf("REQ-147-AC1: Status %q, Autor %d; erwartet Entwurf des Kontos „Marvin Jakob“ (%d, nicht Admin %d)", a.Status, a.AuthorId, author.ID, admin.ID)
	}
	// Abgrenzung: keine Themenadresse unter /themen/…; der Stand entspricht der Vorlage vom 7. Dezember 2026.
	if a.TopicSlug != "" || a.Updated != "2026-12-07" {
		t.Fatalf("Themenadresse %q, Stand %q; erwartet keine Themenadresse und Stand 2026-12-07", a.TopicSlug, a.Updated)
	}
	for _, lang := range []Lang{DE, EN} {
		if got, err := pub.Article(ctx, a.Id, lang); !errors.Is(err, ErrNotFound) {
			t.Fatalf("REQ-147-AC5: öffentlicher Abruf (%s) muss „nicht gefunden“ liefern, erhalten %q (Fehler %v)", lang, got.Content.Title, err)
		}
		list, err := pub.Articles(ctx, lang)
		if err != nil || len(list.Items) != 0 {
			t.Fatalf("REQ-147-AC5: öffentliche Artikelliste (%s) muss leer bleiben, erhalten %+v (Fehler %v)", lang, list.Items, err)
		}
	}
}

func TestREQ147AC2AC3DeutscheFassungEntsprichtDerVorlage(t *testing.T) {
	e, _, _, _, _ := newArticleTest(t)
	title, subtitle, stand, want := readTemplate(t)
	// Sollwerte aus dem Ticket; sie sichern zugleich, dass die Vorlage richtig gelesen wird.
	if title != fidelityTitle || subtitle != "Hält sich die KI eigentlich an das, was wir bestellt haben?" || stand != "Stand: 7. Dezember 2026." {
		t.Fatalf("Vorlage: Titel %q, Untertitel %q, Stand %q", title, subtitle, stand)
	}
	var headings, labels []string
	graphics := 0
	for _, p := range want {
		switch p.Kind {
		case "h1":
			headings = append(headings, p.Text)
		case "example":
			labels = append(labels, p.Label)
		case "image":
			graphics++
		}
	}
	if !reflect.DeepEqual(headings, []string{"Erst die Anforderung, dann der Code", "Leitplanken für die Route", "KI Test Pyramide²"}) ||
		!reflect.DeepEqual(labels, []string{"Vier Arten, sehr überzeugend falsch zu liegen", ""}) || graphics != 3 {
		t.Fatalf("Vorlage: Zwischenüberschriften %q, Beispielkästen %q, %d Grafiken", headings, labels, graphics)
	}

	de := importedFidelity(t, e).De
	if de.Title != title || de.Subtitle != subtitle || de.Layout != "wide" {
		t.Fatalf("REQ-147-AC2: Titel %q, Untertitel %q, Layout %q; erwartet %q, %q im breiten Lesefluss", de.Title, de.Subtitle, de.Layout, title, subtitle)
	}
	got := partsOf(t, de.Blocks)
	for i := 0; i < len(want) || i < len(got); i++ {
		if i >= len(want) || i >= len(got) || !reflect.DeepEqual(got[i], want[i]) {
			var g, w part
			if i < len(got) {
				g = got[i]
			}
			if i < len(want) {
				w = want[i]
			}
			t.Fatalf("REQ-147-AC2/AC3: Baustein %d weicht von der Vorlage ab (%d Bausteine im Artikel, %d in der Vorlage)\n  Artikel: %+v\n  Vorlage: %+v", i+1, len(got), len(want), g, w)
		}
	}
	raw, _ := json.Marshal(de)
	for _, forbidden := range []string{"Stand:", "//", "Beispielblock", "grafiken/"} {
		if strings.Contains(string(raw), forbidden) {
			t.Errorf("REQ-147-AC2: %q gehört nicht zum Inhalt", forbidden)
		}
	}
}

func TestREQ147AC3GrafikenStammenAusResInDerSpracheDerFassung(t *testing.T) {
	e, _, _, _, _ := newArticleTest(t)
	a := importedFidelity(t, e)
	if a.En == nil {
		t.Fatal("REQ-147-AC4: englische Fassung fehlt")
	}
	for lang, text := range map[string]api.ArticleText{"de": a.De, "en": *a.En} {
		var images []api.ArticleBlock
		for _, b := range text.Blocks {
			if b.Kind == "image" {
				images = append(images, b)
			}
		}
		if len(images) != len(fidelityGraphics) {
			t.Fatalf("REQ-147-AC3 (%s): %d Grafiken, erwartet %d", lang, len(images), len(fidelityGraphics))
		}
		for i, g := range fidelityGraphics {
			src := "/" + g.public + "-" + lang + ".png"
			if images[i].Src != src || strings.TrimSpace(images[i].Alt) == "" {
				t.Errorf("REQ-147-AC3 (%s): Grafik %d zeigt %q mit Alternativtext %q; erwartet %q mit Alternativtext", lang, i+1, images[i].Src, images[i].Alt, src)
			}
			// Die Webseite liefert die Originalgrafik aus res unverändert aus.
			served, err := os.ReadFile("../../../frontend/public" + src)
			if err != nil {
				t.Errorf("REQ-147-AC3 (%s): %v", lang, err)
				continue
			}
			original, err := os.ReadFile("../../../../res/" + g.original + "_" + lang + ".png")
			if err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(served, original) {
				t.Errorf("REQ-147-AC3 (%s): %s weicht von res/%s_%s.png ab", lang, src, g.original, lang)
			}
			// Breite und Höhe aus dem PNG-Kopf, damit die Seite beim Laden nicht springt.
			width, height := int(original[16])<<24|int(original[17])<<16|int(original[18])<<8|int(original[19]), int(original[20])<<24|int(original[21])<<16|int(original[22])<<8|int(original[23])
			if images[i].Width != width || images[i].Height != height {
				t.Errorf("REQ-147-AC3 (%s): Grafik %d mit %d×%d angegeben, die Datei hat %d×%d", lang, i+1, images[i].Width, images[i].Height, width, height)
			}
		}
	}
}

func TestREQ147AC4EnglischeFassungIstVollstaendig(t *testing.T) {
	e, _, _, _, _ := newArticleTest(t)
	a := importedFidelity(t, e)
	if a.En == nil {
		t.Fatal("REQ-147-AC4: englische Fassung fehlt")
	}
	de, en := a.De, *a.En
	if en.Title != fidelityTitle || strings.TrimSpace(en.Subtitle) == "" || en.Subtitle == de.Subtitle || en.Layout != de.Layout {
		t.Fatalf("REQ-147-AC4: Titel %q, Untertitel %q, Layout %q", en.Title, en.Subtitle, en.Layout)
	}
	german, english := partsOf(t, de.Blocks), partsOf(t, en.Blocks)
	if len(german) != len(english) {
		t.Fatalf("REQ-147-AC4: %d Bausteine in der englischen Fassung, %d in der deutschen", len(english), len(german))
	}
	// Deutsche Schriftzeichen und Anführungszeichen zeigen einen unübersetzten Rest.
	untranslated := regexp.MustCompile(`[äöüÄÖÜß„]`)
	paragraphs := func(s string) int { return len(strings.Split(s, "\n\n")) }
	for i, d := range german {
		x := english[i]
		if x.Kind != d.Kind {
			t.Fatalf("REQ-147-AC4: Baustein %d ist %q, in der deutschen Fassung %q", i+1, x.Kind, d.Kind)
		}
		for name, pair := range map[string][2]string{"Text": {x.Text, d.Text}, "Beschriftung": {x.Label, d.Label}, "Alternativtext": {x.Alt, d.Alt}} {
			if pair[1] == "" && pair[0] == "" {
				continue
			}
			if strings.TrimSpace(pair[0]) == "" || pair[0] == pair[1] || untranslated.MatchString(pair[0]) {
				t.Errorf("REQ-147-AC4: Baustein %d (%s), %s nicht übersetzt: %q", i+1, d.Kind, name, pair[0])
			}
		}
		if paragraphs(x.Text) != paragraphs(d.Text) || len(x.Italics) != len(d.Italics) {
			t.Errorf("REQ-147-AC4: Baustein %d hat %d Absätze und %d kursive Stellen, in der deutschen Fassung %d und %d",
				i+1, paragraphs(x.Text), len(x.Italics), paragraphs(d.Text), len(d.Italics))
		}
	}
	if untranslated.MatchString(en.Subtitle) {
		t.Errorf("REQ-147-AC4: Untertitel nicht übersetzt: %q", en.Subtitle)
	}
}

func TestREQ147AC7AnlageIstEinmaligUndLaesstDieRedaktionInRuhe(t *testing.T) {
	e, pub, _, _, admin := newArticleTest(t)
	ctx := context.Background()
	draft := importedFidelity(t, e)
	stored := func() map[string][3]string {
		rows, err := e.db.QueryContext(ctx, "SELECT topic_slug, status, de, COALESCE(en, '') FROM articles WHERE topic_slug IS NOT NULL")
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		out := map[string][3]string{}
		for rows.Next() {
			var slug string
			var v [3]string
			if err := rows.Scan(&slug, &v[0], &v[1], &v[2]); err != nil {
				t.Fatal(err)
			}
			out[slug] = v
		}
		return out
	}
	// Ausgangslage der Produktion: Die Redaktion hat die bestehenden Artikel seit ihrer Überführung bearbeitet.
	var vibe int64
	if err := e.db.QueryRowContext(ctx, "SELECT id FROM articles WHERE topic_slug = 'vibe-coding'").Scan(&vibe); err != nil {
		t.Fatal(err)
	}
	vc, err := e.Article(ctx, vibe)
	if err != nil {
		t.Fatal(err)
	}
	vc.De.Subtitle = "Von der Redaktion geändert"
	if _, err := e.SaveArticle(ctx, &vibe, admin.ID, api.ArticleInput{Status: "draft", De: vc.De, En: vc.En}); err != nil {
		t.Fatal(err)
	}
	before := stored()
	if len(before) != 2 || before["softwareentwicklung"][0] != "published" || before["vibe-coding"][0] != "draft" {
		t.Fatalf("Ausgangslage: %d bestehende Themenartikel, erwartet „Softwareentwicklung“ veröffentlicht und „Vibe Coding“ zurückgenommen", len(before))
	}

	// Neustart: kein zweiter Artikel.
	importedFidelity(t, e)

	// Änderungen der Redaktion am Entwurf bleiben erhalten; der Status bleibt „Entwurf“.
	edited := draft.De
	edited.Blocks = append([]api.ArticleBlock{{Kind: "paragraph", Text: "Von der Redaktion ergänzt"}}, edited.Blocks...)
	if _, err := e.SaveArticle(ctx, &draft.Id, admin.ID, api.ArticleInput{Status: "draft", De: edited, En: draft.En}); err != nil {
		t.Fatal(err)
	}
	again := importedFidelity(t, e)
	if again.Id != draft.Id || again.Status != "draft" || len(again.De.Blocks) == 0 || again.De.Blocks[0].Text != "Von der Redaktion ergänzt" {
		t.Fatalf("REQ-147-AC7: Änderung der Redaktion ging beim Neustart verloren (Artikel %d, Status %q)", again.Id, again.Status)
	}
	if _, err := pub.Article(ctx, draft.Id, DE); !errors.Is(err, ErrNotFound) {
		t.Fatalf("REQ-147-AC7: der Entwurf darf durch einen Neustart nicht öffentlich werden (Fehler %v)", err)
	}

	// Ein gelöschter Entwurf wird nicht erneut angelegt.
	if err := e.DeleteArticle(ctx, draft.Id); err != nil {
		t.Fatal(err)
	}
	if err := e.ImportTopicArticles(ctx); err != nil {
		t.Fatal(err)
	}
	if found := fidelityDrafts(t, e); len(found) != 0 {
		t.Fatalf("REQ-147-AC7: gelöschter Entwurf wurde erneut angelegt (%d Artikel)", len(found))
	}
	if after := stored(); !reflect.DeepEqual(after, before) {
		t.Fatal("REQ-147-AC7: Inhalt oder Status von „Vibe Coding“ oder „KI in der Softwareentwicklung“ hat sich geändert")
	}
}

// Produktion vor der Auslieferung: Die beiden Artikel aus #136 sind überführt, „Fidelity Tests“ noch nicht.
func TestREQ147AC1EntwurfEntstehtNebenBereitsUeberfuehrtenArtikeln(t *testing.T) {
	e, _, _, _, _ := newArticleTest(t)
	ctx := context.Background()
	first := importedFidelity(t, e)
	if _, err := e.db.ExecContext(ctx, "DELETE FROM articles WHERE id = ?", first.Id); err != nil {
		t.Fatal(err)
	}
	res, err := e.db.ExecContext(ctx, "DELETE FROM article_imports WHERE topic_slug NOT IN ('vibe-coding', 'softwareentwicklung')")
	if err != nil {
		t.Fatal(err)
	}
	// Zwei Merker: die Anlage des Entwurfs und die einmalige Umstellung seiner Grafiken (#155).
	if n, _ := res.RowsAffected(); n != 2 {
		t.Fatalf("erwartet zwei Merker für „%s“, gefunden %d", fidelityTitle, n)
	}
	importedFidelity(t, e)
	list, err := e.Articles(ctx)
	if err != nil || len(list.Items) != 3 {
		t.Fatalf("REQ-147-AC1: erwartet die zwei bestehenden Artikel und den Entwurf, erhalten %d (Fehler %v)", len(list.Items), err)
	}
}
