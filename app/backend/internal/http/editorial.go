package httpserver

import (
	"context"
	"errors"
	"io"
	"mime/multipart"
	"net/http"

	"ki-web/backend/internal/api"
	"ki-web/backend/internal/media"
	"ki-web/backend/internal/service"
)

// Handler für /api/admin/posts (Anforderung 5). Sitzung, Rolle und CSRF-Token prüft guard vorab.

const (
	msgPostNotFound = "Beitrag nicht gefunden."
	msgSlugTaken    = "Dieses URL-Kürzel nutzt bereits ein anderer Beitrag. Bitte ein anderes wählen."
	msgNoBody       = "Ungültige Anfrage."
)

func (s *apiServer) AdminListPosts(ctx context.Context, _ api.AdminListPostsRequestObject) (api.AdminListPostsResponseObject, error) {
	posts, err := s.editorial.Posts(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.EditorPostSummary, 0, len(posts))
	for _, p := range posts {
		out = append(out, api.EditorPostSummary{
			Id: p.ID, Slug: p.Slug, Status: api.PostStatus(p.Status), Title: p.Title, Featured: p.Featured,
			Topics: p.Topics, Translations: toLangs(p.Translations), PublishedAt: p.PublishedAt, ScheduledAt: p.ScheduledAt,
			UpdatedAt: p.UpdatedAt,
		})
	}
	return api.AdminListPosts200JSONResponse{Items: out}, nil
}

func (s *apiServer) AdminCreatePost(ctx context.Context, req api.AdminCreatePostRequestObject) (api.AdminCreatePostResponseObject, error) {
	if req.Body == nil {
		return api.AdminCreatePost400JSONResponse{BadRequestJSONResponse: api.BadRequestJSONResponse{Message: msgNoBody}}, nil
	}
	in := fromPostInput(*req.Body)
	// Ticket #64: Ein neuer Beitrag erhält das anlegende Konto als Autor.
	if id, ok := identityFrom(ctx); ok {
		in.AuthorID = id.UserID
	}
	p, err := s.editorial.Create(ctx, in)
	var verr *service.ValidationError
	switch {
	case errors.As(err, &verr):
		return api.AdminCreatePost422JSONResponse{UnprocessableJSONResponse: api.UnprocessableJSONResponse{Message: verr.Msg}}, nil
	case errors.Is(err, service.ErrSlugTaken):
		return api.AdminCreatePost409JSONResponse{ConflictJSONResponse: api.ConflictJSONResponse{Message: msgSlugTaken}}, nil
	case err != nil:
		return nil, err
	}
	return api.AdminCreatePost201JSONResponse(toEditorPost(p)), nil
}

