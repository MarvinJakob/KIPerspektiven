package service

import (
	"context"
	"database/sql"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf16"

	"ki-web/backend/internal/api"
	"ki-web/backend/internal/media"
	"ki-web/backend/internal/store"
)

// Artikelbilder: hochgeladene Bilder der Medienablage oder die Originalgrafiken der überführten Artikel (#136).
var articleImageURL = regexp.MustCompile(`^/(media/[0-9a-f]{32}-960\.(jpg|png)|artikelbild-[a-z0-9-]+\.png)$`)
var articleAnchor = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)

// validHref lässt nur https, http, mailto und Pfade der eigenen Webseite zu (REQ-136-AC9).
func validHref(href string) bool {
	if href == "" || strings.ContainsAny(href, " \t\r\n") {
		return false
	}
	lower := strings.ToLower(href)
	for _, scheme := range []string{"https://", "http://", "mailto:"} {
		if strings.HasPrefix(lower, scheme) {
			return len(href) > len(scheme)
		}
	}
	return strings.HasPrefix(href, "/") && !strings.HasPrefix(href, "//")
}

// validateSpans prüft Formatierungsbereiche: aufsteigend, ohne Überlappung, innerhalb des Texts (UTF-16).
func validateSpans(text string, spans []api.ArticleSpan) error {
	length, last := len(utf16.Encode([]rune(text))), 0
	for _, span := range spans {
		if span.Start < last || span.End <= span.Start || span.End > length {
			return invalid("Eine Formatierung liegt außerhalb ihres Texts. Bitte den Artikel neu laden und erneut speichern.")
		}
		if span.Href != "" && !validHref(span.Href) {
			return invalid("Ein Link hat ein unzulässiges Ziel. Erlaubt sind https://, http://, mailto: und Pfade der Webseite, die mit / beginnen.")
		}
		last = span.End
	}
	return nil
}

func validateArticleText(content api.ArticleText) error {
	if strings.TrimSpace(content.Title) == "" {
		return invalid("Bitte einen Titel eingeben.")
	}
	switch content.Layout {
	case "", "column", "wide", "magazine":
	default:
		return invalid("Unbekanntes Layout.")
	}
	return validateBlocks(content.Blocks, false)
}

func validateBlocks(blocks []api.ArticleBlock, nested bool) error {
	for i, block := range blocks {
		if block.Anchor != "" && !articleAnchor.MatchString(block.Anchor) {
			return invalid("Ein Sprungziel darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten.")
		}
		formatted := false
		switch block.Kind {
		case "paragraph", "lead", "info", "quote", "example":
			formatted = true
			fallthrough
		case "h1", "h2", "h3", "statement", "quoteheading":
			if strings.TrimSpace(block.Text) == "" {
				return invalid("Bitte Text für Baustein %d eingeben.", i+1)
			}
		case "image":
			if !articleImageURL.MatchString(block.Src) {
				return invalid("Bitte in Baustein %d ein Bild hochladen.", i+1)
			}
			if strings.TrimSpace(block.Alt) == "" {
				return invalid("Bitte einen Alternativtext für Bild %d eingeben.", i+1)
			}
		case "ordered", "unordered":
			if len(block.Items) == 0 {
				return invalid("Bitte einen Listeneintrag hinzufügen.")
			}
			for _, item := range block.Items {
				if strings.TrimSpace(item.Title) == "" {
					return invalid("Jeder Listeneintrag braucht einen Titel.")
				}
				if err := validateSpans(item.Title, item.Spans); err != nil {
					return err
				}
				if err := validateSpans(item.Description, item.DescriptionSpans); err != nil {
					return err
				}
			}
		case "section", "conclusion":
			if nested {
				return invalid("Abschnitte und Fazit-Boxen können nicht ineinander liegen.")
			}
			if strings.TrimSpace(block.Text) == "" {
				return invalid("Bitte eine Überschrift für Baustein %d eingeben.", i+1)
			}
			if err := validateBlocks(block.Blocks, true); err != nil {
				return err
			}
		case "outline":
			if nested {
				return invalid("Die Abschnittsübersicht steht außerhalb der Abschnitte.")
			}
		case "related", "cta":
			if strings.TrimSpace(block.Text) == "" || (block.Kind == "cta" && strings.TrimSpace(block.Label) == "") {
				return invalid("Bitte Text für Baustein %d eingeben.", i+1)
			}
			if !validHref(block.Href) {
				return invalid("Bitte für Baustein %d ein Ziel angeben: https://, http://, mailto: oder einen Pfad der Webseite, der mit / beginnt.", i+1)
			}
		default:
			return invalid("Unbekannter Artikelbaustein.")
		}
		if block.Size != "" && (block.Kind != "image" || !block.Size.Valid()) {
			return invalid("Die Größe in Baustein %d ist unbekannt. Eine Grafik erscheint in voller Breite oder klein.", i+1)
		}
		if len(block.Spans) > 0 && !formatted {
			return invalid("In Baustein %d ist keine Formatierung möglich.", i+1)
		}
		if err := validateSpans(block.Text, block.Spans); err != nil {
			return err
		}
	}
	return nil
}

