package web

import (
	"context"
	"encoding/xml"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"
	"testing/fstest"

	"ki-web/backend/internal/api"
	"ki-web/backend/internal/audit"
	"ki-web/backend/internal/service"
	"ki-web/backend/internal/store"
	"ki-web/backend/internal/store/storetest"
)

// Tests zu REQ-167-AC5 (Ticket #167): sitemap.xml und robots.txt über die Routen der Web-Schicht mit
// Testdatenbank. Sollwerte aus ARCHITECTURE.md, Abschnitt 3 („Unveröffentlichte Beiträge … fehlen in der
// Sitemap“), app/api/openapi.yaml (zurückgenommene Beiträge fehlen), Ticket #147 (ein Entwurf eines
// Themenartikels steht nicht in der Sitemap, ein veröffentlichter ist über sie auffindbar) und
// app/docs/betrieb.md („robots.txt mit Sitemap: und ohne Disallow: /“). Je Seite stehen nur die Sprachen in der
// Sitemap, in denen sie vorliegt.

func TestREQ167AC5SitemapNenntNurVeroeffentlichteInhalteJeSprachfassung(t *testing.T) {
	ctx := context.Background()
	db := storetest.Open(t)
	editorial := service.NewEditorial(db)
	author, err := service.NewAccounts(db).CreateUser(ctx, "redaktion@example.test", "startpass10", service.Roles{service.RoleEditor})
	if err != nil {
		t.Fatal(err)
	}

	post := func(title string, langs ...service.Lang) service.EditorPost {
		t.Helper()
		in := service.PostInput{AuthorID: author.ID}
		for _, l := range langs {
			in.Texts = append(in.Texts, service.PostText{Lang: l, Title: title + " " + string(l), Summary: "Kurztext", BodyMarkdown: "Beitragstext mit Inhalt."})
		}
		p, err := editorial.Create(ctx, in)
		if err != nil {
			t.Fatalf("Beitrag %q anlegen: %v", title, err)
		}
		return p
	}
	publish := func(p service.EditorPost) {
		t.Helper()
		if _, err := editorial.Publish(ctx, p.ID); err != nil {
			t.Fatalf("Beitrag %q veröffentlichen: %v", p.Slug, err)
		}
	}
	article := func(status api.PostStatus, title string, english bool) string {
		t.Helper()
		in := api.ArticleInput{De: api.ArticleText{Title: title, Blocks: []api.ArticleBlock{}}, Status: status}
		if english {
			in.En = &api.ArticleText{Title: title + " (EN)", Blocks: []api.ArticleBlock{}}
		}
		a, err := editorial.SaveArticle(ctx, nil, author.ID, in)
		if err != nil {
			t.Fatalf("Themenartikel %q anlegen: %v", title, err)
		}
		return "/themenartikel/" + strconv.FormatInt(a.Id, 10)
	}

	both := post("Beide Sprachen", service.DE, service.EN)
	publish(both)
	german := post("Nur Deutsch", service.DE)
	publish(german)
	draft := post("Entwurf", service.DE, service.EN)
	withdrawn := post("Zurückgenommen", service.DE, service.EN)
	publish(withdrawn)
	if _, err := editorial.Unpublish(ctx, withdrawn.ID); err != nil {
		t.Fatal(err)
	}
	articleBoth := article(api.Published, "Artikel in beiden Sprachen", true)
	articleGerman := article(api.Published, "Artikel nur auf Deutsch", false)
	articleDraft := article(api.Draft, "Artikel als Entwurf", true)

	catalog, err := audit.Load()
	if err != nil {
		t.Fatal(err)
	}
	const base = "https://example.test"
	files := fstest.MapFS{"index.html": {Data: []byte(fallbackIndex)}}
	site := New(service.NewPublic(store.New(db)), catalog, nil, base, files, slog.New(slog.NewTextHandler(io.Discard, nil)))
	mux := http.NewServeMux()
	site.Register(mux)

	res := get(t, mux, "/sitemap.xml", "")
	body := res.Body.String()
	if res.Code != http.StatusOK || !strings.HasPrefix(res.Header().Get("Content-Type"), "application/xml") {
		t.Fatalf("/sitemap.xml: Status %d, Content-Type %q, erwartet 200 und application/xml", res.Code, res.Header().Get("Content-Type"))
	}
	var set struct {
		URLs []struct {
			Loc string `xml:"loc"`
		} `xml:"url"`
	}
	if err := xml.Unmarshal([]byte(body), &set); err != nil {
		t.Fatalf("/sitemap.xml ist kein gültiges XML: %v\n%s", err, body)
	}
	var locs []string
	for _, u := range set.URLs {
		locs = append(locs, u.Loc)
	}

	for _, c := range []struct {
		what, path string
		want       bool
	}{
		{"veröffentlichter Beitrag, deutsche Fassung", "/de/blog/" + both.Slug, true},
		{"veröffentlichter Beitrag, englische Fassung", "/en/blog/" + both.Slug, true},
		{"nur deutsch veröffentlichter Beitrag, deutsche Fassung", "/de/blog/" + german.Slug, true},
		{"nur deutsch veröffentlichter Beitrag, englische Adresse", "/en/blog/" + german.Slug, false},
		{"Entwurf, deutsche Adresse", "/de/blog/" + draft.Slug, false},
		{"Entwurf, englische Adresse", "/en/blog/" + draft.Slug, false},
		{"zurückgenommener Beitrag, deutsche Adresse", "/de/blog/" + withdrawn.Slug, false},
		{"zurückgenommener Beitrag, englische Adresse", "/en/blog/" + withdrawn.Slug, false},
		{"veröffentlichter Themenartikel, deutsche Fassung", "/de" + articleBoth, true},
		{"veröffentlichter Themenartikel, englische Fassung", "/en" + articleBoth, true},
		{"nur deutsch veröffentlichter Themenartikel, deutsche Fassung", "/de" + articleGerman, true},
		{"nur deutsch veröffentlichter Themenartikel, englische Adresse", "/en" + articleGerman, false},
		{"Themenartikel als Entwurf, deutsche Adresse", "/de" + articleDraft, false},
		{"Themenartikel als Entwurf, englische Adresse", "/en" + articleDraft, false},
	} {
		if got := slices.Contains(locs, base+c.path); got != c.want {
			t.Errorf("REQ-167-AC5: %s (%s) in der Sitemap = %v, erwartet %v", c.what, c.path, got, c.want)
		}
	}
	// Jede genannte Adresse ist öffentlich erreichbar.
	for _, loc := range locs {
		path := strings.TrimPrefix(loc, base)
		if page := get(t, mux, path, ""); page.Code != http.StatusOK {
			t.Errorf("REQ-167-AC5: Die Sitemap nennt %s, die Seite antwortet mit %d", path, page.Code)
		}
	}
}

