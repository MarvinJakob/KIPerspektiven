package httpserver

import (
	"testing"

	"ki-web/backend/internal/service"
)

// Unit-Test zu REQ-141-AC5 (Ticket #141): Die Vorschau-Schnittstelle verlangt eine Sitzung mit
// Redaktionsberechtigung. Sollwert ist die Rollentabelle aus #64: Themenartikel für Redakteur und Admin.
func TestREQ141AC5VorschauNurMitRedaktionsberechtigung(t *testing.T) {
	const path = "/api/admin/articles/preview"
	if !needsSession(path) {
		t.Errorf("REQ-141-AC5: %s muss eine Sitzung verlangen", path)
	}
	cases := []struct {
		roles service.Roles
		want  bool
	}{
		{service.Roles{service.RoleEditor}, true},
		{service.Roles{service.RoleAdmin}, true},
		{service.Roles{service.RoleEditor, service.RoleMarketing}, true},
		{service.Roles{service.RoleMarketing}, false},
		{service.Roles{}, false},
	}
	for _, c := range cases {
		if got := allowed("POST", path, c.roles); got != c.want {
			t.Errorf("REQ-141-AC5: POST %s mit %v: erlaubt=%v, erwartet %v", path, c.roles, got, c.want)
		}
	}
}
