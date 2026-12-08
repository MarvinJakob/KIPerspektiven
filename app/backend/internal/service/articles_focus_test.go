package service

import (
	"context"
	"database/sql"
	"reflect"
	"testing"
	"time"

	"ki-web/backend/internal/api"
	"ki-web/backend/internal/store"
)

// Unit-Tests zu Ticket #164 („Aktuell im Fokus“: neueste Erstveröffentlichung zuerst, Artikel-Topic je
// Sprachfassung) gegen eine echte SQLite-Datenbank. Sollwerte stammen aus den Akzeptanzkriterien REQ-164 und der
// Spezifikation im Ticket, nicht aus dem Code.

// focusEntry ist ein Eintrag der öffentlichen Liste, reduziert auf die Zusagen aus #164.
type focusEntry struct {
	id        int64
	topicSlug string
	topic     string
}

func focusList(t *testing.T, p *Public, lang Lang) []focusEntry {
	t.Helper()
	out, err := p.Articles(context.Background(), lang)
	if err != nil {
		t.Fatalf("öffentliche Artikelliste (%s): %v", lang, err)
	}
	list := make([]focusEntry, 0, len(out.Items))
	for _, item := range out.Items {
		list = append(list, focusEntry{item.Id, item.TopicSlug, item.Topic})
	}
	return list
}

func focusIDs(list []focusEntry) []int64 {
	ids := make([]int64, 0, len(list))
	for _, entry := range list {
		ids = append(ids, entry.id)
	}
	return ids
}

func TestREQ164AC1NeuesteErstveroeffentlichungZuerst(t *testing.T) {
	ctx := context.Background()
	e, p, clock, _, admin := newArticleTest(t)
	start := clock.t
	at := func(hours int) { clock.t = start.Add(time.Duration(hours) * time.Hour) }
	save := func(id *int64, status api.PostStatus, title string) int64 {
		t.Helper()
		a, err := e.SaveArticle(ctx, id, admin.ID, api.ArticleInput{Status: status, De: api.ArticleText{Title: title}})
		if err != nil {
			t.Fatalf("Artikel %q als %s speichern: %v", title, status, err)
		}
		return a.Id
	}
	// Die beiden bestehenden Themeneinträge: laut Spezifikation am 06.11.2026 (Softwareentwicklung) und am
	// 17.11.2026 (Vibe Coding) erstmals veröffentlicht, also vor allen Artikeln dieses Tests (Uhr: 24.11.2026).
	if err := e.ImportTopicArticles(ctx); err != nil {
		t.Fatalf("Themenartikel anlegen: %v", err)
	}
	topicID := func(slug string) int64 {
		t.Helper()
		id, err := e.q.GetPublishedTopicArticleID(ctx, sql.NullString{String: slug, Valid: true})
		if err != nil {
			t.Fatalf("Artikel der Themenadresse %s: %v", slug, err)
		}
		return id
	}
	software, vibe := topicID("softwareentwicklung"), topicID("vibe-coding")

	check := func(step string, want ...int64) {
		t.Helper()
		for _, lang := range []Lang{DE, EN} {
			if got := focusIDs(focusList(t, p, lang)); !reflect.DeepEqual(got, want) {
				t.Errorf("REQ-164-AC1 (%s) %s: Reihenfolge %v, erwartet %v", lang, step, got, want)
			}
		}
	}

	at(0)
	older := save(nil, "draft", "Älterer Entwurf")
	check("nur die beiden Themeneinträge, der später veröffentlichte zuerst", vibe, software)
	at(1)
	first := save(nil, "published", "Erste Veröffentlichung")
	at(2)
	second := save(nil, "published", "Zweite Veröffentlichung")
	check("neuere Veröffentlichung über älterer, Themeneinträge je einmal darunter", second, first, vibe, software)

	at(3)
	save(&older, "published", "Älterer Entwurf")
	check("neu veröffentlichter Artikel ganz oben, obwohl sein Entwurf älter ist", older, second, first, vibe, software)

	at(4)
	save(&first, "published", "Erste Veröffentlichung, überarbeitet")
	check("Bearbeiten eines veröffentlichten Artikels ändert seine Position nicht", older, second, first, vibe, software)

	// Spezifikation, Präzisierung 1: Zurücknehmen und erneutes Veröffentlichen behält die Erstveröffentlichung.
	at(5)
	save(&second, "draft", "Zweite Veröffentlichung")
	check("zurückgenommener Artikel erscheint nicht", older, first, vibe, software)
	at(6)
	save(&second, "published", "Zweite Veröffentlichung")
	check("erneut veröffentlichter Artikel steht wieder an seiner ersten Position", older, second, first, vibe, software)

	// Spezifikation, Präzisierung 1: Bei gleichem Zeitpunkt steht der später angelegte Artikel weiter oben.
	at(7)
	sameA := save(nil, "published", "Gleichzeitig A")
	sameB := save(nil, "published", "Gleichzeitig B")
	check("gleicher Zeitpunkt: später angelegt zuerst", sameB, sameA, older, second, first, vibe, software)

	// Die Themeneinträge tragen ihre Themenadresse, alle übrigen keine.
	for _, entry := range focusList(t, p, DE) {
		want := map[int64]string{software: "softwareentwicklung", vibe: "vibe-coding"}[entry.id]
		if entry.topicSlug != want {
			t.Errorf("REQ-164-AC1: Artikel %d mit Themenadresse %q, erwartet %q", entry.id, entry.topicSlug, want)
		}
	}
}

