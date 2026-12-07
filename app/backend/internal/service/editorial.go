package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"ki-web/backend/internal/media"
	"ki-web/backend/internal/store"
)

// Status eines Beitrags. Nur veröffentlichte Beiträge sind öffentlich sichtbar (Anforderung 4).
type Status string

const (
	StatusDraft     Status = "draft"
	StatusPublished Status = "published"
)

// Grenzen für Eingaben der Redaktion.
const (
	maxSlugLen    = 120
	maxTitleLen   = 200
	maxSummaryLen = 600
	maxBodyLen    = 200_000
	maxAltLen     = 300
)

// ErrSlugTaken bedeutet: Ein anderer Beitrag nutzt das URL-Kürzel bereits.
var ErrSlugTaken = errors.New("url-kürzel bereits vergeben")

// PostText ist die Fassung eines Beitrags in einer Sprache.
type PostText struct {
	Lang         Lang
	Title        string
	Summary      string
	BodyMarkdown string
	CoverAlt     string // Alternativtext des Titelbilds in dieser Sprache (Ticket #25)
}

func (t PostText) blank() bool {
	return strings.TrimSpace(t.Title) == "" && strings.TrimSpace(t.Summary) == "" && strings.TrimSpace(t.BodyMarkdown) == ""
}

func (t PostText) complete() bool {
	return strings.TrimSpace(t.Title) != "" && strings.TrimSpace(t.Summary) != "" && strings.TrimSpace(t.BodyMarkdown) != ""
}

// PostInput sind die Angaben, die die Redaktion speichert.
type PostInput struct {
	Slug     string // leer: wird aus dem Titel erzeugt
	Featured bool
	Topics   []string // Slugs der Themen
	// AuthorID ist beim Anlegen das anlegende Konto (Ticket #64), 0 bedeutet „Kein Autor“. Beim Speichern
	// bleibt die Zuordnung unverändert; sie ändert sich nur über SetAuthor.
	AuthorID int64
	Texts    []PostText
}

// EditorPost ist ein Beitrag mit allen Fassungen, wie ihn die Redaktion bearbeitet.
type EditorPost struct {
	ID          int64
	Slug        string
	Status      Status
	Featured    bool
	Topics      []string
	Texts       []PostText
	PublishedAt *time.Time
	ScheduledAt *time.Time // geplante Veröffentlichung (Ticket #23), nur bei Entwürfen
	Cover       *Cover     // Titelbild (Ticket #25)
	AuthorID    *int64     // Autor (Ticket #64), nil bei „Kein Autor“
	LinkedIn    *Share     // LinkedIn-Status (Ticket #85), nil wenn der Beitrag nicht geteilt wird
	UpdatedAt   time.Time
}

// Cover ist das Titelbild eines Beitrags in der Redaktion.
type Cover struct {
	MediaID       int64
	Key, MimeType string
	Width, Height int
}

// MediaFile nennt die Dateien eines Bildes, die nach einer Änderung gelöscht werden können.
type MediaFile struct{ Key, MimeType string }

// EditorPostSummary ist eine Zeile der Beitragsliste der Redaktion.
type EditorPostSummary struct {
	ID           int64
	Slug         string
	Status       Status
	Title        string
	Featured     bool
	Topics       []string
	Translations []Lang
	PublishedAt  *time.Time
	ScheduledAt  *time.Time
	UpdatedAt    time.Time
}

// Editorial verwaltet Beiträge für die Redaktion (Anforderung 5). Anders als Public sieht es auch Entwürfe.
type Editorial struct {
	db  *sql.DB
	q   *store.Queries
	now func() time.Time

	// firstPublication läuft in der Transaktion einer Erstveröffentlichung (Ticket #85), published nach deren Commit.
	firstPublication FirstPublicationHook
	published        func()
}

// FirstPublicationHook wird in der Transaktion aufgerufen, in der ein nie veröffentlichter Beitrag erstmals
// veröffentlicht wird (Ticket #85). Ein Fehler verhindert die Veröffentlichung.
type FirstPublicationHook func(ctx context.Context, q *store.Queries, postID int64) error

// SetFirstPublicationHook registriert den Aufruf bei Erstveröffentlichungen, etwa das Teilen auf LinkedIn.
func (e *Editorial) SetFirstPublicationHook(h FirstPublicationHook) { e.firstPublication = h }

