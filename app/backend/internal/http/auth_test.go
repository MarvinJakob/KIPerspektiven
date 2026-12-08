package httpserver

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"golang.org/x/crypto/argon2"

	"ki-web/backend/internal/api"
	"ki-web/backend/internal/auth"
	"ki-web/backend/internal/clientip"
	"ki-web/backend/internal/service"
	"ki-web/backend/internal/store/storetest"
)

// Tests zu REQ-167-AC1, -AC2 und -AC3 (Ticket #167) über die Handler für /api/auth mit Testdatenbank und
// kontrollierter Uhr. Sollwerte: Meldungstext aus app/api/openapi.yaml, Grenze und Dauer aus app/README.md,
// Abschnitt Sicherheit (10 Fehlversuche je IP-Adresse, 15 Minuten, 429), Zählung und Zurücksetzen aus Ticket #138.
// Die Regel des Zählers ohne Datenbank prüft app/backend/internal/auth/auth_test.go; die Oberfläche
// app/e2e/tests/121-kontomenue.spec.ts.

const (
	loginEmail    = "redaktion@example.test"
	loginPassword = "richtiges-passwort"
	wrongPassword = "falsches-passwort"
)

type loginTest struct {
	t        *testing.T
	srv      *apiServer
	accounts *service.Accounts
	db       *sql.DB
	now      time.Time
}

// newLoginTest legt ein aktives Redaktionskonto an. Sein Passwort-Hash verwendet kleine Argon2-Parameter:
// Geprüft werden Zählung und Sperre, nicht die Dauer der Passwortprüfung.
func newLoginTest(t *testing.T) *loginTest {
	t.Helper()
	db := storetest.Open(t)
	accounts := service.NewAccounts(db)
	user, err := accounts.CreateUser(context.Background(), loginEmail, loginPassword, service.Roles{service.RoleEditor})
	if err != nil {
		t.Fatal(err)
	}
	salt := []byte("0123456789abcdef")
	key := argon2.IDKey([]byte(loginPassword), salt, 1, 8, 1, 32)
	hash := fmt.Sprintf("$argon2id$v=%d$m=8,t=1,p=1$%s$%s", argon2.Version,
		base64.RawStdEncoding.EncodeToString(salt), base64.RawStdEncoding.EncodeToString(key))
	if _, err := db.Exec(`UPDATE users SET password_hash = ? WHERE id = ?`, hash, user.ID); err != nil {
		t.Fatal(err)
	}
	lt := &loginTest{t: t, accounts: accounts, db: db, now: time.Date(2026, 12, 8, 9, 0, 0, 0, time.UTC)}
	lt.srv = &apiServer{
		accounts:       accounts,
		limiter:        auth.NewLimiter(loginMaxFailures, loginWindow).WithClock(func() time.Time { return lt.now }),
		passwordChecks: auth.NewThrottle(passwordChecksActive, passwordChecksWaiting, passwordChecksMaxWait),
	}
	return lt
}