func (s *apiServer) AdminGetPost(ctx context.Context, req api.AdminGetPostRequestObject) (api.AdminGetPostResponseObject, error) {
	p, err := s.editorial.Post(ctx, req.Id)
	if errors.Is(err, service.ErrNotFound) {
		return api.AdminGetPost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.AdminGetPost200JSONResponse(toEditorPost(p)), nil
}

func (s *apiServer) AdminUpdatePost(ctx context.Context, req api.AdminUpdatePostRequestObject) (api.AdminUpdatePostResponseObject, error) {
	if req.Body == nil {
		return api.AdminUpdatePost400JSONResponse{BadRequestJSONResponse: api.BadRequestJSONResponse{Message: msgNoBody}}, nil
	}
	p, err := s.editorial.Update(ctx, req.Id, fromPostInput(*req.Body))
	var verr *service.ValidationError
	switch {
	case errors.Is(err, service.ErrNotFound):
		return api.AdminUpdatePost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	case errors.As(err, &verr):
		return api.AdminUpdatePost422JSONResponse{UnprocessableJSONResponse: api.UnprocessableJSONResponse{Message: verr.Msg}}, nil
	case errors.Is(err, service.ErrSlugTaken):
		return api.AdminUpdatePost409JSONResponse{ConflictJSONResponse: api.ConflictJSONResponse{Message: msgSlugTaken}}, nil
	case err != nil:
		return nil, err
	}
	return api.AdminUpdatePost200JSONResponse(toEditorPost(p)), nil
}

func (s *apiServer) AdminPublishPost(ctx context.Context, req api.AdminPublishPostRequestObject) (api.AdminPublishPostResponseObject, error) {
	p, err := s.editorial.Publish(ctx, req.Id)
	var verr *service.ValidationError
	switch {
	case errors.Is(err, service.ErrNotFound):
		return api.AdminPublishPost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	case errors.As(err, &verr):
		return api.AdminPublishPost422JSONResponse{UnprocessableJSONResponse: api.UnprocessableJSONResponse{Message: verr.Msg}}, nil
	case err != nil:
		return nil, err
	}
	return api.AdminPublishPost200JSONResponse(toEditorPost(p)), nil
}

func (s *apiServer) AdminUnpublishPost(ctx context.Context, req api.AdminUnpublishPostRequestObject) (api.AdminUnpublishPostResponseObject, error) {
	p, err := s.editorial.Unpublish(ctx, req.Id)
	if errors.Is(err, service.ErrNotFound) {
		return api.AdminUnpublishPost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.AdminUnpublishPost200JSONResponse(toEditorPost(p)), nil
}

// AdminSchedulePost plant die automatische Veröffentlichung (Ticket #23).
func (s *apiServer) AdminSchedulePost(ctx context.Context, req api.AdminSchedulePostRequestObject) (api.AdminSchedulePostResponseObject, error) {
	if req.Body == nil {
		return api.AdminSchedulePost400JSONResponse{BadRequestJSONResponse: api.BadRequestJSONResponse{Message: msgNoBody}}, nil
	}
	p, err := s.editorial.Schedule(ctx, req.Id, req.Body.PublishAt)
	var verr *service.ValidationError
	switch {
	case errors.Is(err, service.ErrNotFound):
		return api.AdminSchedulePost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	case errors.As(err, &verr):
		return api.AdminSchedulePost422JSONResponse{UnprocessableJSONResponse: api.UnprocessableJSONResponse{Message: verr.Msg}}, nil
	case err != nil:
		return nil, err
	}
	return api.AdminSchedulePost200JSONResponse(toEditorPost(p)), nil
}

// AdminUnschedulePost entfernt den geplanten Zeitpunkt.
func (s *apiServer) AdminUnschedulePost(ctx context.Context, req api.AdminUnschedulePostRequestObject) (api.AdminUnschedulePostResponseObject, error) {
	p, err := s.editorial.Unschedule(ctx, req.Id)
	if errors.Is(err, service.ErrNotFound) {
		return api.AdminUnschedulePost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.AdminUnschedulePost200JSONResponse(toEditorPost(p)), nil
}

// AdminDeletePost löscht einen Beitrag (Ticket #24).
func (s *apiServer) AdminDeletePost(ctx context.Context, req api.AdminDeletePostRequestObject) (api.AdminDeletePostResponseObject, error) {
	old, err := s.editorial.Delete(ctx, req.Id)
	if errors.Is(err, service.ErrNotFound) {
		return api.AdminDeletePost404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	if old != nil {
		s.removeMedia(old.Key, old.MimeType)
	}
	return api.AdminDeletePost204Response{}, nil
}

func fromPostInput(in api.PostInput) service.PostInput {
	out := service.PostInput{Featured: in.Featured, Topics: in.Topics}
	if in.Slug != nil {
		out.Slug = *in.Slug
	}
	for _, t := range in.Texts {
		pt := service.PostText{Lang: service.Lang(t.Lang), Title: t.Title, Summary: t.Summary, BodyMarkdown: t.BodyMarkdown}
		if t.CoverAlt != nil {
			pt.CoverAlt = *t.CoverAlt
		}
		out.Texts = append(out.Texts, pt)
	}
	return out
}

func toEditorPost(p service.EditorPost) api.EditorPost {
	texts := make([]api.PostText, 0, len(p.Texts))
	for _, t := range p.Texts {
		pt := api.PostText{Lang: api.Lang(t.Lang), Title: t.Title, Summary: t.Summary, BodyMarkdown: t.BodyMarkdown}
		if t.CoverAlt != "" {
			pt.CoverAlt = &t.CoverAlt
		}
		texts = append(texts, pt)
	}
	out := api.EditorPost{
		Id: p.ID, Slug: p.Slug, Status: api.PostStatus(p.Status), Featured: p.Featured,
		Topics: p.Topics, Texts: texts, PublishedAt: p.PublishedAt, ScheduledAt: p.ScheduledAt, UpdatedAt: p.UpdatedAt,
		AuthorId: p.AuthorID, Linkedin: toLinkedInShare(p.LinkedIn),
	}
	if c := p.Cover; c != nil {
		alt := ""
		for _, t := range p.Texts {
			if t.CoverAlt != "" {
				alt = t.CoverAlt
				break
			}
		}
		out.Cover = &api.Image{
			Src: media.URL(c.Key, c.MimeType, "960"), Srcset: media.Srcset(c.Key, c.MimeType),
			Width: c.Width, Height: c.Height, Alt: alt,
		}
	}
	return out
}

// Titelbild (Ticket #25). Sitzung, Rolle und CSRF-Token prüft guard vorab.

const msgNoMedia = "Bild-Upload ist auf diesem Server nicht eingerichtet."

// AdminSetPostCover nimmt ein Bild aus dem Feld „file“ entgegen, speichert die Varianten und macht
// es zum Titelbild. Bei einem Fehler nach dem Speichern werden die neuen Dateien wieder gelöscht.
func (s *apiServer) AdminSetPostCover(ctx context.Context, req api.AdminSetPostCoverRequestObject) (api.AdminSetPostCoverResponseObject, error) {
	if s.media == nil {
		return nil, errors.New(msgNoMedia)
	}
	if _, err := s.editorial.Post(ctx, req.Id); errors.Is(err, service.ErrNotFound) {
		return api.AdminSetPostCover404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	} else if err != nil {
		return nil, err
	}
	if req.Body == nil {
		return api.AdminSetPostCover400JSONResponse{BadRequestJSONResponse: api.BadRequestJSONResponse{Message: msgNoBody}}, nil
	}
	stored, status, msg, err := s.saveUpload(req.Body)
	switch {
	case err != nil:
		return nil, err
	case status == http.StatusBadRequest:
		return api.AdminSetPostCover400JSONResponse{BadRequestJSONResponse: api.BadRequestJSONResponse{Message: msg}}, nil
	case status != 0:
		return api.AdminSetPostCover422JSONResponse{UnprocessableJSONResponse: api.UnprocessableJSONResponse{Message: msg}}, nil
	}
	p, old, err := s.editorial.SetCover(ctx, req.Id, stored)
	if err != nil {
		s.removeMedia(stored.Key, stored.MimeType)
		if errors.Is(err, service.ErrNotFound) {
			return api.AdminSetPostCover404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
		}
		return nil, err
	}
	if old != nil {
		s.removeMedia(old.Key, old.MimeType)
	}
	return api.AdminSetPostCover200JSONResponse(toEditorPost(p)), nil
}

// AdminDeletePostCover entfernt das Titelbild samt Dateien.
func (s *apiServer) AdminDeletePostCover(ctx context.Context, req api.AdminDeletePostCoverRequestObject) (api.AdminDeletePostCoverResponseObject, error) {
	p, old, err := s.editorial.RemoveCover(ctx, req.Id)
	if errors.Is(err, service.ErrNotFound) {
		return api.AdminDeletePostCover404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	if old != nil {
		s.removeMedia(old.Key, old.MimeType)
	}
	return api.AdminDeletePostCover200JSONResponse(toEditorPost(p)), nil
}

// msgNoFile meldet einen Upload ohne Bild im Feld „file“.
const msgNoFile = "Bitte eine Bilddatei auswählen."

// saveUpload liest das Bild aus dem Feld „file“ eines Multipart-Uploads, prüft es und speichert seine Varianten.
// Titelbild, Profilbild und Artikelbild nutzen denselben Weg. Bei Erfolg ist status 0. Sonst nennt status die
// Antwort (400: Anfrage nicht lesbar, 422: kein oder ungültiges Bild) und msg ihre Meldung; es wurde nichts
// gespeichert. err meldet einen internen Fehler.
func (s *apiServer) saveUpload(body *multipart.Reader) (stored media.Stored, status int, msg string, err error) {
	for {
		part, err := body.NextPart()
		if errors.Is(err, io.EOF) {
			return media.Stored{}, http.StatusUnprocessableEntity, msgNoFile, nil
		}
		if err != nil {
			return media.Stored{}, http.StatusBadRequest, msgNoBody, nil
		}
		if part.FormName() != "file" {
			continue
		}
		stored, err := s.media.Save(part)
		var uerr *media.UploadError
		if errors.As(err, &uerr) {
			return media.Stored{}, http.StatusUnprocessableEntity, uerr.Msg, nil
		}
		if err != nil {
			return media.Stored{}, 0, "", err
		}
		return stored, 0, "", nil
	}
}

// removeMedia löscht die Dateien eines Bildes; ein Fehler wird nur protokolliert.
func (s *apiServer) removeMedia(key, mimeType string) {
	if s.media == nil {
		return
	}
	if err := s.media.Remove(key, mimeType); err != nil {
		s.log.Warn("bilddateien löschen", "schlüssel", key, "fehler", err)
	}
}

// AdminListAuthors liefert die als Autor wählbaren Konten (Ticket #64).
func (s *apiServer) AdminListAuthors(ctx context.Context, _ api.AdminListAuthorsRequestObject) (api.AdminListAuthorsResponseObject, error) {
	list, err := s.accounts.AuthorCandidates(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]api.AuthorOption, 0, len(list))
	for _, a := range list {
		out = append(out, api.AuthorOption{Id: a.ID, Email: a.Email, DisplayName: a.DisplayName})
	}
	return api.AdminListAuthors200JSONResponse{Items: out}, nil
}

// AdminSetPostAuthor ordnet einen Autor zu oder entfernt ihn (Ticket #64). Wählbar sind aktive Konten mit
// Rolle Redakteur oder Admin.
func (s *apiServer) AdminSetPostAuthor(ctx context.Context, req api.AdminSetPostAuthorRequestObject) (api.AdminSetPostAuthorResponseObject, error) {
	if req.Body == nil {
		return api.AdminSetPostAuthor400JSONResponse{BadRequestJSONResponse: api.BadRequestJSONResponse{Message: msgNoBody}}, nil
	}
	if a := req.Body.AuthorId; a != nil {
		ok, err := s.accounts.CanAuthor(ctx, *a)
		if err != nil {
			return nil, err
		}
		if !ok {
			return api.AdminSetPostAuthor422JSONResponse{UnprocessableJSONResponse: api.UnprocessableJSONResponse{
				Message: "Als Autor sind nur aktive Konten mit der Rolle Redakteur oder Admin wählbar.",
			}}, nil
		}
	}
	p, err := s.editorial.SetAuthor(ctx, req.Id, req.Body.AuthorId)
	if errors.Is(err, service.ErrNotFound) {
		return api.AdminSetPostAuthor404JSONResponse{NotFoundJSONResponse: api.NotFoundJSONResponse{Message: msgPostNotFound}}, nil
	}
	if err != nil {
		return nil, err
	}
	return api.AdminSetPostAuthor200JSONResponse(toEditorPost(p)), nil
}
