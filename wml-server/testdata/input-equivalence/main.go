// Serves the production origin handler on an ephemeral loopback port until stdin closes.
package main

import (
	"fmt"
	"io"
	"log"
	"net/http/httptest"
	"os"

	"github.com/dills122/wap-labs/wml-server/internal/origin"
)

func main() {
	app, err := origin.New(origin.Config{})
	if err != nil {
		log.Fatal(err)
	}
	server := httptest.NewServer(app.Handler())
	defer server.Close()
	fmt.Println(server.URL)
	io.Copy(io.Discard, os.Stdin)
}
