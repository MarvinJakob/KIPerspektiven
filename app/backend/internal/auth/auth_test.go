package auth

import (
	"testing"
	"time"
)

// Unit-Tests zu REQ-167-AC2 (Ticket #167): Sperre nach Fehlversuchen je IP-Adresse. Sollwerte aus app/README.md,
// Abschnitt Sicherheit („Nach 10 Fehlversuchen von einer IP-Adresse sperrt das Backend weitere Versuche für
// 15 Minuten“), und aus Ticket #138 (Zählung und Zurücksetzen). Die Uhr ist gesteuert; Argon2 läuft hier nicht.
// Den Weg über den Anmelde-Handler prüft app/backend/internal/http/auth_test.go.

const (
	maxFailures = 10
	window      = 15 * time.Minute
)

type limiterTest struct {
	t   *testing.T
	l   *Limiter
	now time.Time
}

func newLimiterTest(t *testing.T) *limiterTest {
	lt := &limiterTest{t: t, now: time.Date(2026, 12, 8, 9, 0, 0, 0, time.UTC)}
	lt.l = NewLimiter(maxFailures, window).WithClock(func() time.Time { return lt.now })
	return lt
}

// fail meldet n zugelassene Versuche der Adresse als Fehlversuch.
func (lt *limiterTest) fail(ip string, n int) {
	lt.t.Helper()
	for i := 1; i <= n; i++ {
		attempt, ok := lt.l.Reserve(ip)
		if !ok {
			lt.t.Fatalf("Fehlversuch %d von %s wurde nicht zugelassen", i, ip)
		}
		attempt.Count()
	}
}

// allowed meldet, ob ein weiterer Versuch zugelassen wird, und gibt ihn ohne Ergebnis wieder frei.
func (lt *limiterTest) allowed(ip string) bool {
	attempt, ok := lt.l.Reserve(ip)
	if ok {
		attempt.Cancel()
	}
	return ok
}

func TestREQ167AC2ZehnFehlversucheSperrenNurDieseAdresse(t *testing.T) {
	lt := newLimiterTest(t)
	lt.fail("203.0.113.7", maxFailures-1)
	if !lt.allowed("203.0.113.7") {
		t.Fatal("nach 9 Fehlversuchen muss der zehnte Versuch zugelassen sein")
	}
	lt.fail("203.0.113.7", 1)
	if lt.allowed("203.0.113.7") {
		t.Error("nach 10 Fehlversuchen ist ein weiterer Versuch derselben Adresse zugelassen")
	}
	if !lt.allowed("203.0.113.8") {
		t.Error("eine andere Adresse ist nach den Fehlversuchen der ersten gesperrt")
	}
}

func TestREQ167AC2SperreEndetFuenfzehnMinutenNachDemErstenFehlversuch(t *testing.T) {
	lt := newLimiterTest(t)
	start := lt.now
	// Die Fehlversuche verteilen sich über neun Minuten; das Zeitfenster beginnt mit dem ersten.
	for i := 0; i < maxFailures; i++ {
		lt.now = start.Add(time.Duration(i) * time.Minute)
		lt.fail("203.0.113.7", 1)
	}
	lt.now = start.Add(window - time.Second)
	if lt.allowed("203.0.113.7") {
		t.Error("eine Sekunde vor Ablauf der 15 Minuten ist die Adresse nicht mehr gesperrt")
	}
	lt.now = start.Add(window)
	if !lt.allowed("203.0.113.7") {
		t.Error("nach 15 Minuten ist die Adresse weiterhin gesperrt")
	}
	// Nach Ablauf beginnt die Zählung neu: Erst zehn weitere Fehlversuche sperren wieder.
	lt.fail("203.0.113.7", maxFailures-1)
	if !lt.allowed("203.0.113.7") {
		t.Error("nach Ablauf und 9 neuen Fehlversuchen ist die Adresse gesperrt")
	}
}

func TestREQ167AC2ErfolgSetztDieFehlversucheZurueck(t *testing.T) {
	lt := newLimiterTest(t)
	lt.fail("203.0.113.7", maxFailures-1)
	success, ok := lt.l.Reserve("203.0.113.7")
	if !ok {
		t.Fatal("die Anmeldung nach 9 Fehlversuchen wurde nicht zugelassen")
	}
	success.Reset()
	// Ohne Zurücksetzen wäre die Adresse nach dem ersten dieser Fehlversuche gesperrt.
	lt.fail("203.0.113.7", maxFailures-1)
	if !lt.allowed("203.0.113.7") {
		t.Error("nach erfolgreicher Anmeldung und 9 neuen Fehlversuchen ist die Adresse gesperrt")
	}
	lt.fail("203.0.113.7", 1)
	if lt.allowed("203.0.113.7") {
		t.Error("10 Fehlversuche nach der erfolgreichen Anmeldung sperren die Adresse nicht")
	}
}