// login sendet eine Anmeldung von der Adresse ip und liefert die HTTP-Antwort des Handlers.
func (lt *loginTest) login(ip, password string) *http.Response {
	lt.t.Helper()
	ctx := clientip.WithAddress(context.Background(), ip)
	res, err := lt.srv.Login(ctx, api.LoginRequestObject{Body: &api.LoginJSONRequestBody{Email: loginEmail, Password: password}})
	if err != nil {
		lt.t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	if err := res.VisitLoginResponse(rec); err != nil {
		lt.t.Fatal(err)
	}
	return rec.Result()
}

func (lt *loginTest) sessions() int {
	lt.t.Helper()
	var n int
	if err := lt.db.QueryRow(`SELECT COUNT(*) FROM sessions`).Scan(&n); err != nil {
		lt.t.Fatal(err)
	}
	return n
}

func message(t *testing.T, res *http.Response) string {
	t.Helper()
	var body struct{ Message string }
	if err := json.NewDecoder(res.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	return body.Message
}

func sessionCookieOf(t *testing.T, res *http.Response) *http.Cookie {
	t.Helper()
	for _, c := range res.Cookies() {
		if c.Name == auth.CookieName {
			return c
		}
	}
	t.Fatalf("Antwort %d setzt kein Sitzungscookie", res.StatusCode)
	return nil
}

func TestREQ167AC1AC3FalschesPasswortWirdAbgewiesenUndAbmeldenBeendetDieSitzung(t *testing.T) {
	lt := newLoginTest(t)
	ctx := context.Background()

	// REQ-167-AC1: richtige E-Mail-Adresse, falsches Passwort
	res := lt.login("203.0.113.7", wrongPassword)
	if res.StatusCode != http.StatusUnauthorized {
		t.Fatalf("REQ-167-AC1: Status %d, erwartet 401", res.StatusCode)
	}
	if got, want := message(t, res), "E-Mail-Adresse oder Passwort ist falsch, oder das Konto ist deaktiviert."; got != want {
		t.Errorf("REQ-167-AC1: Meldung %q, erwartet %q", got, want)
	}
	if len(res.Cookies()) != 0 || lt.sessions() != 0 {
		t.Errorf("REQ-167-AC1: Fehlversuch setzt %d Cookies und legt %d Sitzungen an, erwartet keine", len(res.Cookies()), lt.sessions())
	}

	// REQ-167-AC3: Abmelden löscht die Sitzung serverseitig und das Cookie im Browser.
	res = lt.login("203.0.113.7", loginPassword)
	if res.StatusCode != http.StatusOK {
		t.Fatalf("Anmeldung mit richtigem Passwort: Status %d, erwartet 200", res.StatusCode)
	}
	token := sessionCookieOf(t, res).Value
	id, err := lt.accounts.Authenticate(ctx, token)
	if err != nil {
		t.Fatalf("Sitzung nach der Anmeldung ungültig: %v", err)
	}
	out, err := lt.srv.Logout(context.WithValue(ctx, identityKey, id), api.LogoutRequestObject{})
	if err != nil {
		t.Fatal(err)
	}
	rec := httptest.NewRecorder()
	if err := out.VisitLogoutResponse(rec); err != nil {
		t.Fatal(err)
	}
	if rec.Code != http.StatusNoContent {
		t.Errorf("REQ-167-AC3: Abmelden antwortet mit %d, erwartet 204", rec.Code)
	}
	if c := sessionCookieOf(t, rec.Result()); c.Value != "" || c.MaxAge >= 0 {
		t.Errorf("REQ-167-AC3: Abmelden löscht das Sitzungscookie nicht: %+v", c)
	}
	if _, err := lt.accounts.Authenticate(ctx, token); !errors.Is(err, service.ErrUnauthenticated) {
		t.Errorf("REQ-167-AC3: die bisherige Sitzung gilt nach dem Abmelden weiter (Fehler %v)", err)
	}
	if lt.sessions() != 0 {
		t.Errorf("REQ-167-AC3: nach dem Abmelden bestehen %d Sitzungen, erwartet 0", lt.sessions())
	}
}

func TestREQ167AC2SperreNachZehnFehlversuchenFuerFuenfzehnMinuten(t *testing.T) {
	lt := newLoginTest(t)
	const blocked, other = "203.0.113.7", "203.0.113.8"
	start := lt.now

	// Neun Fehlversuche, dann eine erfolgreiche Anmeldung: Sie setzt die Zählung zurück.
	for i := 1; i <= 9; i++ {
		if res := lt.login(blocked, wrongPassword); res.StatusCode != http.StatusUnauthorized {
			t.Fatalf("Fehlversuch %d: Status %d, erwartet 401", i, res.StatusCode)
		}
	}
	if res := lt.login(blocked, loginPassword); res.StatusCode != http.StatusOK {
		t.Fatalf("Anmeldung nach 9 Fehlversuchen: Status %d, erwartet 200", res.StatusCode)
	}
	// Ohne Zurücksetzen wäre der zweite dieser zehn Fehlversuche bereits gesperrt (429 statt 401).
	for i := 1; i <= 10; i++ {
		if res := lt.login(blocked, wrongPassword); res.StatusCode != http.StatusUnauthorized {
			t.Fatalf("Fehlversuch %d nach erfolgreicher Anmeldung: Status %d, erwartet 401", i, res.StatusCode)
		}
	}

	// Zehn Fehlversuche innerhalb von 15 Minuten: Auch richtige Zugangsdaten werden abgewiesen.
	before := lt.sessions()
	res := lt.login(blocked, loginPassword)
	if res.StatusCode != http.StatusTooManyRequests {
		t.Fatalf("Anmeldung nach 10 Fehlversuchen: Status %d, erwartet 429", res.StatusCode)
	}
	if len(res.Cookies()) != 0 || lt.sessions() != before {
		t.Errorf("gesperrte Anmeldung setzt %d Cookies und ändert die Sitzungen von %d auf %d", len(res.Cookies()), before, lt.sessions())
	}
	if res := lt.login(other, loginPassword); res.StatusCode != http.StatusOK {
		t.Errorf("Anmeldung von einer anderen IP-Adresse: Status %d, erwartet 200", res.StatusCode)
	}

	lt.now = start.Add(loginWindow - time.Second)
	if res := lt.login(blocked, loginPassword); res.StatusCode != http.StatusTooManyRequests {
		t.Errorf("eine Sekunde vor Ablauf der 15 Minuten: Status %d, erwartet 429", res.StatusCode)
	}
	lt.now = start.Add(loginWindow)
	if res := lt.login(blocked, loginPassword); res.StatusCode != http.StatusOK {
		t.Errorf("nach Ablauf der 15 Minuten: Status %d, erwartet 200", res.StatusCode)
	}
}