func encodeArticleText(text api.ArticleText) (string, error) {
	if err := validateArticleText(text); err != nil {
		return "", err
	}
	return marshalArticleText(text)
}

// marshalArticleText liefert die gespeicherte Form einer Fassung ohne Prüfung: Titel, Untertitel, Topic,
// Abstract-Titel und Abstract ohne Rand. Ein Abstract-Feld oder Topic aus reinem Leerraum ist damit leer
// (REQ-162-AC3, REQ-164-AC4).
func marshalArticleText(text api.ArticleText) (string, error) {
	text.Title = strings.TrimSpace(text.Title)
	text.Subtitle = strings.TrimSpace(text.Subtitle)
	text.Topic = strings.TrimSpace(text.Topic)
	text.AbstractTitle = strings.TrimSpace(text.AbstractTitle)
	text.Abstract = strings.TrimSpace(text.Abstract)
	if text.Blocks == nil {
		text.Blocks = []api.ArticleBlock{}
	}
	b, err := json.Marshal(text)
	return string(b), err
}

// SaveArticle legt einen Themenartikel an (id nil) oder speichert ihn. Beide Fassungen werden geprüft; die
// englische ist optional. Autor ist input.AuthorId, sonst beim Anlegen actor und beim Speichern der bisherige
// Autor; ein neu gesetzter Autor muss aktiv sein und Beiträge bearbeiten dürfen. Der Stand (Updated) ist das
// Datum der letzten inhaltlichen Änderung in deutscher Ortszeit: Er bleibt bei unverändertem Inhalt erhalten,
// auch bei einem Statuswechsel (REQ-136-AC5, REQ-136-AC15). Die Erstveröffentlichung entsteht beim ersten Speichern
// als veröffentlicht und bleibt danach bestehen (REQ-164-AC1). Ein unbekannter Artikel ergibt ErrNotFound.
func (e *Editorial) SaveArticle(ctx context.Context, id *int64, actor int64, input api.ArticleInput) (api.EditorArticle, error) {
	var result api.EditorArticle
	if !input.Status.Valid() {
		return result, invalid("Unbekannter Veröffentlichungsstatus.")
	}
	de, err := encodeArticleText(input.De)
	if err != nil {
		return result, err
	}
	var en sql.NullString
	if input.En != nil {
		value, err := encodeArticleText(*input.En)
		if err != nil {
			return result, invalid("Englische Fassung: %s", err)
		}
		en = sql.NullString{String: value, Valid: true}
	}
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return result, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	var currentAuthor, articleID int64
	// Stand (REQ-136-AC15): Datum der letzten inhaltlichen Änderung in deutscher Ortszeit.
	updated := e.now().In(articleZone).Format(time.DateOnly)
	if id != nil {
		current, err := q.GetEditorArticle(ctx, *id)
		if err != nil {
			return result, articleError(err)
		}
		currentAuthor, articleID = current.AuthorID, *id
		actor = currentAuthor
		if current.De == de && current.En == en {
			updated = current.Updated
		}
	}
	if input.AuthorId != nil {
		actor = *input.AuthorId
	}
	if id == nil || actor != currentAuthor {
		eligible, err := canAuthor(ctx, q, actor)
		if err != nil {
			return result, err
		}
		if !eligible {
			return result, invalid("Bitte ein aktives Konto mit Redaktionsberechtigung wählen.")
		}
	}
	// REQ-164-AC1: Zeitpunkt der ersten Veröffentlichung; ein bereits gespeicherter Wert bleibt (UpdateArticle).
	var published sql.NullString
	if input.Status == api.Published {
		published = sql.NullString{String: formatPublished(e.now()), Valid: true}
	}
	if id == nil {
		articleID, err = q.InsertArticle(ctx, store.InsertArticleParams{AuthorID: actor, Status: string(input.Status), De: de, En: en, Updated: updated, FirstPublishedAt: published})
	} else {
		err = q.UpdateArticle(ctx, store.UpdateArticleParams{ID: articleID, AuthorID: actor, Status: string(input.Status), De: de, En: en, Updated: updated, FirstPublishedAt: published})
	}
	if err != nil {
		return result, err
	}
	result, err = loadArticle(ctx, q, articleID)
	if err != nil {
		return result, err
	}
	return result, tx.Commit()
}