// OnPublished registriert einen Aufruf nach jeder erfolgreichen Erstveröffentlichung (nach dem Commit).
func (e *Editorial) OnPublished(f func()) { e.published = f }

// firstPublished meldet die Erstveröffentlichung an den Hook (in der Transaktion).
func (e *Editorial) firstPublished(ctx context.Context, q *store.Queries, id int64) error {
	if e.firstPublication == nil {
		return nil
	}
	return e.firstPublication(ctx, q, id)
}

func (e *Editorial) notifyPublished() {
	if e.published != nil {
		e.published()
	}
}

// NewEditorial erzeugt den Dienst der Redaktion für Beiträge und Themenartikel.
func NewEditorial(db *sql.DB) *Editorial {
	return &Editorial{db: db, q: store.New(db), now: time.Now}
}

// Posts liefert alle Beiträge, zuletzt geänderte zuerst.
func (e *Editorial) Posts(ctx context.Context) ([]EditorPostSummary, error) {
	rows, err := e.q.ListAllPosts(ctx)
	if err != nil || len(rows) == 0 {
		return []EditorPostSummary{}, err
	}
	ids := make([]int64, 0, len(rows))
	for _, r := range rows {
		ids = append(ids, r.ID)
	}
	trs, err := e.q.ListPostTranslationSummaries(ctx, ids)
	if err != nil {
		return nil, err
	}
	titles := map[int64]map[Lang]string{}
	for _, tr := range trs {
		if titles[tr.PostID] == nil {
			titles[tr.PostID] = map[Lang]string{}
		}
		titles[tr.PostID][Lang(tr.Lang)] = tr.Title
	}
	topics, err := topicSlugs(ctx, e.q, ids)
	if err != nil {
		return nil, err
	}
	out := make([]EditorPostSummary, 0, len(rows))
	for _, r := range rows {
		title, _, _ := pick(titles[r.ID], DE)
		out = append(out, EditorPostSummary{
			ID: r.ID, Slug: r.Slug, Status: Status(r.Status), Title: title, Featured: r.Featured,
			Topics: orEmpty(topics[r.ID]), Translations: langsOf(titles[r.ID]),
			PublishedAt: optTime(r.PublishedAt), ScheduledAt: optTime(r.ScheduledAt), UpdatedAt: parseTime(r.UpdatedAt),
		})
	}
	return out, nil
}

// Post liefert einen Beitrag mit allen Fassungen, auch als Entwurf.
func (e *Editorial) Post(ctx context.Context, id int64) (EditorPost, error) {
	return e.load(ctx, e.q, id)
}

// getPost liest die Zeile eines Beitrags. Gibt es ihn nicht, liefert es ErrNotFound.
func getPost(ctx context.Context, q *store.Queries, id int64) (store.Post, error) {
	row, err := q.GetPostByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return store.Post{}, ErrNotFound
	}
	return row, err
}

// load liest einen Beitrag mit Fassungen, Themen, Titelbild und LinkedIn-Status über q, also auch innerhalb
// einer Transaktion.
func (e *Editorial) load(ctx context.Context, q *store.Queries, id int64) (EditorPost, error) {
	row, err := getPost(ctx, q, id)
	if err != nil {
		return EditorPost{}, err
	}
	trs, err := q.ListPostTranslations(ctx, id)
	if err != nil {
		return EditorPost{}, err
	}
	texts := make([]PostText, 0, len(trs))
	for _, l := range Langs { // feste Reihenfolge: de, en
		for _, tr := range trs {
			if Lang(tr.Lang) == l {
				texts = append(texts, PostText{Lang: l, Title: tr.Title, Summary: tr.Summary, BodyMarkdown: tr.BodyMarkdown})
			}
		}
	}
	topics, err := topicSlugs(ctx, q, []int64{id})
	if err != nil {
		return EditorPost{}, err
	}
	var cover *Cover
	if row.CoverMediaID.Valid {
		m, err := q.GetMedia(ctx, row.CoverMediaID.Int64)
		if err != nil && !errors.Is(err, sql.ErrNoRows) {
			return EditorPost{}, err
		}
		if err == nil {
			cover = &Cover{MediaID: m.ID, Key: m.StorageKey, MimeType: m.MimeType, Width: int(m.Width), Height: int(m.Height)}
			alts, err := q.ListMediaTranslations(ctx, []int64{m.ID})
			if err != nil {
				return EditorPost{}, err
			}
			for _, a := range alts {
				for i := range texts {
					if string(texts[i].Lang) == a.Lang {
						texts[i].CoverAlt = a.AltText
					}
				}
			}
		}
	}
	share, err := loadShare(ctx, q, id)
	if err != nil {
		return EditorPost{}, err
	}
	return EditorPost{
		ID: row.ID, Slug: row.Slug, Status: Status(row.Status), Featured: row.Featured,
		Topics: orEmpty(topics[id]), Texts: texts, Cover: cover,
		PublishedAt: optTime(row.PublishedAt), ScheduledAt: optTime(row.ScheduledAt), UpdatedAt: parseTime(row.UpdatedAt),
		AuthorID: optID(row.AuthorID), LinkedIn: share,
	}, nil
}

