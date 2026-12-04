package origin

import (
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestWireFormatFixtures(t *testing.T) {
	for _, tc := range []struct{ mode, mime, body string }{
		{"malformed", "application/vnd.wap.wmlc", "\x03\x01\x6a\x00"},
		{"unsupported", "application/json", `{"ok":true}`},
	} {
		t.Run(tc.mode, func(t *testing.T) {
			id := "wire-" + tc.mode + "-a1"
			path := "/e2e/navigation/" + id + "/" + tc.mode + ".wmlc"
			ordinary, _ := newTestApp(t, nil)
			if got := perform(ordinary.Handler(), http.MethodGet, path, "", ""); got.Code != http.StatusNotFound {
				t.Fatalf("ordinary origin exposed fixture: %d", got.Code)
			}
			app, _ := newTestApp(t, func(c *Config) {
				c.E2EFixtureMode = true
				c.OriginInstanceID = "wire-origin"
			})
			server := httptest.NewServer(app.Handler())
			defer server.Close()
			resp, err := server.Client().Get(server.URL + path)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()
			body, err := io.ReadAll(resp.Body)
			if err != nil || resp.StatusCode != http.StatusOK || resp.Header.Get("Content-Type") != tc.mime || string(body) != tc.body {
				t.Fatalf("unexpected response: status=%d MIME=%q body=%x err=%v", resp.StatusCode, resp.Header.Get("Content-Type"), body, err)
			}
			assertActionOracle(t, app, id, "navigation", 1, "success")
		})
	}
}
