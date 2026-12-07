// Package web liefert die öffentliche Webseite und das Redaktionsfrontend aus und ergänzt Meta-Tags, Sitemap
// und robots.txt (ARCHITECTURE.md, Abschnitt 3).
package web

import (
	"context"
	"embed"
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"net/url"
	"path"
	"slices"
	"strconv"
	"strings"

	"ki-web/backend/internal/audit"
	"ki-web/backend/internal/clientip"
	"ki-web/backend/internal/service"
)

// dist enthält die Frontend-Builds. Vite schreibt die öffentliche Webseite nach dist/public und das
// Redaktionsfrontend nach dist/redaktion (siehe editorial.go).
//
//go:embed all:dist
var dist embed.FS

// PageViewCounter zählt ausgelieferte öffentliche Seiten (Ticket #130).
type PageViewCounter interface {
	CountPageView(ctx context.Context, ip string) error
}

// Site liefert die öffentliche Webseite aus.
type Site struct {
	svc     *service.Public
	audit   *audit.Catalog
	views   PageViewCounter // optional
	preview Authenticator   // optional: Sitzungsprüfung für die Vorschau der Themenartikel (Ticket #141)
	baseURL string
	files   fs.FS
	index   []byte
	log     *slog.Logger
}

// New erzeugt die Auslieferung. files ist optional (Tests); ohne Angabe gilt der eingebettete Build.
// views ist optional; ohne Zähler werden keine Seitenaufrufe gezählt.
func New(svc *service.Public, catalog *audit.Catalog, views PageViewCounter, baseURL string, files fs.FS, log *slog.Logger) *Site {
	if files == nil {
		files, _ = fs.Sub(dist, "dist/public")
	}
	index, err := fs.ReadFile(files, "index.html")
	if err != nil {
		log.Warn("frontend-build fehlt, es wird eine Platzhalterseite ausgeliefert", "fehler", err)
		index = []byte(fallbackIndex)
	}
	return &Site{svc: svc, audit: catalog, views: views, baseURL: strings.TrimRight(baseURL, "/"), files: files, index: index, log: log}
}

// WithPreview schaltet die Vorschauseite für Themenartikel frei (Ticket #141). accounts prüft die Sitzung;
// ohne diese Prüfung gibt es die Seite nicht.
func (s *Site) WithPreview(accounts Authenticator) *Site {
	s.preview = accounts
	return s
}

const fallbackIndex = `<!doctype html><html lang="de"><head><meta charset="utf-8"><!--app-head--><title>KI Perspektiven</title><!--/app-head--></head>
<body><p>Das Frontend ist noch nicht gebaut. Bitte <code>npm run build</code> im Ordner <code>frontend</code> ausführen.</p></body></html>`

// Register hängt alle Routen der Webseite an den Router.
func (s *Site) Register(mux *http.ServeMux) {
	mux.HandleFunc("GET /assets/", s.assets)
	mux.HandleFunc("GET /robots.txt", s.robots)
	mux.HandleFunc("GET /sitemap.xml", s.sitemap)
	mux.HandleFunc("GET /", s.page)
}

// assets liefert Dateien mit Hash im Namen, die sich nie ändern.
func (s *Site) assets(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if _, err := fs.Stat(s.files, name); err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	http.ServeFileFS(w, r, s.files, name)
}