// topicSlugs liefert je Beitrag die Slugs der zugeordneten Themen in der Reihenfolge der Themen.
func topicSlugs(ctx context.Context, q *store.Queries, ids []int64) (map[int64][]string, error) {
	topics, err := q.ListTopics(ctx)
	if err != nil {
		return nil, err
	}
	slug := map[int64]string{}
	for _, t := range topics {
		slug[t.ID] = t.Slug
	}
	links, err := q.ListPostTopics(ctx, ids)
	if err != nil {
		return nil, err
	}
	out := map[int64][]string{}
	for _, l := range links {
		out[l.PostID] = append(out[l.PostID], slug[l.TopicID])
	}
	return out, nil
}

// Create legt einen neuen Entwurf an.
func (e *Editorial) Create(ctx context.Context, in PostInput) (EditorPost, error) {
	return e.write(ctx, 0, in)
}

// Update speichert Texte, Themen und Einstellungen eines Beitrags. Ein veröffentlichter Beitrag bleibt
// veröffentlicht; die öffentliche Seite zeigt sofort die neue Fassung (Anforderung 5). Er muss dafür
// weiterhin vollständig sein.
func (e *Editorial) Update(ctx context.Context, id int64, in PostInput) (EditorPost, error) {
	return e.write(ctx, id, in)
}

func (e *Editorial) write(ctx context.Context, id int64, in PostInput) (EditorPost, error) {
	texts, err := normalizeTexts(in.Texts)
	if err != nil {
		return EditorPost{}, err
	}
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return EditorPost{}, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)

	var (
		coverID sql.NullInt64
		curSlug string // bisheriges URL-Kürzel eines bestehenden Beitrags
	)
	if id != 0 {
		cur, err := getPost(ctx, q, id)
		if err != nil {
			return EditorPost{}, err
		}
		coverID, curSlug = cur.CoverMediaID, cur.Slug
		if Status(cur.Status) == StatusPublished {
			if err := publishable(texts, coverID.Valid); err != nil {
				return EditorPost{}, err
			}
		}
		// Ein geplanter Beitrag muss vollständig bleiben, sonst könnte er nicht erscheinen (Ticket #23).
		if cur.ScheduledAt.Valid {
			var verr *ValidationError
			if err := publishable(texts, coverID.Valid); errors.As(err, &verr) {
				return EditorPost{}, invalid("Der Beitrag ist zur Veröffentlichung geplant. %s Entfernen Sie sonst zuerst den Zeitpunkt.", verr.Msg)
			}
		}
	}

	topicIDs, err := resolveTopics(ctx, q, in.Topics)
	if err != nil {
		return EditorPost{}, err
	}
	slug, err := chooseSlug(ctx, q, id, in.Slug, curSlug, texts)
	if err != nil {
		return EditorPost{}, err
	}

	now := formatTime(e.now())
	if id == 0 {
		id, err = q.CreatePost(ctx, store.CreatePostParams{
			Slug: slug, Featured: in.Featured, AuthorID: sql.NullInt64{Int64: in.AuthorID, Valid: in.AuthorID != 0}, UpdatedAt: now,
		})
	} else {
		_, err = q.UpdatePost(ctx, store.UpdatePostParams{Slug: slug, Featured: in.Featured, UpdatedAt: now, ID: id})
	}
	if err != nil {
		if isUniqueViolation(err) {
			return EditorPost{}, ErrSlugTaken
		}
		return EditorPost{}, err
	}
	if err := q.DeletePostTranslations(ctx, id); err != nil {
		return EditorPost{}, err
	}
	for _, t := range texts {
		if err := q.InsertPostTranslation(ctx, store.InsertPostTranslationParams{
			PostID: id, Lang: string(t.Lang), Title: t.Title, Summary: t.Summary, BodyMarkdown: t.BodyMarkdown,
		}); err != nil {
			return EditorPost{}, err
		}
	}
	if coverID.Valid {
		if err := saveCoverAlts(ctx, q, coverID.Int64, texts); err != nil {
			return EditorPost{}, err
		}
	}
	if err := q.DeletePostTopics(ctx, id); err != nil {
		return EditorPost{}, err
	}
	for _, tid := range topicIDs {
		if err := q.InsertPostTopic(ctx, store.InsertPostTopicParams{PostID: id, TopicID: tid}); err != nil {
			return EditorPost{}, err
		}
	}
	p, err := e.load(ctx, q, id)
	if err != nil {
		return EditorPost{}, err
	}
	return p, tx.Commit()
}

