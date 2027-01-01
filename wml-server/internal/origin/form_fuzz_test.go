package origin

import (
	"encoding/xml"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"unicode"
)

// Even a rejected form must be a usable deck. An empty PIN forces a retry
// without registering a user, regardless of the text sent by the handset.
func FuzzFormRetryDeck(f *testing.F) {
	for _, name := range []string{"", "  Zoë & 李  ", `O'Neil <"A+B">`, "a\rb", "a\x00b", "\xff", "\uffff"} {
		f.Add(name)
	}
	f.Fuzz(func(t *testing.T, name string) {
		if len(name) > 256 {
			return
		}
		app, _ := newTestApp(t, nil)
		body := url.Values{"username": {name}, "pin": {""}}.Encode()
		// XML 1.0 permits tab, LF and CR but excludes other C0 controls
		// and the two noncharacters at the end of the BMP.
		want := strings.Map(func(r rune) rune {
			if (r < 0x20 && r != '\t' && r != '\n' && r != '\r') || r == 0xfffe || r == 0xffff {
				return unicode.ReplacementChar
			}
			return r
		}, strings.TrimSpace(name))
		for _, form := range []string{"login", "register"} {
			response := perform(app.Handler(), http.MethodPost, "/"+form+"?s=1", body, "application/x-www-form-urlencoded")
			if response.Code != http.StatusOK {
				t.Fatalf("%s retry returned status %d", form, response.Code)
			}
			var deck struct {
				XMLName xml.Name `xml:"wml"`
				Card    struct {
					ID     string `xml:"id,attr"`
					Inputs []struct {
						Name  string `xml:"name,attr"`
						Value string `xml:"value,attr"`
					} `xml:"p>input"`
				} `xml:"card"`
			}
			if err := xml.Unmarshal(response.Body.Bytes(), &deck); err != nil {
				t.Fatalf("%s returned unreadable WML: %v", form, err)
			}
			inputs := deck.Card.Inputs
			if deck.Card.ID != form || len(inputs) != 2 || inputs[0].Name != "username" ||
				inputs[0].Value != want || inputs[1].Name != "pin" || inputs[1].Value != "" {
				t.Fatalf("%s retry with prefill %q got %+v", form, want, deck.Card)
			}
		}
	})
}
