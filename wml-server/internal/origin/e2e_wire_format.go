package origin

import "net/http"

func (a *App) e2eMalformedWBXML(w http.ResponseWriter, r *http.Request) {
	if !a.e2eFailureResponse(w, r) {
		return
	}
	// Complete HTTP body containing only a WBXML header, with no document element.
	_, _ = w.Write([]byte{0x03, 0x01, 0x6a, 0x00})
	a.setE2EActionPhase(r.PathValue("actionID"), "success")
}

func (a *App) e2eUnsupportedMIME(w http.ResponseWriter, r *http.Request) {
	if !a.e2eFailureResponse(w, r) {
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write([]byte(`{"ok":true}`))
	a.setE2EActionPhase(r.PathValue("actionID"), "success")
}