// publishedLayout ist die gespeicherte Form der Erstveröffentlichung: UTC mit fester Länge, damit die Reihenfolge
// der Texte der zeitlichen Reihenfolge entspricht, auch innerhalb einer Sekunde.
const publishedLayout = "2006-01-02T15:04:05.000Z"

func formatPublished(t time.Time) string { return t.UTC().Format(publishedLayout) }

func articleError(err error) error {
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	return err
}

func loadArticle(ctx context.Context, q *store.Queries, id int64) (api.EditorArticle, error) {
	row, err := q.GetEditorArticle(ctx, id)
	if err != nil {
		return api.EditorArticle{}, articleError(err)
	}
	label := row.DisplayName
	if label == "" {
		label = row.Email
	}
	out := api.EditorArticle{Id: id, AuthorId: row.AuthorID, AuthorActive: row.Active, AuthorLabel: label, Status: api.PostStatus(row.Status),
		TopicSlug: row.TopicSlug.String, Updated: row.Updated}
	if err := json.Unmarshal([]byte(row.De), &out.De); err != nil {
		return out, err
	}
	if row.En.Valid {
		err = json.Unmarshal([]byte(row.En.String), &out.En)
	}
	return out, err
}

// Article liefert einen Themenartikel mit beiden Fassungen für die Redaktion, auch als Entwurf. Gibt es ihn
// nicht, liefert es ErrNotFound.
func (e *Editorial) Article(ctx context.Context, id int64) (api.EditorArticle, error) {
	return loadArticle(ctx, e.q, id)
}

// DeleteArticle löscht einen Themenartikel endgültig. Gibt es ihn nicht, liefert es ErrNotFound.
func (e *Editorial) DeleteArticle(ctx context.Context, id int64) error {
	n, err := e.q.DeleteArticle(ctx, id)
	if err == nil && n == 0 {
		return ErrNotFound
	}
	return err
}

func articleSummaries(ctx context.Context, q store.Querier, lang Lang, editorial bool) (api.ArticleList, error) {
	rows, err := q.ListArticleSummaries(ctx, store.ListArticleSummariesParams{Lang: string(lang), Editorial: editorial})
	if err != nil {
		return api.ArticleList{}, err
	}
	out := api.ArticleList{Items: make([]api.ArticleSummary, 0, len(rows))}
	for _, row := range rows {
		// Ticket #162: Abstract-Titel und Abstract für den Teaser der Landingpage, ohne Rand auch bei Altbeständen.
		// Ticket #164: Topic der gewählten Fassung und die Themenadresse, falls der Artikel eine hat.
		item := api.ArticleSummary{Id: row.ID, Title: row.Title, Subtitle: row.Subtitle,
			AbstractTitle: strings.TrimSpace(row.AbstractTitle), Abstract: strings.TrimSpace(row.Abstract),
			Topic: strings.TrimSpace(row.Topic), TopicSlug: row.TopicSlug.String}
		if editorial {
			status := api.PostStatus(row.Status)
			item.Status = &status
		}
		out.Items = append(out.Items, item)
	}
	return out, nil
}

