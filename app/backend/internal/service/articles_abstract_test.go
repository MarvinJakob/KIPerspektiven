package service

import (
	"context"
	"testing"

	"ki-web/backend/internal/api"
	"ki-web/backend/internal/store"
)

// Unit-Tests zu Ticket #162 (Abstract-Titel und Abstract für den Teaser der Landingpage) gegen eine echte
// SQLite-Datenbank. Sollwerte stammen aus den Akzeptanzkriterien REQ-162 im Ticket, nicht aus dem Code.

func TestREQ162AC1AbstractBleibtJeSprachfassungErhalten(t *testing.T) {
	ctx := context.Background()
	e, _, _, _, admin := newArticleTest(t)
	de := api.ArticleText{Title: "Artikeltitel", Subtitle: "Untertitel", AbstractTitle: "  Teaser-Überschrift ", Abstract: " Kurztext für die Startseite.  "}
	en := api.ArticleText{Title: "Article title", AbstractTitle: "Teaser headline", Abstract: "Short text for the landing page."}
	saved, err := e.SaveArticle(ctx, nil, admin.ID, api.ArticleInput{Status: "draft", De: de, En: &en})
	if err != nil {
		t.Fatalf("REQ-162-AC1: Artikel mit Abstract anlegen: %v", err)
	}
	reopened, err := e.Article(ctx, saved.Id)
	if err != nil || reopened.En == nil {
		t.Fatalf("REQ-162-AC1: Artikel erneut öffnen: %v (englische Fassung vorhanden: %v)", err, reopened.En != nil)
	}
	// Gespeichert wird ohne Rand, wie Titel und Untertitel.
	if got := reopened.De; got.AbstractTitle != "Teaser-Überschrift" || got.Abstract != "Kurztext für die Startseite." {
		t.Errorf("REQ-162-AC1 (de): Abstract-Titel %q, Abstract %q; erwartet die deutschen Eingaben ohne Rand", got.AbstractTitle, got.Abstract)
	}
	if got := reopened.En; got.AbstractTitle != "Teaser headline" || got.Abstract != "Short text for the landing page." {
		t.Errorf("REQ-162-AC1 (en): Abstract-Titel %q, Abstract %q; erwartet die englischen Eingaben", got.AbstractTitle, got.Abstract)
	}
	if got := reopened.De; got.Title != "Artikeltitel" || got.Subtitle != "Untertitel" {
		t.Errorf("REQ-162-AC2: Artikeltitel %q und Untertitel %q müssen neben dem Abstract unverändert bleiben", got.Title, got.Subtitle)
	}

	// Beide Felder sind optional: Leeren und reiner Leerraum ergeben ein leeres Feld, nur in der bearbeiteten Fassung.
	cleared := reopened.De
	cleared.AbstractTitle, cleared.Abstract = "   ", ""
	if _, err := e.SaveArticle(ctx, &saved.Id, admin.ID, api.ArticleInput{Status: "draft", De: cleared, En: reopened.En}); err != nil {
		t.Fatalf("REQ-162-AC1: Abstract leeren: %v", err)
	}
	after, err := e.Article(ctx, saved.Id)
	if err != nil || after.En == nil {
		t.Fatalf("REQ-162-AC1: Artikel nach dem Leeren öffnen: %v", err)
	}
	if after.De.AbstractTitle != "" || after.De.Abstract != "" {
		t.Errorf("REQ-162-AC3 (de): Abstract-Titel %q, Abstract %q; erwartet beide leer", after.De.AbstractTitle, after.De.Abstract)
	}
	if after.En.AbstractTitle != "Teaser headline" || after.En.Abstract != "Short text for the landing page." {
		t.Errorf("REQ-162-AC1 (en): die englische Fassung darf sich durch das Leeren der deutschen nicht ändern, erhalten %q / %q", after.En.AbstractTitle, after.En.Abstract)
	}
}

