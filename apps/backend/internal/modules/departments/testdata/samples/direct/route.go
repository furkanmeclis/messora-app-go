// route.go (Go 1.22 or newer, no packages)
package main

import (
	"cmp"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var secret = os.Getenv("MESSORA_SECRET")

// Example data. Look the order up in your own ERP or database instead.
var orders = map[string]string{"10482": "returned", "10517": "shipped"}

var orderNumber = regexp.MustCompile("[0-9]{5,}")

// Request is the part of the request this service reads.
type Request struct {
	Conversation struct{ ID string }
	Messages     []struct{ Text string }
}

func chooseDepartment(req Request) string {
	var text strings.Builder
	for _, m := range req.Messages {
		text.WriteString(m.Text + " ")
	}
	if orders[orderNumber.FindString(text.String())] == "returned" {
		return "returns"
	}
	return "support"
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
func verify(secret, header string, body []byte) bool {
	var t string
	var signatures []string
	for _, part := range strings.Split(header, ",") {
		key, value, _ := strings.Cut(strings.TrimSpace(part), "=")
		switch key {
		case "t":
			t = value
		case "v1":
			signatures = append(signatures, value)
		}
	}
	sent, err := strconv.ParseInt(t, 10, 64)
	if err != nil || time.Since(time.Unix(sent, 0)).Abs() > 5*time.Minute {
		return false // older than 5 minutes: a replay
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(t + "."))
	mac.Write(body)
	want := hex.EncodeToString(mac.Sum(nil))
	for _, signature := range signatures {
		if hmac.Equal([]byte(signature), []byte(want)) {
			return true
		}
	}
	return false
}

func handle(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body) // verify the raw bytes, then parse them
	if err != nil || !verify(secret, r.Header.Get("Messora-Signature"), body) {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	var req Request
	if err := json.Unmarshal(body, &req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"department": chooseDepartment(req)})
}

func main() {
	if secret == "" {
		log.Fatal("Set MESSORA_SECRET")
	}
	http.HandleFunc("/", handle)
	log.Fatal(http.ListenAndServe(":"+cmp.Or(os.Getenv("PORT"), "8080"), nil))
}