// Articles liefert alle Themenartikel für die Redaktion, auch Entwürfe, neueste zuerst, mit deutschem Titel
// und Status.
func (e *Editorial) Articles(ctx context.Context) (api.ArticleList, error) {
	return articleSummaries(ctx, e.q, DE, true)
}

// Articles liefert alle veröffentlichten Themenartikel, auch die mit Themenadresse, die neueste Erstveröffentlichung
// zuerst (REQ-164-AC1). Titel, Untertitel, Abstract-Titel, Abstract und Topic kommen aus der englischen Fassung,
// wenn sie gewünscht und vorhanden ist, sonst aus der deutschen (REQ-162-AC4).
func (p *Public) Articles(ctx context.Context, lang Lang) (api.ArticleList, error) {
	return articleSummaries(ctx, p.q, lang, false)
}

// Article liefert einen veröffentlichten Themenartikel in der gewünschten Sprache, ohne englische Fassung die
// deutsche. Entwürfe und unbekannte Artikel ergeben ErrNotFound.
func (p *Public) Article(ctx context.Context, id int64, lang Lang) (api.PublishedArticle, error) {
	row, err := p.q.GetPublishedArticle(ctx, id)
	if err != nil {
		return api.PublishedArticle{}, articleError(err)
	}
	author := store.GetPublicAuthorRow{DisplayName: row.DisplayName, StorageKey: row.StorageKey, MimeType: row.MimeType, Width: row.Width, Height: row.Height}
	return publishedArticle(row.De, row.En, lang, author, row.Updated)
}

// publishedArticle baut die Fassung der Artikelseite aus den gespeicherten Texten: Englisch nur, wenn die
// Fassung vorhanden ist, sonst Deutsch. Die Vorschau (Ticket #141) nutzt denselben Weg wie die Webseite.
func publishedArticle(de string, en sql.NullString, lang Lang, author store.GetPublicAuthorRow, updated string) (api.PublishedArticle, error) {
	out := api.PublishedArticle{Lang: "de", AuthorName: author.DisplayName, Updated: updated}
	if author.StorageKey.Valid {
		out.AuthorAvatar = &api.Avatar{Src: media.URL(author.StorageKey.String, author.MimeType.String, "480"), Width: int(author.Width.Int64), Height: int(author.Height.Int64)}
	}
	content := de
	if lang == EN && en.Valid {
		out.Lang, content = "en", en.String
	}
	err := json.Unmarshal([]byte(content), &out.Content)
	return out, err
}

// PreviewArticle liefert einen Bearbeitungsstand so, wie ihn die Artikelseite nach dem Speichern und
// Veröffentlichen zeigte, ohne etwas zu speichern (Ticket #141). Geprüft wird die angezeigte Fassung mit den
// Regeln des Speicherns; so stellt die Vorschau nur dar, was sich veröffentlichen lässt. Autor und Stand
// folgen SaveArticle: gewählter Autor, sonst der gespeicherte, sonst das eigene Konto; der Stand bleibt bei
// unverändertem Inhalt erhalten und ist sonst das aktuelle Datum.
func (e *Editorial) PreviewArticle(ctx context.Context, actor int64, input api.ArticlePreviewInput) (api.PublishedArticle, error) {
	var result api.PublishedArticle
	lang, ok := ParseLang(string(input.Lang))
	if !ok {
		return result, invalid("Unbekannte Sprache.")
	}
	if lang == EN && input.En != nil {
		if err := validateArticleText(*input.En); err != nil {
			return result, invalid("Englische Fassung: %s", err)
		}
	} else if err := validateArticleText(input.De); err != nil {
		return result, err
	}
	de, err := marshalArticleText(input.De)
	if err != nil {
		return result, err
	}
	var en sql.NullString
	if input.En != nil {
		value, err := marshalArticleText(*input.En)
		if err != nil {
			return result, err
		}
		en = sql.NullString{String: value, Valid: true}
	}
	updated := e.now().In(articleZone).Format(time.DateOnly)
	author, checkAuthor := actor, true
	if input.Id != nil {
		current, err := e.q.GetEditorArticle(ctx, *input.Id)
		if err != nil {
			return result, articleError(err)
		}
		author, checkAuthor = current.AuthorID, false
		if current.De == de && current.En == en {
			updated = current.Updated
		}
	}
	if input.AuthorId != nil && *input.AuthorId != author {
		author, checkAuthor = *input.AuthorId, true
	}
	if checkAuthor {
		eligible, err := canAuthor(ctx, e.q, author)
		if err != nil {
			return result, err
		}
		if !eligible {
			return result, invalid("Bitte ein aktives Konto mit Redaktionsberechtigung wählen.")
		}
	}
	profile, err := e.q.GetPublicAuthor(ctx, author)
	if err != nil {
		return result, err
	}
	return publishedArticle(de, en, lang, profile, updated)
}

