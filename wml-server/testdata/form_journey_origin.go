// Standalone fixture for the Chromium form journey. The parent owns stdin.
package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"

	"github.com/dills122/wap-labs/wml-server/internal/origin"
)

func main() {
	app, err := origin.New(origin.Config{E2EFixtureMode: true, OriginInstanceID: "form-journey"})
	if err != nil {
		panic(err)
	}
	decks := http.NewServeMux()
	decks.Handle("/", app.Handler())
	decks.HandleFunc("GET /unicode", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/vnd.wap.wml")
		http.ServeFile(w, r, os.Args[2])
	})
	decks.HandleFunc("POST /echo", func(w http.ResponseWriter, r *http.Request) {
		raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1024))
		message := "Unexpected submission"
		if err == nil && r.Header.Get("Content-Type") == "application/x-www-form-urlencoded" && string(raw) == "sample=x%C3%A9%F0%9F%98%80" {
			message = "Exact UTF-8 submission received"
		}
		w.Header().Set("Content-Type", "text/vnd.wap.wml")
		fmt.Fprintf(w, `<?xml version="1.0"?>
<!DOCTYPE wml PUBLIC "-//WAPFORUM//DTD WML 1.3//EN" "http://www.wapforum.org/DTD/wml13.dtd">
<wml><card id="receipt" title="Receipt"><p>%s</p></card></wml>`, message)
	})

	mux := http.NewServeMux()
	mux.Handle("/deck/", http.StripPrefix("/deck", decks))
	mux.Handle("/", http.FileServer(http.Dir(os.Args[1])))
	web := httptest.NewServer(mux)
	defer web.Close()
	internal := httptest.NewServer(app.InternalHandler())
	defer internal.Close()
	fmt.Println(web.URL, internal.URL)
	io.Copy(io.Discard, os.Stdin)
}
