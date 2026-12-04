package service

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"ki-web/backend/internal/api"
)

// Unit-Tests zu Ticket #141 (Vorschau für Themenartikel) gegen eine echte SQLite-Datenbank.
// Sollwerte stammen aus der Spezifikation REQ-141 und den Regeln für Stand und Sprachwahl aus #136,
// nicht aus dem Code. Die Uhr steht zu Beginn auf dem 24.11.2026 (newArticleTest).

func named(t *testing.T, a *Accounts, email, name string, roles ...Role) User {
	t.Helper()
	u := mustCreate(t, a, email, roles...)
	if _, err := a.SetDisplayName(context.Background(), u.ID, name); err != nil {
		t.Fatalf("Anzeigename setzen: %v", err)
	}
	return u
}

func richText(title, subtitle string) api.ArticleText {
	return api.ArticleText{Title: title, Subtitle: subtitle, Layout: "magazine", Blocks: []api.ArticleBlock{
		{Kind: "lead", Text: "Einleitung mit Link", Spans: []api.ArticleSpan{{Start: 0, End: 10, Bold: true}, {Start: 15, End: 19, Href: "/de/kontakt"}}},
		{Kind: "section", Eyebrow: "Dachzeile", Text: "Abschnitt", Anchor: "teil-1", Blocks: []api.ArticleBlock{
			{Kind: "paragraph", Text: "Inhalt"},
			{Kind: "image", Src: "/artikelbild-harness.png", Alt: "Grafik", Caption: "Bildunterschrift", Width: 1685, Height: 542},
		}},
		{Kind: "unordered", Items: []api.ArticleEntry{{Title: "Punkt", Description: "Beschreibung"}}},
		{Kind: "cta", Text: "Frage", Description: "Text", Label: "Los", Href: "/de/kontakt"},
	}}
}

func TestREQ141AC2VorschauEntsprichtDerVeroeffentlichtenFassung(t *testing.T) {
	ctx := context.Background()
	e, p, _, accounts, admin := newArticleTest(t)
	author := named(t, accounts, "ada@example.test", "Ada Autorin", RoleEditor)
	for name, subtitle := range map[string]string{"mit Untertitel": " Untertitel mit Rand ", "ohne Untertitel": ""} {
		t.Run(name, func(t *testing.T) {
			de, en := richText("  Titel mit Rand ", subtitle), richText("English title", "English subtitle")
			previews := map[api.Lang]api.PublishedArticle{}
			for _, lang := range []api.Lang{"de", "en"} {
				got, err := e.PreviewArticle(ctx, admin.ID, api.ArticlePreviewInput{Lang: lang, AuthorId: &author.ID, De: de, En: &en})
				if err != nil {
					t.Fatalf("REQ-141-AC2: Vorschau (%s): %v", lang, err)
				}
				previews[lang] = got
			}
			saved, err := e.SaveArticle(ctx, nil, admin.ID, api.ArticleInput{Status: "published", AuthorId: &author.ID, De: de, En: &en})
			if err != nil {
				t.Fatalf("Veröffentlichen: %v", err)
			}
			for lang, preview := range previews {
				published, err := p.Article(ctx, saved.Id, Lang(lang))
				if err != nil {
					t.Fatalf("veröffentlichten Artikel lesen (%s): %v", lang, err)
				}
				if !reflect.DeepEqual(preview, published) {
					t.Errorf("REQ-141-AC2 (%s): Vorschau weicht von der veröffentlichten Fassung ab\n Vorschau       %+v\n veröffentlicht %+v", lang, preview, published)
				}
			}
			got := previews["de"]
			if got.Content.Title != "Titel mit Rand" || got.Content.Subtitle != trimmed(subtitle) || got.Content.Layout != "magazine" {
				t.Errorf("REQ-141-AC2: Kopf %q / %q / %q, erwartet Titel und Untertitel ohne Rand im Layout Magazin", got.Content.Title, got.Content.Subtitle, got.Content.Layout)
			}
			if got.AuthorName != "Ada Autorin" || got.Updated != "2026-11-24" || got.Lang != "de" {
				t.Errorf("REQ-141-AC2: Autor %q, Stand %q, Sprache %q; erwartet Ada Autorin, 2026-11-24, de", got.AuthorName, got.Updated, got.Lang)
			}
			if !reflect.DeepEqual(got.Content.Blocks, de.Blocks) {
				t.Errorf("REQ-141-AC2: Bausteine weichen ab\n erhalten %+v\n erwartet %+v", got.Content.Blocks, de.Blocks)
			}
		})
	}
}

func trimmed(s string) string {
	for len(s) > 0 && s[0] == ' ' {
		s = s[1:]
	}
	for len(s) > 0 && s[len(s)-1] == ' ' {
		s = s[:len(s)-1]
	}
	return s
}