// TopicArticle liefert den veröffentlichten Themenartikel einer Themenadresse (REQ-136-AC4).
func (p *Public) TopicArticle(ctx context.Context, slug string, lang Lang) (api.PublishedArticle, error) {
	id, err := p.q.GetPublishedTopicArticleID(ctx, sql.NullString{String: slug, Valid: true})
	if err != nil {
		return api.PublishedArticle{}, articleError(err)
	}
	return p.Article(ctx, id, lang)
}

// articleZone ist die Zeitzone für den Stand der Themenartikel: deutsche Ortszeit wie in der Statistik
// (StatsZone, Europe/Berlin; die Zeitzonendaten sind eingebettet, siehe statistics.go).
var articleZone = StatsZone

// topicArticles enthält die Fassungen der einmalig angelegten Artikel: die beiden Artikel, die bis Ticket #136 im
// Quellcode der Webseite lagen, und den Entwurf „Fidelity Tests“ (#147).
//
//go:embed topicarticles/*.json
var topicArticles embed.FS

// Anzeigename des Autors der einmalig angelegten Artikel.
const importedAuthor = "Marvin Jakob"

// importedArticle beschreibt einen einmalig angelegten Artikel.
type importedArticle struct {
	// key nennt die Datei in topicarticles und den Merker in article_imports (Spalte topic_slug).
	key string
	// topic: Der Artikel erscheint unter der Themenadresse /themen/<key>.
	topic   bool
	status  string
	updated string // Stand laut Textvorlage
	// published ist die belegte Erstveröffentlichung (Ticket #164): der Commit, mit dem die Themenseite auf main kam.
	published time.Time
}

var importedArticles = []importedArticle{
	{key: "softwareentwicklung", topic: true, status: "published", updated: "2026-11-16", published: time.Date(2026, 11, 6, 7, 52, 23, 0, time.UTC)},
	{key: "vibe-coding", topic: true, status: "published", updated: "2026-11-16", published: time.Date(2026, 11, 17, 22, 4, 46, 0, time.UTC)},
	// Ticket #147: Entwurf ohne Themenadresse. Die Redaktion stellt ihn fertig und veröffentlicht ihn selbst.
	{key: "fidelity-tests", status: "draft", updated: "2026-12-07"},
}

// ImportTopicArticles legt die Artikel „KI in der Softwareentwicklung“ und „Vibe Coding“ einmalig als
// veröffentlichte Themenartikel an (REQ-136-AC1) und „Fidelity Tests“ einmalig als Entwurf (REQ-147-AC1).
// Ohne Autorenkonto wartet die Anlage bis zum nächsten Start. Ein angelegter Artikel gehört der Redaktion:
// Er wird weder überschrieben noch nach dem Löschen erneut angelegt (REQ-147-AC7). Danach laufen die einmaligen
// Umstellungen des Bestands (#155, #164).
func (e *Editorial) ImportTopicArticles(ctx context.Context) error {
	// Topics der Artikel mit Themenadresse laut Textvorlage, für die einmalige Übernahme in den Bestand (#164).
	topics := map[string][2]string{}
	for _, article := range importedArticles {
		raw, err := topicArticles.ReadFile("topicarticles/" + article.key + ".json")
		if err != nil {
			return err
		}
		var texts struct{ De, En api.ArticleText }
		if err := json.Unmarshal(raw, &texts); err != nil {
			return fmt.Errorf("artikel %s lesen: %w", article.key, err)
		}
		de, err := encodeArticleText(texts.De)
		if err != nil {
			return fmt.Errorf("artikel %s (de): %w", article.key, err)
		}
		en, err := encodeArticleText(texts.En)
		if err != nil {
			return fmt.Errorf("artikel %s (en): %w", article.key, err)
		}
		if err := e.importTopicArticle(ctx, article, de, en); err != nil {
			return fmt.Errorf("artikel %s anlegen: %w", article.key, err)
		}
		if article.topic {
			topics[article.key] = [2]string{texts.De.Topic, texts.En.Topic}
		}
	}
	if err := e.shrinkFidelityGraphics(ctx); err != nil {
		return fmt.Errorf("grafiken in fidelity tests umstellen: %w", err)
	}
	if err := e.adoptFocusFields(ctx, topics); err != nil {
		return fmt.Errorf("topics und erstveröffentlichung übernehmen: %w", err)
	}
	return nil
}