// Publish veröffentlicht einen Beitrag. Titel, Kurztext und Beitragstext müssen in jeder vorhandenen
// Sprache gefüllt sein (Anforderung 5). Das erste Veröffentlichungsdatum bleibt erhalten. War der Beitrag noch
// nie veröffentlicht, läuft in derselben Transaktion der Hook der Erstveröffentlichung (Ticket #85).
func (e *Editorial) Publish(ctx context.Context, id int64) (EditorPost, error) {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return EditorPost{}, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	p, err := e.load(ctx, q, id)
	if err != nil {
		return EditorPost{}, err
	}
	if err := publishable(p.Texts, p.Cover != nil); err != nil {
		return EditorPost{}, err
	}
	first := p.Status == StatusDraft && p.PublishedAt == nil
	now := formatTime(e.now())
	if _, err := q.PublishPost(ctx, store.PublishPostParams{
		PublishedAt: sql.NullString{String: now, Valid: true}, UpdatedAt: now, ID: id,
	}); err != nil {
		return EditorPost{}, err
	}
	if first {
		if err := e.firstPublished(ctx, q, id); err != nil {
			return EditorPost{}, err
		}
	}
	if p, err = e.load(ctx, q, id); err != nil {
		return EditorPost{}, err
	}
	if err := tx.Commit(); err != nil {
		return EditorPost{}, err
	}
	if first {
		e.notifyPublished()
	}
	return p, nil
}

// Unpublish nimmt die Veröffentlichung zurück. Der Beitrag ist danach wieder ein Entwurf und
// öffentlich nicht mehr erreichbar (Anforderung 5).
func (e *Editorial) Unpublish(ctx context.Context, id int64) (EditorPost, error) {
	n, err := e.q.UnpublishPost(ctx, store.UnpublishPostParams{UpdatedAt: formatTime(e.now()), ID: id})
	if err != nil {
		return EditorPost{}, err
	}
	if n == 0 {
		return EditorPost{}, ErrNotFound
	}
	return e.Post(ctx, id)
}

// Schedule plant die automatische Veröffentlichung eines Beitrags „In Arbeit“ (Ticket #23). Der Zeitpunkt
// muss in der Zukunft liegen, und der Beitrag braucht wie beim Veröffentlichen Titel, Kurztext und
// Beitragstext in jeder vorhandenen Sprache. Ein vorhandener Zeitpunkt wird ersetzt.
func (e *Editorial) Schedule(ctx context.Context, id int64, at time.Time) (EditorPost, error) {
	p, err := e.Post(ctx, id)
	if err != nil {
		return EditorPost{}, err
	}
	if p.Status == StatusPublished {
		return EditorPost{}, invalid("Der Beitrag ist bereits veröffentlicht. Ein Zeitpunkt ist nur für Beiträge „In Arbeit“ möglich.")
	}
	at = at.UTC().Truncate(time.Second)
	if !at.After(e.now()) {
		return EditorPost{}, invalid("Der Zeitpunkt liegt in der Vergangenheit. Bitte wählen Sie einen Zeitpunkt in der Zukunft.")
	}
	if err := publishable(p.Texts, p.Cover != nil); err != nil {
		return EditorPost{}, err
	}
	n, err := e.q.SchedulePost(ctx, store.SchedulePostParams{
		ScheduledAt: nullTime(at), UpdatedAt: formatTime(e.now()), ID: id,
	})
	if err != nil {
		return EditorPost{}, err
	}
	if n == 0 { // inzwischen veröffentlicht
		return EditorPost{}, invalid("Der Beitrag ist bereits veröffentlicht. Ein Zeitpunkt ist nur für Beiträge „In Arbeit“ möglich.")
	}
	return e.Post(ctx, id)
}