func TestREQ167AC5RobotsVerweistAufDieSitemapUndSperrtNurRedaktionUndAPI(t *testing.T) {
	site := New(nil, nil, nil, "https://example.test/", fstest.MapFS{"index.html": {Data: []byte(fallbackIndex)}}, slog.New(slog.NewTextHandler(io.Discard, nil)))
	mux := http.NewServeMux()
	site.Register(mux)

	res := get(t, mux, "/robots.txt", "")
	body := res.Body.String()
	if res.Code != http.StatusOK || !strings.HasPrefix(res.Header().Get("Content-Type"), "text/plain") {
		t.Fatalf("/robots.txt: Status %d, Content-Type %q, erwartet 200 und text/plain", res.Code, res.Header().Get("Content-Type"))
	}
	lines := strings.Split(strings.TrimSpace(body), "\n")
	for _, want := range []string{"User-agent: *", "Disallow: /redaktion", "Disallow: /api", "Sitemap: https://example.test/sitemap.xml"} {
		if !slices.Contains(lines, want) {
			t.Errorf("REQ-167-AC5: robots.txt enthält die Zeile %q nicht:\n%s", want, body)
		}
	}
	if slices.Contains(lines, "Disallow: /") {
		t.Errorf("REQ-167-AC5: robots.txt sperrt die ganze Seite:\n%s", body)
	}
}
