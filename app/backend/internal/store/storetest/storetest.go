// Package storetest stellt Tests eine leere, migrierte SQLite-Datenbank bereit.
//
// Die Schema-Migrationen laufen je Testprogramm einmal; jeder Test erhält eine eigene Kopie dieser Vorlage
// in seinem temporären Verzeichnis. Das spart je Test das erneute Einspielen aller Migrationen (#154).
package storetest

import (
	"context"
	"database/sql"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"ki-web/backend/internal/store"
)

// template liefert den Inhalt einer frisch migrierten Datenbankdatei ohne Testinhalte.
var template = sync.OnceValues(func() ([]byte, error) {
	dir, err := os.MkdirTemp("", "ki-storetest-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	path := filepath.Join(dir, "template.db")
	db, err := store.Open(path)
	if err != nil {
		return nil, err
	}
	if err := store.Migrate(context.Background(), db, false, slog.New(slog.NewTextHandler(io.Discard, nil))); err != nil {
		db.Close()
		return nil, err
	}
	// Schließen überträgt das Write-Ahead-Log in die Datenbankdatei; danach genügt die eine Datei als Vorlage.
	if _, err := db.Exec(`PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
		db.Close()
		return nil, err
	}
	if err := db.Close(); err != nil {
		return nil, err
	}
	return os.ReadFile(path)
})

// Open öffnet eine eigene, migrierte Datenbank für den Test und schließt sie an dessen Ende.
func Open(t testing.TB) *sql.DB {
	t.Helper()
	data, err := template()
	if err != nil {
		t.Fatalf("Datenbankvorlage anlegen: %v", err)
	}
	path := filepath.Join(t.TempDir(), "test.db")
	if err := os.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}
	db, err := store.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}
