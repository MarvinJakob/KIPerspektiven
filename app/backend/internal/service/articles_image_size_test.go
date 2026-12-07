package service

import (
	"context"
	"reflect"
	"strings"
	"testing"

	"ki-web/backend/internal/api"
)

// Unit-Tests zu Ticket #155: Grafiken im Themenartikel „Fidelity Tests“ kleiner darstellen.
// Sollwerte stammen aus der Spezifikation REQ-155, nicht aus dem Code.

// fidelityGraphic erkennt die Grafiken aus #144 bis #146 an ihrer Adresse.
func fidelityGraphic(b api.ArticleBlock) bool {
	if b.Kind != "image" {
		return false
	}
	for _, g := range fidelityGraphics {
		if strings.HasPrefix(b.Src, "/"+g.public+"-") {
			return true
		}
	}
	return false
}

// imageSizes liefert die Größen aller Grafiken einer Fassung in ihrer Reihenfolge.
func imageSizes(text api.ArticleText) []string {
	var sizes []string
	for _, b := range text.Blocks {
		if b.Kind == "image" {
			sizes = append(sizes, string(b.Size))
		}
	}
	return sizes
}

func TestREQ155AC6NeueUmgebungLegtDenEntwurfMitKleinenGrafikenAn(t *testing.T) {
	e, _, _, _, _ := newArticleTest(t)
	ctx := context.Background()
	draft := importedFidelity(t, e)
	small := []string{"small", "small", "small"}
	if de, en := imageSizes(draft.De), imageSizes(*draft.En); !reflect.DeepEqual(de, small) || !reflect.DeepEqual(en, small) {
		t.Fatalf("REQ-155-AC6: Größen der Grafiken de %q, en %q; erwartet je dreimal „small“", de, en)
	}
	// REQ-155-AC4: Die Grafiken der anderen Artikel bleiben ohne Größenangabe.
	list, err := e.Articles(ctx)
	if err != nil {
		t.Fatal(err)
	}
	others := 0
	for _, item := range list.Items {
		if item.Id == draft.Id {
			continue
		}
		a, err := e.Article(ctx, item.Id)
		if err != nil {
			t.Fatal(err)
		}
		for _, text := range []api.ArticleText{a.De, *a.En} {
			raw, err := marshalArticleText(text)
			if err != nil {
				t.Fatal(err)
			}
			others += strings.Count(raw, `"kind":"image"`)
			if strings.Contains(raw, `"size"`) {
				t.Errorf("REQ-155-AC4: „%s“ darf keine Größenangabe erhalten", a.De.Title)
			}
		}
	}
	// „KI in der Softwareentwicklung“ hat zwei Grafiken je Fassung, „Vibe Coding“ eine.
	if others != 6 {
		t.Fatalf("erwartet sechs Grafiken in den anderen Artikeln, gefunden %d", others)
	}
}

