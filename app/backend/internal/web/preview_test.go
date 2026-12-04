package web

import (
	"context"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"
	"testing/fstest"

	"ki-web/backend/internal/service"
)

// Unit-Tests zu REQ-141-AC5 (Ticket #141): Direktaufruf der Vorschauseite für Themenartikel. Sollwerte aus der
// Spezifikation im Ticket: ohne Sitzung Weiterleitung zur Anmeldung, ohne Redaktionsberechtigung 403, mit
// Redaktionsberechtigung die Seite der Webseite, nicht indexiert, nicht zwischengespeichert und ohne Zählung
// als Seitenaufruf (#130).

const previewMarkup = `<!doctype html><html lang="de"><head><meta charset="utf-8"><!--app-head--><title>KI Perspektiven</title><!--/app-head--></head><body><div id="root"></div></body></html>`

type viewCounter struct{ n int }

func (c *viewCounter) CountPageView(context.Context, string) error {
	c.n++
	return nil
}

func previewSite(t *testing.T) (http.Handler, *viewCounter) {
	t.Helper()
	views := &viewCounter{}
	files := fstest.MapFS{"index.html": {Data: []byte(previewMarkup)}}
	accounts := sessions{
		"admin":     {service.RoleAdmin},
		"editor":    {service.RoleEditor},
		"marketing": {service.RoleMarketing},
	}
	site := New(nil, nil, views, "https://example.test", files, slog.New(slog.NewTextHandler(io.Discard, nil))).WithPreview(accounts)
	mux := http.NewServeMux()
	site.Register(mux)
	return mux, views
}

func TestREQ141AC5VorschauseiteOhneRedaktionsberechtigung(t *testing.T) {
	h, views := previewSite(t)
	for _, lang := range []string{"de", "en"} {
		path := "/" + lang + "/vorschau/themenartikel"
		for _, session := range []string{"", "abgelaufen-oder-erfunden"} {
			rec := get(t, h, path, session)
			want := "/redaktion/anmelden?weiter=%2F" + lang + "%2Fvorschau%2Fthemenartikel"
			if rec.Code != http.StatusSeeOther || rec.Header().Get("Location") != want {
				t.Errorf("REQ-141-AC5: %s (Cookie %q): Status %d, Location %q; erwartet 303 nach %s",
					path, session, rec.Code, rec.Header().Get("Location"), want)
			}
			if strings.Contains(rec.Body.String(), `id="root"`) {
				t.Errorf("REQ-141-AC5: %s (Cookie %q): Vorschauseite darf ohne Sitzung nicht ausgeliefert werden", path, session)
			}
		}
		if rec := get(t, h, path, "marketing"); rec.Code != http.StatusForbidden {
			t.Errorf("REQ-141-AC5: %s als Marketing-Konto: Status %d, erwartet 403", path, rec.Code)
		}
	}
	if views.n != 0 {
		t.Errorf("REQ-141-AC5: %d Seitenaufrufe gezählt, erwartet 0", views.n)
	}
}

func TestREQ141AC5VorschauseiteMitRedaktionsberechtigung(t *testing.T) {
	h, views := previewSite(t)
	for _, session := range []string{"editor", "admin"} {
		for _, lang := range []string{"de", "en"} {
			path := "/" + lang + "/vorschau/themenartikel"
			rec := get(t, h, path, session)
			body := rec.Body.String()
			if rec.Code != http.StatusOK || !strings.Contains(body, `id="root"`) {
				t.Fatalf("REQ-141-AC1: %s als %s: Status %d, erwartet 200 mit der Webseite", path, session, rec.Code)
			}
			if !strings.Contains(body, "<title>KI Perspektiven Vorschau</title>") {
				t.Errorf("REQ-141-AC1: %s: Tab-Titel „KI Perspektiven Vorschau“ fehlt in %s", path, body)
			}
			if !strings.Contains(body, `<meta name="robots" content="noindex`) || rec.Header().Get("X-Robots-Tag") != "noindex" {
				t.Errorf("REQ-141-AC5: %s: Vorschau muss von der Indexierung ausgenommen sein", path)
			}
			if got := rec.Header().Get("Cache-Control"); got != "no-store" {
				t.Errorf("REQ-141-AC5: %s: Cache-Control %q, erwartet no-store", path, got)
			}
			if strings.Contains(body, `rel="canonical"`) {
				t.Errorf("REQ-141-AC5: %s: Vorschau darf keine kanonische Adresse nennen", path)
			}
		}
	}
	if views.n != 0 {
		t.Errorf("REQ-141-AC5: Vorschau zählt als Seitenaufruf (%d), erwartet 0", views.n)
	}
}

// Nur die Vorschauadresse selbst ist eine Seite; Unterpfade und eine unbekannte Sprache gibt es nicht.
func TestREQ141AC5UnbekannteVorschauadressen(t *testing.T) {
	h, _ := previewSite(t)
	for _, path := range []string{"/de/vorschau", "/de/vorschau/themenartikel/12", "/de/vorschau/blog", "/fr/vorschau/themenartikel"} {
		for _, session := range []string{"", "editor"} {
			if rec := get(t, h, path, session); rec.Code != http.StatusNotFound {
				t.Errorf("REQ-141-AC5: %s (Cookie %q): Status %d, erwartet 404", path, session, rec.Code)
			}
		}
	}
}

// Ohne eingerichtete Sitzungsprüfung gibt es keine Vorschauseite.
func TestREQ141AC5OhneSitzungspruefungKeineVorschau(t *testing.T) {
	files := fstest.MapFS{"index.html": {Data: []byte(previewMarkup)}}
	site := New(nil, nil, nil, "https://example.test", files, slog.New(slog.NewTextHandler(io.Discard, nil)))
	mux := http.NewServeMux()
	site.Register(mux)
	if rec := get(t, mux, "/de/vorschau/themenartikel", "editor"); rec.Code != http.StatusNotFound {
		t.Errorf("REQ-141-AC5: Status %d ohne Sitzungsprüfung, erwartet 404", rec.Code)
	}
}