func TestREQ141AC1VorschauZeigtDenBearbeitungsstand(t *testing.T) {
	ctx := context.Background()
	e, _, clock, accounts, _ := newArticleTest(t)
	ada := named(t, accounts, "ada@example.test", "Ada Autorin", RoleEditor)
	bob := named(t, accounts, "bob@example.test", "Bob Bearbeiter", RoleEditor)
	stored := articleText(api.ArticleBlock{Kind: "paragraph", Text: "Gespeicherter Absatz"})
	saved, err := e.SaveArticle(ctx, nil, ada.ID, api.ArticleInput{Status: "draft", De: stored})
	if err != nil {
		t.Fatal(err)
	}
	// Vier Tage später, kurz nach Mitternacht deutscher Zeit: Der Stand eines geänderten Inhalts ist der 28.11.
	clock.t = time.Date(2026, 11, 27, 23, 30, 0, 0, time.UTC)

	// Gespeicherter Entwurf ohne Änderung: gespeicherter Inhalt, Autor und Stand.
	same, err := e.PreviewArticle(ctx, bob.ID, api.ArticlePreviewInput{Lang: "de", Id: &saved.Id, De: stored})
	if err != nil {
		t.Fatalf("REQ-141-AC1: Vorschau des gespeicherten Entwurfs: %v", err)
	}
	if same.Updated != "2026-11-24" || same.AuthorName != "Ada Autorin" || same.Content.Blocks[0].Text != "Gespeicherter Absatz" {
		t.Errorf("REQ-141-AC1: unveränderter Entwurf zeigt Stand %q, Autor %q, Text %q", same.Updated, same.AuthorName, same.Content.Blocks[0].Text)
	}

	// Ungespeicherte Änderungen an Titel, Inhalt und Autor erscheinen, der Stand ist das aktuelle Datum.
	changed := api.ArticleText{Title: "Neuer Titel", Subtitle: "Neuer Untertitel", Blocks: []api.ArticleBlock{{Kind: "paragraph", Text: "Ungespeicherter Absatz"}}}
	got, err := e.PreviewArticle(ctx, ada.ID, api.ArticlePreviewInput{Lang: "de", Id: &saved.Id, AuthorId: &bob.ID, De: changed})
	if err != nil {
		t.Fatalf("REQ-141-AC1: Vorschau mit Änderungen: %v", err)
	}
	if !reflect.DeepEqual(got.Content, changed) {
		t.Errorf("REQ-141-AC1: Vorschau zeigt %+v, erwartet den ungespeicherten Stand %+v", got.Content, changed)
	}
	if got.Updated != "2026-11-28" || got.AuthorName != "Bob Bearbeiter" {
		t.Errorf("REQ-141-AC1: Stand %q, Autor %q; erwartet 2026-11-28 und den gewählten Autor Bob Bearbeiter", got.Updated, got.AuthorName)
	}

	// Neuer, noch nie gespeicherter Entwurf: Autor ist das eigene Konto, Stand das aktuelle Datum.
	fresh, err := e.PreviewArticle(ctx, bob.ID, api.ArticlePreviewInput{Lang: "de", De: changed})
	if err != nil {
		t.Fatalf("REQ-141-AC1: Vorschau eines neuen Entwurfs: %v", err)
	}
	if fresh.AuthorName != "Bob Bearbeiter" || fresh.Updated != "2026-11-28" || fresh.Content.Title != "Neuer Titel" {
		t.Errorf("REQ-141-AC1: neuer Entwurf zeigt Autor %q, Stand %q, Titel %q", fresh.AuthorName, fresh.Updated, fresh.Content.Title)
	}
}

func TestREQ141AC3VorschauZeigtDieGewaehlteSprachfassung(t *testing.T) {
	ctx := context.Background()
	e, _, _, _, admin := newArticleTest(t)
	de := api.ArticleText{Title: "Deutscher Titel", Subtitle: "Deutscher Untertitel", Blocks: []api.ArticleBlock{{Kind: "paragraph", Text: "Deutscher Inhalt"}}}
	en := api.ArticleText{Title: "English title", Subtitle: "English subtitle", Blocks: []api.ArticleBlock{{Kind: "paragraph", Text: "English content"}}}
	for lang, want := range map[api.Lang]api.ArticleText{"de": de, "en": en} {
		got, err := e.PreviewArticle(ctx, admin.ID, api.ArticlePreviewInput{Lang: lang, De: de, En: &en})
		if err != nil {
			t.Fatalf("REQ-141-AC3 (%s): %v", lang, err)
		}
		if got.Lang != lang || !reflect.DeepEqual(got.Content, want) {
			t.Errorf("REQ-141-AC3 (%s): Sprache %q mit %+v, erwartet %+v", lang, got.Lang, got.Content, want)
		}
	}
	// Ohne englische Fassung liefert die Webseite die deutsche (Sprachwahl der API); die Vorschau folgt dem.
	got, err := e.PreviewArticle(ctx, admin.ID, api.ArticlePreviewInput{Lang: "en", De: de})
	if err != nil {
		t.Fatal(err)
	}
	if got.Lang != "de" || got.Content.Title != "Deutscher Titel" {
		t.Errorf("REQ-141-AC3: ohne englische Fassung Sprache %q, Titel %q; erwartet die deutsche Fassung", got.Lang, got.Content.Title)
	}
}