// Produktion vor der Auslieferung: Der Entwurf aus #147 steht mit Grafiken in voller Breite in der Redaktion
// und wurde dort bereits bearbeitet.
func TestREQ155AC6BestehenderEntwurfWirdGenauEinmalUmgestellt(t *testing.T) {
	e, _, _, _, admin := newArticleTest(t)
	ctx := context.Background()
	draft := importedFidelity(t, e)

	full := func(text api.ArticleText) api.ArticleText {
		blocks := make([]api.ArticleBlock, len(text.Blocks))
		copy(blocks, text.Blocks)
		for i := range blocks {
			blocks[i].Size = ""
		}
		text.Blocks = blocks
		return text
	}
	de, en := full(draft.De), full(*draft.En)
	de.Subtitle = "Von der Redaktion geändert"
	de.Blocks = append([]api.ArticleBlock{{Kind: "paragraph", Text: "Von der Redaktion ergänzt"}}, de.Blocks...)
	// Eine eigene Grafik der Redaktion ist nicht Teil der Umstellung.
	de.Blocks = append(de.Blocks, api.ArticleBlock{Kind: "image", Src: "/artikelbild-harness.png", Alt: "Eigene Grafik der Redaktion"})
	if _, err := e.SaveArticle(ctx, &draft.Id, admin.ID, api.ArticleInput{Status: "draft", De: de, En: &en}); err != nil {
		t.Fatal(err)
	}
	res, err := e.db.ExecContext(ctx, "DELETE FROM article_imports WHERE topic_slug NOT IN ('vibe-coding', 'softwareentwicklung', 'fidelity-tests')")
	if err != nil {
		t.Fatal(err)
	}
	if n, _ := res.RowsAffected(); n != 1 {
		t.Fatalf("erwartet genau einen Merker für die einmalige Umstellung, gefunden %d", n)
	}
	stored := func() map[int64][5]string {
		rows, err := e.db.QueryContext(ctx, "SELECT id, status, author_id, updated, de, COALESCE(en, '') FROM articles")
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		out := map[int64][5]string{}
		for rows.Next() {
			var id int64
			var v [5]string
			if err := rows.Scan(&id, &v[0], &v[1], &v[2], &v[3], &v[4]); err != nil {
				t.Fatal(err)
			}
			out[id] = v
		}
		return out
	}
	before := stored()

	// Auslieferung: Die sechs Grafiken des Entwurfs werden klein, alles andere bleibt.
	after := importedFidelity(t, e)
	wantDe, wantEn := de, en
	for _, text := range []*api.ArticleText{&wantDe, &wantEn} {
		blocks := make([]api.ArticleBlock, len(text.Blocks))
		copy(blocks, text.Blocks)
		for i := range blocks {
			if fidelityGraphic(blocks[i]) {
				blocks[i].Size = "small"
			}
		}
		text.Blocks = blocks
	}
	if !reflect.DeepEqual(after.De, wantDe) {
		t.Fatalf("REQ-155-AC6: deutsche Fassung nach der Umstellung\n  ist:  %q %q\n  soll: %q %q (übrige Bausteine unverändert)", after.De.Subtitle, imageSizes(after.De), wantDe.Subtitle, imageSizes(wantDe))
	}
	if after.En == nil || !reflect.DeepEqual(*after.En, wantEn) {
		t.Fatalf("REQ-155-AC6: englische Fassung nach der Umstellung weicht ab, Größen %q, erwartet %q", imageSizes(*after.En), imageSizes(wantEn))
	}
	if got := imageSizes(after.De); !reflect.DeepEqual(got, []string{"small", "small", "small", ""}) {
		t.Fatalf("REQ-155-AC6: Größen %q; erwartet drei kleine Grafiken und die eigene Grafik der Redaktion in voller Breite", got)
	}
	now := stored()
	for id, row := range before {
		if id == draft.Id {
			// Status, Autor und Stand des Entwurfs bleiben.
			if got := now[id]; got[0] != row[0] || got[1] != row[1] || got[2] != row[2] {
				t.Fatalf("REQ-155-AC6: Entwurf hat Status %q, Autor %s, Stand %q; vorher %q, %s, %q", got[0], got[1], got[2], row[0], row[1], row[2])
			}
			continue
		}
		if now[id] != row {
			t.Fatalf("REQ-155-AC6: Artikel %d wurde verändert", id)
		}
	}

	// Die Redaktion stellt die Testpyramide zurück auf volle Breite. Ein Neustart ändert das nicht.
	changed := after.De
	blocks := make([]api.ArticleBlock, len(changed.Blocks))
	copy(blocks, changed.Blocks)
	for i := range blocks {
		if fidelityGraphic(blocks[i]) {
			blocks[i].Size = ""
			break
		}
	}
	changed.Blocks = blocks
	if _, err := e.SaveArticle(ctx, &draft.Id, admin.ID, api.ArticleInput{Status: "draft", De: changed, En: after.En}); err != nil {
		t.Fatal(err)
	}
	again := importedFidelity(t, e)
	if got := imageSizes(again.De); !reflect.DeepEqual(got, []string{"", "small", "small", ""}) {
		t.Fatalf("REQ-155-AC6: nach dem Neustart Größen %q; die Entscheidung der Redaktion für volle Breite muss bleiben", got)
	}
}
