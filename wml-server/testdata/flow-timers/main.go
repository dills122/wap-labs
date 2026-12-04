// Test-only launcher for the real WML origin. Each process owns its port and gate.
package main

import (
	"bufio"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"

	"github.com/dills122/wap-labs/wml-server/internal/origin"
)

func main() {
	app, err := origin.New(origin.Config{})
	if err != nil {
		panic(err)
	}
	wml13, err := origin.New(origin.Config{DTDVersion: "1.3"})
	if err != nil {
		panic(err)
	}
	handler := app.Handler()
	v13 := wml13.Handler()
	release := make(chan struct{}, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Has("held") {
			select {
			case <-release:
			case <-r.Context().Done():
				return
			}
		}
		if r.URL.Query().Has("wml13") {
			v13.ServeHTTP(w, r)
			return
		}
		handler.ServeHTTP(w, r)
	}))
	fmt.Println(server.URL)
	scanner := bufio.NewScanner(os.Stdin)
	for scanner.Scan() {
		if scanner.Text() == "release" {
			release <- struct{}{}
		}
	}
	server.CloseClientConnections()
	server.Close()
}