func TestREQ164AC3AC4TopicJeSprachfassung(t *testing.T) {
	ctx := context.Background()
	e, p, _, _, admin := newArticleTest(t)
	de := api.ArticleText{Title: "Artikeltitel", Subtitle: "Untertitel", Topic: "  Testen "}
	en := api.ArticleText{Title: "Article title", Subtitle: "Subtitle", Topic: "Testing"}
	saved, err := e.SaveArticle(ctx, nil, admin.ID, api.ArticleInput{Status: "published", De: de, En: &en})
	if err != nil {
		t.Fatalf("REQ-164-AC3: Artikel mit Topic anlegen: %v", err)
	}
	onlyDe, err := e.SaveArticle(ctx, nil, admin.ID, api.ArticleInput{Status: "published", De: api.ArticleText{Title: "Nur deutsch", Topic: "Betrieb"}})
	if err != nil {
		t.Fatalf("Artikel ohne englische Fassung anlegen: %v", err)
	}
	// So lagen Artikel vor #164 in der Datenbank: ohne das Feld.
	legacy, err := e.q.InsertArticle(ctx, store.InsertArticleParams{AuthorID: admin.ID, Status: "published",
		De: `{"title":"Bestand","subtitle":"Bestand-Untertitel","blocks":[]}`, Updated: "2026-11-01"})
	if err != nil {
		t.Fatalf("Bestandsartikel anlegen: %v", err)
	}
	reopen := func() api.EditorArticle {
		t.Helper()
		a, err := e.Article(ctx, saved.Id)
		if err != nil || a.En == nil {
			t.Fatalf("REQ-164-AC3: Artikel erneut öffnen: %v (englische Fassung vorhanden: %v)", err, a.En != nil)
		}
		return a
	}
	topics := func(lang Lang) map[int64]string {
		t.Helper()
		got := map[int64]string{}
		for _, entry := range focusList(t, p, lang) {
			got[entry.id] = entry.topic
		}
		return got
	}
	expect := func(step string, lang Lang, want map[int64]string) {
		t.Helper()
		if got := topics(lang); !reflect.DeepEqual(got, want) {
			t.Errorf("%s (%s): Topics %v, erwartet %v", step, lang, got, want)
		}
	}

	// Eingeben: gespeichert ohne Rand, je Sprachfassung; Titel und Untertitel bleiben eigene Felder.
	a := reopen()
	if a.De.Topic != "Testen" || a.En.Topic != "Testing" {
		t.Errorf("REQ-164-AC3: Topic de %q, en %q; erwartet „Testen“ und „Testing“", a.De.Topic, a.En.Topic)
	}
	if a.De.Title != "Artikeltitel" || a.De.Subtitle != "Untertitel" || a.En.Title != "Article title" || a.En.Subtitle != "Subtitle" {
		t.Errorf("REQ-164-AC3: Titel und Untertitel müssen neben dem Topic unverändert bleiben, erhalten %+v / %+v", a.De, *a.En)
	}
	// REQ-164-AC4: Ein Artikel ohne Topic bleibt in der Liste, sein Topic ist leer.
	expect("REQ-164-AC3 nach dem Anlegen", DE, map[int64]string{saved.Id: "Testen", onlyDe.Id: "Betrieb", legacy: ""})
	// Ohne englische Fassung gilt die deutsche, auch für das Topic (Spezifikation, Präzisierung 5).
	expect("REQ-164-AC3 nach dem Anlegen", EN, map[int64]string{saved.Id: "Testing", onlyDe.Id: "Betrieb", legacy: ""})

	// Ändern: nur die bearbeitete Fassung.
	changed := a.De
	changed.Topic = "Qualität"
	if _, err := e.SaveArticle(ctx, &saved.Id, admin.ID, api.ArticleInput{Status: "published", De: changed, En: a.En}); err != nil {
		t.Fatalf("REQ-164-AC3: Topic ändern: %v", err)
	}
	if a = reopen(); a.De.Topic != "Qualität" || a.En.Topic != "Testing" {
		t.Errorf("REQ-164-AC3 nach dem Ändern: Topic de %q, en %q; erwartet „Qualität“ und „Testing“", a.De.Topic, a.En.Topic)
	}
	expect("REQ-164-AC3 nach dem Ändern", DE, map[int64]string{saved.Id: "Qualität", onlyDe.Id: "Betrieb", legacy: ""})

	// Löschen: Reiner Leerraum ergibt ein leeres Feld. Die englische Fassung zeigt dann kein Topic, auch nicht das deutsche.
	cleared := *a.En
	cleared.Topic = "   "
	if _, err := e.SaveArticle(ctx, &saved.Id, admin.ID, api.ArticleInput{Status: "published", De: a.De, En: &cleared}); err != nil {
		t.Fatalf("REQ-164-AC3: Topic löschen: %v", err)
	}
	if a = reopen(); a.De.Topic != "Qualität" || a.En.Topic != "" {
		t.Errorf("REQ-164-AC3 nach dem Löschen: Topic de %q, en %q; erwartet „Qualität“ und leer", a.De.Topic, a.En.Topic)
	}
	expect("REQ-164-AC4 nach dem Löschen", EN, map[int64]string{saved.Id: "", onlyDe.Id: "Betrieb", legacy: ""})
	expect("REQ-164-AC4 nach dem Löschen", DE, map[int64]string{saved.Id: "Qualität", onlyDe.Id: "Betrieb", legacy: ""})
}