// focusFieldsAdopted ist der Merker der einmaligen Übernahme in article_imports (Spalte topic_slug).
const focusFieldsAdopted = "aktuell-im-fokus-topics"

// adoptFocusFields ergänzt einmalig den Bestand aus der Zeit vor Ticket #164. Die Artikel der Themenadressen
// erhalten in beiden Fassungen das Topic, das die Startseite bisher fest zeigte (REQ-164-AC5), und ihre belegte
// Erstveröffentlichung. Jeder weitere bereits veröffentlichte Artikel gilt als zum Zeitpunkt der Übernahme
// erstmals veröffentlicht; untereinander bleibt damit die bisherige Reihenfolge (später angelegt zuerst). Entwürfe
// ohne Beleg erhalten ihre Erstveröffentlichung mit der nächsten Veröffentlichung. Der Stand der Artikel bleibt.
// Danach gehören die Felder der Redaktion: Die Übernahme läuft nur einmal.
func (e *Editorial) adoptFocusFields(ctx context.Context, topics map[string][2]string) error {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	if done, err := q.ArticleImported(ctx, focusFieldsAdopted); err != nil || done > 0 {
		return err
	}
	articles, err := q.ListArticlesForAdoption(ctx)
	if err != nil {
		return err
	}
	evidence := map[string]time.Time{}
	for _, article := range importedArticles {
		if !article.published.IsZero() {
			evidence[article.key] = article.published
		}
	}
	now := e.now()
	for _, article := range articles {
		slug := article.TopicSlug.String
		if topic, ok := topics[slug]; ok && article.TopicSlug.Valid {
			de, changedDe, err := withTopic(article.De, topic[0])
			if err != nil {
				return fmt.Errorf("artikel %d (de): %w", article.ID, err)
			}
			en, changedEn := article.En, false
			if en.Valid {
				if en.String, changedEn, err = withTopic(en.String, topic[1]); err != nil {
					return fmt.Errorf("artikel %d (en): %w", article.ID, err)
				}
			}
			if changedDe || changedEn {
				if err := q.UpdateArticleTexts(ctx, store.UpdateArticleTextsParams{De: de, En: en, ID: article.ID}); err != nil {
					return err
				}
			}
		}
		if article.FirstPublishedAt.Valid {
			continue
		}
		published, known := evidence[slug]
		if !known || !article.TopicSlug.Valid {
			if article.Status != string(api.Published) {
				continue
			}
			published = now
		}
		if err := q.SetArticleFirstPublished(ctx, store.SetArticleFirstPublishedParams{
			FirstPublishedAt: sql.NullString{String: formatPublished(published), Valid: true}, ID: article.ID}); err != nil {
			return err
		}
	}
	if err := q.MarkArticleImported(ctx, store.MarkArticleImportedParams{TopicSlug: focusFieldsAdopted, ImportedAt: formatTime(now)}); err != nil {
		return err
	}
	return tx.Commit()
}

// withTopic setzt in einer gespeicherten Fassung das Topic, sofern sie noch keines hat.
func withTopic(raw, topic string) (string, bool, error) {
	var text api.ArticleText
	if err := json.Unmarshal([]byte(raw), &text); err != nil {
		return "", false, err
	}
	if topic == "" || strings.TrimSpace(text.Topic) != "" {
		return raw, false, nil
	}
	text.Topic = topic
	out, err := marshalArticleText(text)
	return out, true, err
}