// page beantwortet alle übrigen GET-Anfragen: öffentliche Seiten, statische Dateien im Wurzelverzeichnis
// des Builds (z. B. favicon.svg) und unbekannte Pfade (404).
func (s *Site) page(w http.ResponseWriter, r *http.Request) {
	p := strings.Trim(r.URL.Path, "/")
	parts := strings.Split(p, "/")

	// Statische Datei im Wurzelverzeichnis, z. B. /favicon.svg
	if len(parts) == 1 && strings.Contains(parts[0], ".") && parts[0] != "index.html" {
		if _, err := fs.Stat(s.files, parts[0]); err == nil {
			w.Header().Set("Cache-Control", "public, max-age=3600")
			http.ServeFileFS(w, r, s.files, parts[0])
			return
		}
	}

	if lang, ok := previewRoute(parts); ok && s.preview != nil {
		s.previewPage(w, r, lang)
		return
	}

	status, meta, err := s.resolve(r, parts)
	if err != nil {
		s.log.Error("seite aufbauen", "pfad", r.URL.Path, "fehler", err)
		status, meta = http.StatusInternalServerError, s.notFoundMeta(service.DE)
	}
	body, err := render(s.index, meta)
	if err != nil {
		s.log.Error("meta-tags rendern", "fehler", err)
		http.Error(w, "Interner Fehler", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	w.WriteHeader(status)
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
	s.countView(r, status)
}

// previewRoute erkennt die Vorschauseite für Themenartikel: /<sprache>/vorschau/themenartikel (Ticket #141).
func previewRoute(parts []string) (service.Lang, bool) {
	if len(parts) != 3 || parts[1] != "vorschau" || parts[2] != "themenartikel" {
		return "", false
	}
	return service.ParseLang(parts[0])
}

// previewPage liefert die Vorschauseite nur an Konten mit Redaktionsberechtigung aus (REQ-141-AC5). Ohne
// Sitzung führt der Aufruf zur Anmeldung und danach zurück zur Vorschau; ohne Berechtigung antwortet die Seite
// mit 403. Den Entwurf selbst enthält die Seite nie: Er liegt im Browser-Tab des Redakteurs und wird über die
// geschützte API dargestellt. Die Seite wird nicht indexiert, nicht zwischengespeichert und nicht als
// Seitenaufruf gezählt.
func (s *Site) previewPage(w http.ResponseWriter, r *http.Request, lang service.Lang) {
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Robots-Tag", "noindex")
	id, err := s.preview.Authenticate(r.Context(), sessionCookie(r))
	if errors.Is(err, service.ErrUnauthenticated) {
		target := "/" + string(lang) + "/vorschau/themenartikel"
		http.Redirect(w, r, LoginPath+"?weiter="+url.QueryEscape(target), http.StatusSeeOther)
		return
	}
	if err != nil {
		s.log.Error("sitzung prüfen", "fehler", err)
		http.Error(w, "Interner Fehler", http.StatusInternalServerError)
		return
	}
	body, err := render(s.index, Meta{Lang: lang, Title: tabTitle("Vorschau"), SocialTitle: socialTitle("Vorschau"), OGType: "website", NoIndex: true})
	if err != nil {
		s.log.Error("meta-tags rendern", "fehler", err)
		http.Error(w, "Interner Fehler", http.StatusInternalServerError)
		return
	}
	status := http.StatusOK
	if !id.Roles.CanEditPosts() {
		status = http.StatusForbidden
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

// countView zählt eine ausgelieferte öffentliche Seite (Ticket #130, ADR 0010). Gezählt wird nur der Abruf,
// den der Browser ohnehin schickt: kein Skript und kein Cookie. IP-Zuordnung nur serverseitig (ADR 0010, #142).
// Seitenwechsel innerhalb der Anwendung erreichen den Server nicht und zählen deshalb nicht. Nicht gezählt
// werden HEAD-Anfragen, Fehlerseiten und Vorab-Abrufe (Prefetch), die niemand sieht. Scheitert das Zählen,
// bleibt die Seite unberührt.
func (s *Site) countView(r *http.Request, status int) {
	if s.views == nil || r.Method != http.MethodGet || status != http.StatusOK || isPrefetch(r) {
		return
	}
	if err := s.views.CountPageView(r.Context(), clientip.FromContext(r.Context())); err != nil {
		s.log.Error("seitenaufruf zählen", "fehler", err)
	}
}

// isPrefetch erkennt Vorab-Abrufe des Browsers (Sec-Purpose bzw. älter Purpose oder X-Moz).
func isPrefetch(r *http.Request) bool {
	for _, h := range []string{"Sec-Purpose", "Purpose", "X-Moz"} {
		if strings.Contains(strings.ToLower(r.Header.Get(h)), "prefetch") {
			return true
		}
	}
	return false
}

// resolve ordnet einen Pfad einer Ansicht zu (Routen aus ARCHITECTURE.md, Abschnitt 3).
func (s *Site) resolve(r *http.Request, parts []string) (int, Meta, error) {
	ctx := r.Context()
	if len(parts) == 1 && parts[0] == "" {
		// "/" leitet das Frontend auf die gespeicherte Sprache um. Kanonisch ist die deutsche Startseite.
		return http.StatusOK, s.homeMeta(service.DE), nil
	}
	lang, ok := service.ParseLang(parts[0])
	if !ok {
		return http.StatusNotFound, s.notFoundMeta(service.DE), nil
	}
	rest := parts[1:]
	switch {
	case len(rest) == 0:
		return http.StatusOK, s.homeMeta(lang), nil
	case len(rest) == 1 && rest[0] == "blog":
		return http.StatusOK, s.staticMeta(lang, "blog", "/blog"), nil
	case len(rest) == 1 && rest[0] == "profil":
		return http.StatusOK, s.staticMeta(lang, "profile", "/profil"), nil
	case len(rest) == 1 && rest[0] == "ki-einsatzfelder":
		return http.StatusOK, s.staticMeta(lang, "aiUses", "/ki-einsatzfelder"), nil
	case len(rest) == 1 && rest[0] == "ki-verstehen":
		// Ohne englische Übersetzung bleibt der deutsche Inhalt kanonisch.
		m := s.staticMeta(service.DE, "understandAi", "/ki-verstehen")
		m.Alternates = s.alternates([]service.Lang{service.DE}, "/ki-verstehen")
		return http.StatusOK, m, nil
	case len(rest) == 1 && rest[0] == "kontakt": // Anforderung #4
		return http.StatusOK, s.staticMeta(lang, "contact", "/kontakt"), nil
	case len(rest) == 1 && rest[0] == "impressum":
		return http.StatusOK, s.staticMeta(lang, "imprint", "/impressum"), nil
	case len(rest) == 1 && rest[0] == "datenschutz":
		return http.StatusOK, s.staticMeta(lang, "privacy", "/datenschutz"), nil
	case len(rest) == 2 && rest[0] == "themenartikel":
		id, err := strconv.ParseInt(rest[1], 10, 64)
		if err != nil || id <= 0 {
			return http.StatusNotFound, s.notFoundMeta(lang), nil
		}
		article, err := s.svc.Article(ctx, id, lang)
		if errors.Is(err, service.ErrNotFound) {
			return http.StatusNotFound, s.notFoundMeta(lang), nil
		}
		if err != nil {
			return 0, Meta{}, err
		}
		m := Meta{Lang: service.Lang(article.Lang),
			Title: tabTitle(article.Content.Title), SocialTitle: socialTitle(article.Content.Title),
			Description: excerpt(article.Content.Subtitle, 160), OGType: "article",
			Canonical: s.url(service.Lang(article.Lang), "/themenartikel/"+strconv.FormatInt(id, 10))}
		return http.StatusOK, s.describe(m, s.webPage(m, article.Content.Title)), nil
	case len(rest) == 2 && rest[0] == "blog":
		post, err := s.svc.Post(ctx, rest[1], lang)
		if errors.Is(err, service.ErrNotFound) {
			return http.StatusNotFound, s.notFoundMeta(lang), nil
		}
		if err != nil {
			return 0, Meta{}, err
		}
		return http.StatusOK, s.postMeta(post), nil
	case len(rest) == 2 && rest[0] == "themen":
		topic, err := s.svc.Topic(ctx, rest[1], lang)
		if errors.Is(err, service.ErrNotFound) {
			return http.StatusNotFound, s.notFoundMeta(lang), nil
		}
		if err != nil {
			return 0, Meta{}, err
		}
		return http.StatusOK, s.topicMeta(topic), nil
	case len(rest) == 3 && rest[0] == "themen" && rest[1] == audit.TopicSlug && rest[2] == audit.ResultSlug:
		// Gesamtauswertung der Selbsteinschätzung: zeigt nur die Auswahl im Browser, daher nicht indexieren.
		m := s.staticBase(lang, "readinessResult", dimensionPath(audit.ResultSlug))
		m.NoIndex = true
		return http.StatusOK, m, nil
	case len(rest) == 3 && rest[0] == "themen" && rest[1] == audit.TopicSlug:
		// Dimensionsseite des KI-Audits (Anforderung 9)
		d, err := s.audit.Dimension(rest[2], lang)
		if errors.Is(err, service.ErrNotFound) {
			return http.StatusNotFound, s.notFoundMeta(lang), nil
		}
		if err != nil {
			return 0, Meta{}, err
		}
		return http.StatusOK, s.dimensionMeta(d), nil
	}
	return http.StatusNotFound, s.notFoundMeta(lang), nil
}

func dimensionPath(slug string) string { return "/themen/" + audit.TopicSlug + "/" + slug }

func (s *Site) dimensionMeta(d audit.Dimension) Meta {
	suffix := dimensionPath(d.Slug)
	m := Meta{
		Lang: d.Lang, Title: tabTitle(d.Title), SocialTitle: socialTitle(d.Title),
		Description: excerpt(d.Summary+" "+strings.Join(d.Intro, " "), 160),
		OGType:      "website", Canonical: s.url(d.Lang, suffix), Alternates: s.alternates(d.Translations, suffix),
	}
	return s.describe(m, s.webPage(m, d.Title))
}

func (s *Site) url(lang service.Lang, suffix string) string {
	return s.baseURL + "/" + string(lang) + suffix
}

// alternates liefert hreflang-Verweise für alle vorhandenen Sprachen und x-default (Deutsch).
func (s *Site) alternates(langs []service.Lang, suffix string) []Alternate {
	out := make([]Alternate, 0, len(langs)+1)
	for _, l := range langs {
		out = append(out, Alternate{Hreflang: string(l), Href: s.url(l, suffix)})
	}
	def := service.DE
	if len(langs) > 0 && !slices.Contains(langs, service.DE) {
		def = langs[0]
	}
	return append(out, Alternate{Hreflang: "x-default", Href: s.url(def, suffix)})
}

func (s *Site) homeMeta(lang service.Lang) Meta {
	m := Meta{
		// Die Startseite hat keinen Seitennamen: Im Tab steht nur der Websitename (REQ-108-AC2).
		Lang: lang, Title: tabTitle(""), SocialTitle: socialTitle(text(lang, "home.title")),
		Description: text(lang, "home.desc"), OGType: "website",
		Canonical: s.url(lang, ""), Alternates: s.alternates(service.Langs, ""),
	}
	return s.describe(m, s.webSite(lang))
}

// staticMeta liefert die Angaben einer indexierbaren Seite ohne Datenbankinhalt samt strukturierten Daten.
func (s *Site) staticMeta(lang service.Lang, key, suffix string) Meta {
	m := s.staticBase(lang, key, suffix)
	if key == "profile" {
		return s.describe(m, s.profilePage(m, pageName(lang, key)))
	}
	return s.describe(m, s.webPage(m, pageName(lang, key)))
}

// staticBase liefert die Angaben ohne strukturierte Daten, etwa für nicht indexierbare Seiten.
func (s *Site) staticBase(lang service.Lang, key, suffix string) Meta {
	return Meta{
		Lang: lang, Title: tabTitle(pageName(lang, key)), SocialTitle: socialTitle(text(lang, key+".title")),
		Description: text(lang, key+".desc"), OGType: "website",
		Canonical: s.url(lang, suffix), Alternates: s.alternates(service.Langs, suffix),
	}
}

// topicMeta beschreibt eine Themenseite. Sprache und Adressen folgen der gelieferten Fassung (t.Lang), nicht
// der aufgerufenen Sprache.
func (s *Site) topicMeta(t service.TopicDetail) Meta {
	suffix := "/themen/" + t.Slug
	m := Meta{
		// Fehlt die Übersetzung, ist die vorhandene Fassung kanonisch.
		Lang: t.Lang, Title: tabTitle(t.Title), SocialTitle: socialTitle(t.Title),
		Description: excerpt(t.Intro, 160), OGType: "website",
		Canonical: s.url(t.Lang, suffix), Alternates: s.alternates(t.Translations, suffix),
	}
	return s.describe(m, s.webPage(m, t.Title))
}

// postMeta beschreibt eine Beitragsseite. Sprache und Adressen folgen der gelieferten Fassung (p.Lang), nicht
// der aufgerufenen Sprache.
func (s *Site) postMeta(p service.Post) Meta {
	suffix := "/blog/" + p.Slug
	m := Meta{
		Lang: p.Lang, Title: tabTitle(p.Title), SocialTitle: socialTitle(p.Title),
		Description: excerpt(p.Summary, 160), OGType: "article",
		Canonical: s.url(p.Lang, suffix), Alternates: s.alternates(p.Translations, suffix),
		PublishedTime: timestamp(p.PublishedAt), ModifiedTime: timestamp(p.UpdatedAt),
	}
	image := s.defaultImage()
	if p.Cover != nil {
		// Das Titelbild des Beitrags hat Vorrang vor dem Standard-Vorschaubild (REQ-124-AC6).
		m.OGImage = s.baseURL + p.Cover.OGImage
		image = m.OGImage
	}
	return s.describe(m, s.blogPosting(m, p, image))
}

func (s *Site) notFoundMeta(lang service.Lang) Meta {
	return Meta{
		Lang: lang, Title: tabTitle(text(lang, "notFound.title")), SocialTitle: socialTitle(text(lang, "notFound.title")),
		Description: text(lang, "notFound.desc"), OGType: "website", NoIndex: true,
	}
}

func (s *Site) robots(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	_, _ = w.Write([]byte("User-agent: *\nDisallow: /redaktion\nDisallow: /api\n\nSitemap: " + s.baseURL + "/sitemap.xml\n"))
}