func TestREQ164AC5BestandErhaeltTopicsUndErstveroeffentlichung(t *testing.T) {
	ctx := context.Background()
	e, p, clock, _, admin := newArticleTest(t)
	// Stand vor #164: Artikel ohne Topic und ohne gespeicherte Erstveröffentlichung; die beiden Artikel der
	// Themenadressen sind bereits überführt (#136).
	legacy := func(status, slug, de, en string) int64 {
		t.Helper()
		id, err := e.q.InsertArticle(ctx, store.InsertArticleParams{AuthorID: admin.ID, Status: status, De: de,
			En: sql.NullString{String: en, Valid: en != ""}, Updated: "2026-11-16", TopicSlug: sql.NullString{String: slug, Valid: slug != ""}})
		if err != nil {
			t.Fatalf("Bestandsartikel anlegen: %v", err)
		}
		return id
	}
	software := legacy("published", "softwareentwicklung", `{"title":"KI in der Softwareentwicklung","blocks":[]}`, `{"title":"AI in Software Development","blocks":[]}`)
	vibe := legacy("published", "vibe-coding", `{"title":"Vibe Coding","blocks":[]}`, `{"title":"Vibe Coding","blocks":[]}`)
	plainA := legacy("published", "", `{"title":"Bestand A","blocks":[]}`, "")
	plainB := legacy("published", "", `{"title":"Bestand B","blocks":[]}`, "")
	draft := legacy("draft", "", `{"title":"Bestandsentwurf","blocks":[]}`, "")
	for _, key := range []string{"softwareentwicklung", "vibe-coding", "fidelity-tests"} {
		if err := e.q.MarkArticleImported(ctx, store.MarkArticleImportedParams{TopicSlug: key, ImportedAt: "2026-11-24T10:00:00Z"}); err != nil {
			t.Fatalf("Überführung vormerken: %v", err)
		}
	}

	// Einführung des Feldes beim Start der neuen Version.
	clock.t = time.Date(2026, 12, 8, 15, 0, 0, 0, time.UTC)
	if err := e.ImportTopicArticles(ctx); err != nil {
		t.Fatalf("REQ-164-AC5: Übernahme beim Start: %v", err)
	}

	wantTopics := map[int64][2]string{software: {"Softwareentwicklung", "Software Development"}, vibe: {"Vibe Coding", "Vibe Coding"}}
	for id, want := range wantTopics {
		a, err := e.Article(ctx, id)
		if err != nil || a.En == nil {
			t.Fatalf("REQ-164-AC5: Artikel %d im Editor öffnen: %v", id, err)
		}
		if a.De.Topic != want[0] || a.En.Topic != want[1] {
			t.Errorf("REQ-164-AC5: Artikel %d im Editor mit Topic de %q, en %q; erwartet %q und %q", id, a.De.Topic, a.En.Topic, want[0], want[1])
		}
		if a.Updated != "2026-11-16" {
			t.Errorf("REQ-164-AC5: Stand von Artikel %d nach der Übernahme %q, erwartet unverändert 2026-11-16", id, a.Updated)
		}
	}
	// Öffentlich sichtbar in beiden Sprachen. Reihenfolge laut Spezifikation: Artikel ohne belegbares Datum gelten
	// als bei der Einführung veröffentlicht (später angelegt zuerst), danach Vibe Coding (17.11.), dann
	// Softwareentwicklung (06.11.). Der Bestandsentwurf erscheint nicht.
	wantDE := []focusEntry{{plainB, "", ""}, {plainA, "", ""}, {vibe, "vibe-coding", "Vibe Coding"}, {software, "softwareentwicklung", "Softwareentwicklung"}}
	wantEN := []focusEntry{{plainB, "", ""}, {plainA, "", ""}, {vibe, "vibe-coding", "Vibe Coding"}, {software, "softwareentwicklung", "Software Development"}}
	if got := focusList(t, p, DE); !reflect.DeepEqual(got, wantDE) {
		t.Errorf("REQ-164-AC5 (de): Liste %+v, erwartet %+v", got, wantDE)
	}
	if got := focusList(t, p, EN); !reflect.DeepEqual(got, wantEN) {
		t.Errorf("REQ-164-AC5 (en): Liste %+v, erwartet %+v", got, wantEN)
	}

	// Anschließend editierbar: Ein geleertes Topic bleibt nach dem nächsten Start leer.
	a, err := e.Article(ctx, vibe)
	if err != nil {
		t.Fatalf("Artikel öffnen: %v", err)
	}
	a.De.Topic = ""
	if _, err := e.SaveArticle(ctx, &vibe, admin.ID, api.ArticleInput{Status: "published", De: a.De, En: a.En}); err != nil {
		t.Fatalf("REQ-164-AC5: Topic leeren: %v", err)
	}
	clock.t = clock.t.Add(24 * time.Hour)
	if err := e.ImportTopicArticles(ctx); err != nil {
		t.Fatalf("zweiter Start: %v", err)
	}
	if got := focusList(t, p, DE); !reflect.DeepEqual(got, []focusEntry{wantDE[0], wantDE[1], {vibe, "vibe-coding", ""}, wantDE[3]}) {
		t.Errorf("REQ-164-AC5: nach dem Leeren und einem weiteren Start Liste %+v; erwartet dieselbe Reihenfolge und Vibe Coding ohne Topic", got)
	}

	// Der Bestandsentwurf hat keine Erstveröffentlichung; mit seiner Veröffentlichung steht er ganz oben.
	if _, err := e.SaveArticle(ctx, &draft, admin.ID, api.ArticleInput{Status: "published", De: api.ArticleText{Title: "Bestandsentwurf"}}); err != nil {
		t.Fatalf("Bestandsentwurf veröffentlichen: %v", err)
	}
	if got, want := focusIDs(focusList(t, p, DE)), []int64{draft, plainB, plainA, vibe, software}; !reflect.DeepEqual(got, want) {
		t.Errorf("REQ-164-AC1: nach Veröffentlichung des Bestandsentwurfs Reihenfolge %v, erwartet %v", got, want)
	}
}