func TestREQ162AC3AC4AC5TeaserTexteFolgenSprachfassungUndStatus(t *testing.T) {
	ctx := context.Background()
	e, p, _, _, admin := newArticleTest(t)
	save := func(status api.PostStatus, de api.ArticleText, en *api.ArticleText) int64 {
		t.Helper()
		a, err := e.SaveArticle(ctx, nil, admin.ID, api.ArticleInput{Status: status, De: de, En: en})
		if err != nil {
			t.Fatalf("Artikel %q anlegen: %v", de.Title, err)
		}
		return a.Id
	}
	raw := func(de string) int64 {
		t.Helper()
		id, err := e.q.InsertArticle(ctx, store.InsertArticleParams{AuthorID: admin.ID, Status: "published", De: de, Updated: "2026-11-01"})
		if err != nil {
			t.Fatalf("Bestandsartikel anlegen: %v", err)
		}
		return id
	}
	deText := api.ArticleText{Title: "Titel", Subtitle: "Untertitel", AbstractTitle: "Teaser DE", Abstract: "Kurztext DE"}
	enText := api.ArticleText{Title: "Title", Subtitle: "Subtitle", AbstractTitle: "Teaser EN", Abstract: "Short text EN"}
	enPlain := api.ArticleText{Title: "Plain title", Subtitle: "Plain subtitle"}

	both := save("published", deText, &enText)
	onlyDe := save("published", deText, nil)
	enWithoutAbstract := save("published", deText, &enPlain)
	// So lagen Artikel vor #162 in der Datenbank: ohne die beiden Felder.
	legacy := raw(`{"title":"Bestand","subtitle":"Bestand-Untertitel","blocks":[]}`)
	blank := raw(`{"title":"Leerraum","abstractTitle":"  ","abstract":" \n ","blocks":[]}`)
	draft := save("draft", deText, &enText)

	type teaser struct{ title, subtitle, abstractTitle, abstract string }
	list := func(lang Lang) map[int64]teaser {
		t.Helper()
		out, err := p.Articles(ctx, lang)
		if err != nil {
			t.Fatalf("öffentliche Artikelliste (%s): %v", lang, err)
		}
		got := map[int64]teaser{}
		for _, item := range out.Items {
			got[item.Id] = teaser{item.Title, item.Subtitle, item.AbstractTitle, item.Abstract}
		}
		return got
	}
	want := map[Lang]map[int64]teaser{
		DE: {
			both:              {"Titel", "Untertitel", "Teaser DE", "Kurztext DE"},
			onlyDe:            {"Titel", "Untertitel", "Teaser DE", "Kurztext DE"},
			enWithoutAbstract: {"Titel", "Untertitel", "Teaser DE", "Kurztext DE"},
			legacy:            {"Bestand", "Bestand-Untertitel", "", ""},
			blank:             {"Leerraum", "", "", ""},
		},
		EN: {
			// REQ-162-AC4: Texte der englischen Fassung; ohne englische Fassung die der deutschen.
			both:   {"Title", "Subtitle", "Teaser EN", "Short text EN"},
			onlyDe: {"Titel", "Untertitel", "Teaser DE", "Kurztext DE"},
			// Die englische Fassung ohne Abstract fällt auf ihren eigenen Titel und Untertitel zurück, nicht auf das deutsche Abstract.
			enWithoutAbstract: {"Plain title", "Plain subtitle", "", ""},
			legacy:            {"Bestand", "Bestand-Untertitel", "", ""},
			blank:             {"Leerraum", "", "", ""},
		},
	}
	for lang, expected := range want {
		got := list(lang)
		if _, listed := got[draft]; listed {
			t.Errorf("REQ-162-AC5 (%s): der Entwurf mit Abstract darf öffentlich nicht erscheinen", lang)
		}
		if len(got) != len(expected) {
			t.Errorf("REQ-162-AC5 (%s): %d öffentliche Einträge, erwartet %d", lang, len(got), len(expected))
		}
		for id, w := range expected {
			if got[id] != w {
				t.Errorf("REQ-162-AC3/AC4 (%s) Artikel %d: erhalten %+v, erwartet %+v", lang, id, got[id], w)
			}
		}
	}

	// REQ-162-AC5: Nach der Veröffentlichung erscheint der Artikel über die bestehende Auswahl mit seinem Abstract.
	if _, err := e.SaveArticle(ctx, &draft, admin.ID, api.ArticleInput{Status: "published", De: deText, En: &enText}); err != nil {
		t.Fatalf("Entwurf veröffentlichen: %v", err)
	}
	if got := list(EN)[draft]; got != (teaser{"Title", "Subtitle", "Teaser EN", "Short text EN"}) {
		t.Errorf("REQ-162-AC5: veröffentlichter Artikel %+v, erwartet die englischen Teaser-Texte", got)
	}
}