// fidelityGraphicsSmall ist der Merker der einmaligen Umstellung in article_imports (Spalte topic_slug).
const fidelityGraphicsSmall = "fidelity-tests-grafiken-klein"

// fidelityGraphicSrc erkennt die Grafiken aus #144 bis #146 an ihrer Adresse.
var fidelityGraphicSrc = regexp.MustCompile(`^/artikelbild-(test-pyramid|fidelity-guardrails|fidelity-diamond)-(de|en)\.png$`)

// shrinkFidelityGraphics stellt die Grafiken aus #144 bis #146 in bereits gespeicherten Artikeln einmalig auf die
// Größe „Klein“ um (REQ-155-AC6). Der Entwurf „Fidelity Tests“ stand vor #155 mit Grafiken in voller Breite in der
// Redaktion. Alle übrigen Inhalte, Status, Autor und Stand bleiben; eine spätere Entscheidung der Redaktion für
// volle Breite gilt, weil die Umstellung nur einmal läuft.
func (e *Editorial) shrinkFidelityGraphics(ctx context.Context) error {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	if done, err := q.ArticleImported(ctx, fidelityGraphicsSmall); err != nil || done > 0 {
		return err
	}
	articles, err := q.ListArticleTexts(ctx)
	if err != nil {
		return err
	}
	for _, article := range articles {
		de, changedDe, err := shrinkGraphics(article.De)
		if err != nil {
			return fmt.Errorf("artikel %d (de): %w", article.ID, err)
		}
		en, changedEn := article.En, false
		if en.Valid {
			if en.String, changedEn, err = shrinkGraphics(en.String); err != nil {
				return fmt.Errorf("artikel %d (en): %w", article.ID, err)
			}
		}
		if !changedDe && !changedEn {
			continue
		}
		if err := q.UpdateArticleTexts(ctx, store.UpdateArticleTextsParams{De: de, En: en, ID: article.ID}); err != nil {
			return err
		}
	}
	if err := q.MarkArticleImported(ctx, store.MarkArticleImportedParams{TopicSlug: fidelityGraphicsSmall, ImportedAt: formatTime(e.now())}); err != nil {
		return err
	}
	return tx.Commit()
}

// shrinkGraphics setzt in einer gespeicherten Fassung die Größe der Grafiken aus #144 bis #146 auf „Klein“.
func shrinkGraphics(raw string) (string, bool, error) {
	var text api.ArticleText
	if err := json.Unmarshal([]byte(raw), &text); err != nil {
		return "", false, err
	}
	if !shrinkBlocks(text.Blocks) {
		return raw, false, nil
	}
	out, err := marshalArticleText(text)
	return out, true, err
}

func shrinkBlocks(blocks []api.ArticleBlock) bool {
	changed := false
	for i := range blocks {
		if blocks[i].Kind == "image" && blocks[i].Size == "" && fidelityGraphicSrc.MatchString(blocks[i].Src) {
			blocks[i].Size = api.Small
			changed = true
		}
		if shrinkBlocks(blocks[i].Blocks) {
			changed = true
		}
	}
	return changed
}

func (e *Editorial) importTopicArticle(ctx context.Context, article importedArticle, de, en string) error {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	if done, err := q.ArticleImported(ctx, article.key); err != nil || done > 0 {
		return err
	}
	author, err := q.FindImportAuthor(ctx, importedAuthor)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	var published sql.NullString
	if !article.published.IsZero() {
		published = sql.NullString{String: formatPublished(article.published), Valid: true}
	}
	if _, err := q.InsertArticle(ctx, store.InsertArticleParams{
		AuthorID: author, Status: article.status, De: de, En: sql.NullString{String: en, Valid: true},
		Updated: article.updated, TopicSlug: sql.NullString{String: article.key, Valid: article.topic}, FirstPublishedAt: published,
	}); err != nil {
		return err
	}
	if err := q.MarkArticleImported(ctx, store.MarkArticleImportedParams{TopicSlug: article.key, ImportedAt: formatTime(e.now())}); err != nil {
		return err
	}
	return tx.Commit()
}