// Unschedule entfernt den geplanten Zeitpunkt. Der Beitrag bleibt „In Arbeit“.
func (e *Editorial) Unschedule(ctx context.Context, id int64) (EditorPost, error) {
	n, err := e.q.UnschedulePost(ctx, store.UnschedulePostParams{UpdatedAt: formatTime(e.now()), ID: id})
	if err != nil {
		return EditorPost{}, err
	}
	if n == 0 {
		return EditorPost{}, ErrNotFound
	}
	return e.Post(ctx, id)
}

// PublishDue veröffentlicht alle Beiträge, deren geplanter Zeitpunkt erreicht ist, und liefert ihre IDs.
// Als Veröffentlichungsdatum gilt der geplante Zeitpunkt, auch bei einem früher schon einmal
// veröffentlichten Beitrag (Ticket #31). Ist ein Beitrag wider Erwarten unvollständig,
// verliert er nur seinen Zeitpunkt und bleibt „In Arbeit“.
func (e *Editorial) PublishDue(ctx context.Context) (published, skipped []int64, err error) {
	now := e.now()
	due, err := e.q.ListDuePosts(ctx, nullTime(now))
	if err != nil {
		return nil, nil, err
	}
	for _, d := range due {
		p, err := e.Post(ctx, d.ID)
		if errors.Is(err, ErrNotFound) {
			continue
		}
		if err != nil {
			return published, skipped, err
		}
		if publishable(p.Texts, p.Cover != nil) != nil {
			// Nur einen weiterhin fälligen Termin entfernen, nicht einen inzwischen verschobenen (Ticket #30).
			n, err := e.q.UnscheduleDuePost(ctx, store.UnscheduleDuePostParams{
				UpdatedAt: formatTime(now), ID: d.ID, Now: nullTime(now),
			})
			if err != nil {
				return published, skipped, err
			}
			if n > 0 {
				skipped = append(skipped, d.ID)
			}
			continue
		}
		first, err := e.publishScheduled(ctx, d.ID, p.PublishedAt == nil, now)
		if err != nil {
			return published, skipped, err
		}
		if first != nil {
			published = append(published, d.ID)
			if *first {
				e.notifyPublished()
			}
		}
	}
	return published, skipped, nil
}