func TestREQ141AC4VorschauSpeichertNichts(t *testing.T) {
	ctx := context.Background()
	e, p, clock, accounts, admin := newArticleTest(t)
	bob := named(t, accounts, "bob@example.test", "Bob Bearbeiter", RoleEditor)
	stored := articleText(api.ArticleBlock{Kind: "paragraph", Text: "Gespeicherter Absatz"})
	saved, err := e.SaveArticle(ctx, nil, admin.ID, api.ArticleInput{Status: "draft", De: stored})
	if err != nil {
		t.Fatal(err)
	}
	clock.t = clock.t.Add(72 * time.Hour)
	changed := api.ArticleText{Title: "Anderer Titel", Blocks: []api.ArticleBlock{{Kind: "paragraph", Text: "Anderer Absatz"}}}
	en := api.ArticleText{Title: "English", Blocks: []api.ArticleBlock{}}
	for _, in := range []api.ArticlePreviewInput{
		{Lang: "de", Id: &saved.Id, AuthorId: &bob.ID, De: changed, En: &en},
		{Lang: "en", Id: &saved.Id, De: changed, En: &en},
		{Lang: "de", De: changed},
	} {
		if _, err := e.PreviewArticle(ctx, admin.ID, in); err != nil {
			t.Fatalf("Vorschau: %v", err)
		}
	}
	after, err := e.Article(ctx, saved.Id)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(after, saved) {
		t.Errorf("REQ-141-AC4: gespeicherter Artikel hat sich durch die Vorschau geändert\n vorher  %+v\n nachher %+v", saved, after)
	}
	list, err := e.Articles(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(list.Items) != 1 {
		t.Errorf("REQ-141-AC4: %d Artikel nach der Vorschau, erwartet weiterhin 1", len(list.Items))
	}
	// REQ-141-AC5: Der Entwurf bleibt öffentlich unsichtbar.
	if _, err := p.Article(ctx, saved.Id, DE); !errors.Is(err, ErrNotFound) {
		t.Errorf("REQ-141-AC5: Entwurf ist nach der Vorschau öffentlich lesbar (Fehler %v)", err)
	}
}

func TestREQ141A1NichtSpeicherbarerStandWirdMitMeldungAbgewiesen(t *testing.T) {
	ctx := context.Background()
	e, _, _, accounts, admin := newArticleTest(t)
	marketing := mustCreate(t, accounts, "marketing@example.test", RoleMarketing)
	valid := articleText(api.ArticleBlock{Kind: "paragraph", Text: "Inhalt"})
	noAlt := articleText(api.ArticleBlock{Kind: "image", Src: "/artikelbild-harness.png"})
	badLink := articleText(api.ArticleBlock{Kind: "paragraph", Text: "Hier", Spans: []api.ArticleSpan{{Start: 0, End: 4, Href: "javascript:alert(1)"}}})
	missing := int64(4711)
	rejected := map[string]api.ArticlePreviewInput{
		"Bild ohne Alternativtext":           {Lang: "de", De: noAlt},
		"unzulässiges Linkziel":              {Lang: "de", De: badLink},
		"Titel fehlt":                        {Lang: "de", De: api.ArticleText{Title: "  ", Blocks: valid.Blocks}},
		"englische Fassung fehlerhaft":       {Lang: "en", De: valid, En: &noAlt},
		"Autor ohne Redaktionsberechtigung":  {Lang: "de", De: valid, AuthorId: &marketing.ID},
		"Autor unbekannt":                    {Lang: "de", De: valid, AuthorId: &missing},
		"unbekannte Sprache":                 {Lang: "fr", De: valid},
		"unbekanntes Layout":                 {Lang: "de", De: api.ArticleText{Title: "T", Layout: "poster", Blocks: valid.Blocks}},
	}
	for name, in := range rejected {
		_, err := e.PreviewArticle(ctx, admin.ID, in)
		var validation *ValidationError
		if !errors.As(err, &validation) || validation.Msg == "" {
			t.Errorf("A1 %s: Fehler %v, erwartet eine Meldung wie beim Speichern", name, err)
		}
	}
	// Geprüft wird nur die angezeigte Fassung: Ein Fehler in der englischen Fassung sperrt die deutsche Vorschau nicht.
	if _, err := e.PreviewArticle(ctx, admin.ID, api.ArticlePreviewInput{Lang: "de", De: valid, En: &noAlt}); err != nil {
		t.Errorf("A1: deutsche Vorschau trotz fehlerhafter englischer Fassung abgewiesen: %v", err)
	}
	// Ein inzwischen gelöschter Artikel ist nicht mehr vorhanden.
	if _, err := e.PreviewArticle(ctx, admin.ID, api.ArticlePreviewInput{Lang: "de", Id: &missing, De: valid}); !errors.Is(err, ErrNotFound) {
		t.Errorf("A1: unbekannter Artikel liefert %v, erwartet ErrNotFound", err)
	}
}
