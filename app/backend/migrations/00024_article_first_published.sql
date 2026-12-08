-- +goose Up
-- Ticket #164: Zeitpunkt der ersten Veröffentlichung eines Themenartikels (UTC, JJJJ-MM-TTThh:mm:ss.mmmZ). Er
-- bestimmt die Reihenfolge unter „Aktuell im Fokus“ und fehlt, solange der Artikel nie veröffentlicht war.
-- Additiv (docs/betrieb.md): neue Spalte ohne Standardwert. Die Werte der Bestandsartikel setzt der Dienst einmalig
-- beim Start (service.ImportTopicArticles).
ALTER TABLE articles ADD COLUMN first_published_at TEXT;

-- +goose Down
ALTER TABLE articles DROP COLUMN first_published_at;