// publishScheduled veröffentlicht einen fälligen Beitrag in einer Transaktion. Liefert nil, wenn der Termin
// inzwischen nicht mehr fällig war, sonst ob es eine Erstveröffentlichung war (Ticket #85).
func (e *Editorial) publishScheduled(ctx context.Context, id int64, neverPublished bool, now time.Time) (*bool, error) {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	cur, err := q.GetPostByID(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	first := neverPublished && !cur.PublishedAt.Valid
	n, err := q.PublishScheduledPost(ctx, store.PublishScheduledPostParams{
		UpdatedAt: formatTime(now), ID: id, Now: nullTime(now),
	})
	if err != nil || n == 0 {
		return nil, err
	}
	if first {
		if err := e.firstPublished(ctx, q, id); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &first, nil
}

// SetCover macht ein gespeichertes Bild zum Titelbild (Ticket #25). Ein vorhandenes Titelbild wird
// ersetzt; seine Alternativtexte gehen auf das neue Bild über. Zurück kommt neben dem Beitrag das alte
// Bild, dessen Dateien der Aufrufer nach dem Speichern löschen kann.
func (e *Editorial) SetCover(ctx context.Context, id int64, img media.Stored) (EditorPost, *MediaFile, error) {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return EditorPost{}, nil, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	cur, err := getPost(ctx, q, id)
	if err != nil {
		return EditorPost{}, nil, err
	}
	now := formatTime(e.now())
	mediaID, err := q.CreateMedia(ctx, store.CreateMediaParams{
		StorageKey: img.Key, MimeType: img.MimeType, Width: int64(img.Width), Height: int64(img.Height), CreatedAt: now,
	})
	if err != nil {
		return EditorPost{}, nil, err
	}
	var old *MediaFile
	if cur.CoverMediaID.Valid {
		if old, err = dropMedia(ctx, q, cur.CoverMediaID.Int64, mediaID); err != nil {
			return EditorPost{}, nil, err
		}
	}
	if _, err := q.SetPostCover(ctx, store.SetPostCoverParams{
		CoverMediaID: sql.NullInt64{Int64: mediaID, Valid: true}, UpdatedAt: now, ID: id,
	}); err != nil {
		return EditorPost{}, nil, err
	}
	p, err := e.load(ctx, q, id)
	if err != nil {
		return EditorPost{}, nil, err
	}
	return p, old, tx.Commit()
}

// RemoveCover entfernt das Titelbild samt Alternativtexten. Zurück kommt das entfernte Bild.
func (e *Editorial) RemoveCover(ctx context.Context, id int64) (EditorPost, *MediaFile, error) {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return EditorPost{}, nil, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	cur, err := getPost(ctx, q, id)
	if err != nil {
		return EditorPost{}, nil, err
	}
	var old *MediaFile
	if cur.CoverMediaID.Valid {
		if _, err := q.SetPostCover(ctx, store.SetPostCoverParams{UpdatedAt: formatTime(e.now()), ID: id}); err != nil {
			return EditorPost{}, nil, err
		}
		if old, err = dropMedia(ctx, q, cur.CoverMediaID.Int64, 0); err != nil {
			return EditorPost{}, nil, err
		}
	}
	p, err := e.load(ctx, q, id)
	if err != nil {
		return EditorPost{}, nil, err
	}
	return p, old, tx.Commit()
}

// dropMedia löscht ein Bild aus der Datenbank. Ist keepAltsFor gesetzt, übernimmt dieses Bild vorher
// die Alternativtexte.
func dropMedia(ctx context.Context, q *store.Queries, mediaID, keepAltsFor int64) (*MediaFile, error) {
	m, err := q.GetMedia(ctx, mediaID)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if keepAltsFor != 0 {
		alts, err := q.ListMediaTranslations(ctx, []int64{mediaID})
		if err != nil {
			return nil, err
		}
		for _, a := range alts {
			if err := q.InsertMediaTranslation(ctx, store.InsertMediaTranslationParams{MediaID: keepAltsFor, Lang: a.Lang, AltText: a.AltText}); err != nil {
				return nil, err
			}
		}
	}
	if err := q.DeleteMedia(ctx, mediaID); err != nil {
		return nil, err
	}
	return &MediaFile{Key: m.StorageKey, MimeType: m.MimeType}, nil
}

// saveCoverAlts ersetzt die Alternativtexte des Titelbilds durch die der gespeicherten Fassungen.
func saveCoverAlts(ctx context.Context, q *store.Queries, mediaID int64, texts []PostText) error {
	if err := q.DeleteMediaTranslations(ctx, mediaID); err != nil {
		return err
	}
	for _, t := range texts {
		if t.CoverAlt == "" {
			continue
		}
		if err := q.InsertMediaTranslation(ctx, store.InsertMediaTranslationParams{MediaID: mediaID, Lang: string(t.Lang), AltText: t.CoverAlt}); err != nil {
			return err
		}
	}
	return nil
}

// Delete löscht einen Beitrag endgültig mit allen Sprachfassungen und Themenzuordnungen (Ticket #24).
// Danach ist er öffentlich nicht mehr erreichbar und fehlt in der Sitemap. Ein Titelbild wird mit
// gelöscht (Ticket #25); zurück kommt es, damit der Aufrufer die Dateien entfernen kann.
func (e *Editorial) Delete(ctx context.Context, id int64) (*MediaFile, error) {
	tx, err := e.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	q := e.q.WithTx(tx)
	cur, err := getPost(ctx, q, id)
	if err != nil {
		return nil, err
	}
	if _, err := q.DeletePost(ctx, id); err != nil {
		return nil, err
	}
	var old *MediaFile
	if cur.CoverMediaID.Valid {
		if old, err = dropMedia(ctx, q, cur.CoverMediaID.Int64, 0); err != nil {
			return nil, err
		}
	}
	return old, tx.Commit()
}

// ---------------------------------------------------------------------------
// Prüfungen
// ---------------------------------------------------------------------------

// normalizeTexts prüft Sprachen und Längen. Leere Fassungen werden nicht gespeichert.
// Zum Speichern reicht ein Titel in einer Sprache; vollständig muss ein Beitrag erst beim Veröffentlichen sein.
func normalizeTexts(in []PostText) ([]PostText, error) {
	seen := map[Lang]bool{}
	out := make([]PostText, 0, len(in))
	for _, t := range in {
		if _, ok := ParseLang(string(t.Lang)); !ok {
			return nil, invalid("Unbekannte Sprache %q.", t.Lang)
		}
		if seen[t.Lang] {
			return nil, invalid("Die Sprache %s ist doppelt angegeben.", t.Lang)
		}
		seen[t.Lang] = true
		t.Title = strings.TrimSpace(t.Title)
		t.Summary = strings.TrimSpace(t.Summary)
		t.BodyMarkdown = strings.TrimRight(t.BodyMarkdown, " \t\r\n")
		t.CoverAlt = strings.TrimSpace(t.CoverAlt)
		if t.blank() {
			continue
		}
		switch {
		case utf8.RuneCountInString(t.Title) > maxTitleLen:
			return nil, invalid("Der Titel (%s) darf höchstens %d Zeichen lang sein.", langName(t.Lang), maxTitleLen)
		case utf8.RuneCountInString(t.Summary) > maxSummaryLen:
			return nil, invalid("Der Kurztext (%s) darf höchstens %d Zeichen lang sein.", langName(t.Lang), maxSummaryLen)
		case len(t.BodyMarkdown) > maxBodyLen:
			return nil, invalid("Der Beitragstext (%s) ist zu lang.", langName(t.Lang))
		case utf8.RuneCountInString(t.CoverAlt) > maxAltLen:
			return nil, invalid("Der Alternativtext des Titelbilds (%s) darf höchstens %d Zeichen lang sein.", langName(t.Lang), maxAltLen)
		case t.Title == "":
			return nil, invalid("Bitte einen Titel (%s) angeben.", langName(t.Lang))
		}
		out = append(out, t)
	}
	if len(out) == 0 {
		return nil, invalid("Bitte mindestens einen Titel angeben.")
	}
	return out, nil
}

// publishable verlangt Titel, Kurztext und Beitragstext in jeder vorhandenen Sprache und bei einem
// Titelbild dessen Alternativtext in jeder dieser Sprachen (Ticket #25).
func publishable(texts []PostText, cover bool) error {
	if len(texts) == 0 {
		return invalid("Zum Veröffentlichen braucht der Beitrag Titel, Kurztext und Beitragstext.")
	}
	for _, t := range texts {
		if !t.complete() {
			var missing []string
			if strings.TrimSpace(t.Title) == "" {
				missing = append(missing, "Titel")
			}
			if strings.TrimSpace(t.Summary) == "" {
				missing = append(missing, "Kurztext")
			}
			if strings.TrimSpace(t.BodyMarkdown) == "" {
				missing = append(missing, "Beitragstext")
			}
			return invalid("Zum Veröffentlichen fehlt in der Fassung %s: %s.", langName(t.Lang), strings.Join(missing, ", "))
		}
		if cover && strings.TrimSpace(t.CoverAlt) == "" {
			return invalid("Zum Veröffentlichen fehlt in der Fassung %s der Alternativtext des Titelbilds.", langName(t.Lang))
		}
	}
	return nil
}

func langName(l Lang) string {
	if l == EN {
		return "Englisch"
	}
	return "Deutsch"
}

func resolveTopics(ctx context.Context, q *store.Queries, slugs []string) ([]int64, error) {
	seen := map[int64]bool{}
	out := make([]int64, 0, len(slugs))
	for _, s := range slugs {
		t, err := q.GetTopicBySlug(ctx, s)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, invalid("Unbekanntes Thema %q.", s)
		}
		if err != nil {
			return nil, err
		}
		if !seen[t.ID] {
			seen[t.ID] = true
			out = append(out, t.ID)
		}
	}
	return out, nil
}

var slugPattern = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*$`)

// chooseSlug prüft ein angegebenes URL-Kürzel oder erzeugt eines aus dem Titel. Ein erzeugtes Kürzel
// erhält bei Bedarf eine Nummer, ein angegebenes muss frei sein. Ein bestehender Beitrag (id ungleich 0)
// behält ohne Angabe sein bisheriges Kürzel current, das der Aufrufer in derselben Transaktion gelesen hat.
func chooseSlug(ctx context.Context, q *store.Queries, id int64, want, current string, texts []PostText) (string, error) {
	want = strings.TrimSpace(want)
	taken := func(s string) (bool, error) {
		other, err := q.GetPostIDBySlug(ctx, s)
		if errors.Is(err, sql.ErrNoRows) {
			return false, nil
		}
		return err == nil && other != id, err
	}
	if want != "" {
		if len(want) > maxSlugLen || !slugPattern.MatchString(want) {
			return "", invalid("Das URL-Kürzel darf nur Kleinbuchstaben, Ziffern und einzelne Bindestriche enthalten.")
		}
		t, err := taken(want)
		if err != nil {
			return "", err
		}
		if t {
			return "", ErrSlugTaken
		}
		return want, nil
	}
	if id != 0 { // bestehender Beitrag ohne Angabe: Kürzel bleibt
		return current, nil
	}
	base := Slugify(texts[0].Title)
	if base == "" {
		base = "beitrag"
	}
	for i := 1; ; i++ {
		s := base
		if i > 1 {
			s = fmt.Sprintf("%s-%d", base, i)
		}
		t, err := taken(s)
		if err != nil {
			return "", err
		}
		if !t {
			return s, nil
		}
	}
}

var umlauts = strings.NewReplacer("ä", "ae", "ö", "oe", "ü", "ue", "Ä", "ae", "Ö", "oe", "Ü", "ue", "ß", "ss")

// Slugify erzeugt aus einem Titel ein URL-Kürzel, z. B. "Was KI kostet" -> "was-ki-kostet".
func Slugify(title string) string {
	s := strings.ToLower(umlauts.Replace(title))
	var b strings.Builder
	dash := false
	for _, r := range s {
		switch {
		case r >= 'a' && r <= 'z', r >= '0' && r <= '9':
			b.WriteRune(r)
			dash = false
		case b.Len() > 0 && !dash:
			b.WriteByte('-')
			dash = true
		}
	}
	out := strings.TrimRight(b.String(), "-")
	if len(out) > 80 {
		out = strings.TrimRight(out[:80], "-")
	}
	return out
}

// nullTime liefert einen Zeitpunkt in der gespeicherten Form (formatTime) für eine Spalte, die NULL sein darf.
func nullTime(t time.Time) sql.NullString {
	return sql.NullString{String: formatTime(t), Valid: true}
}

// optTime liest einen gespeicherten Zeitpunkt; NULL und leer ergeben nil.
func optTime(s sql.NullString) *time.Time {
	if !s.Valid || s.String == "" {
		return nil
	}
	t := parseTime(s.String)
	return &t
}

func orEmpty(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

// optID wandelt eine optionale Konto-ID um.
func optID(v sql.NullInt64) *int64 {
	if !v.Valid {
		return nil
	}
	id := v.Int64
	return &id
}

// SetAuthor ordnet einem Beitrag einen Autor zu oder entfernt ihn (authorID nil, Ticket #64). Ob das Konto
// als Autor wählbar ist, prüft der Aufrufer. Bei veröffentlichten Beiträgen gilt die Änderung sofort.
func (e *Editorial) SetAuthor(ctx context.Context, id int64, authorID *int64) (EditorPost, error) {
	v := sql.NullInt64{}
	if authorID != nil {
		v = sql.NullInt64{Int64: *authorID, Valid: true}
	}
	n, err := e.q.SetPostAuthor(ctx, store.SetPostAuthorParams{AuthorID: v, UpdatedAt: formatTime(e.now()), ID: id})
	if err != nil {
		return EditorPost{}, err
	}
	if n == 0 {
		return EditorPost{}, ErrNotFound
	}
	return e.load(ctx, e.q, id)
}
