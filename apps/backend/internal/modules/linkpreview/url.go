// Package linkpreview reads what a web page says about itself (title,
// description, picture) for the links in chat messages.
//
// The addresses come from strangers, so a fetch goes through safehttp
// (public addresses only, checked when the socket is dialled and on every
// redirect), without cookies or credentials, with limits for time, size,
// redirects and content type. Links that carry a credential in their query
// (presigned object store addresses, access tokens …) are never requested:
// a request could use them up, and would hand them on. Pictures are
// decoded, scaled and encoded again; nothing of the page is passed through
// as it came.
//
// Callers must not log the addresses: they can be private.
package linkpreview

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/url"
	"regexp"
	"strings"
)

// maxURL is the longest address that is looked up.
const maxURL = 2000

// link is an http(s) address in a text, without trailing punctuation: the
// same rule as the panel's and the app's (parseWhatsApp).
var link = regexp.MustCompile(`https?://[^\s<>"']*[^\s<>"'.,;:!?)\]]`)

// First returns the address whose preview a text shows: its first link, as
// WhatsApp does. False without a link, and for one that is not looked up.
func First(text string) (string, bool) {
	raw := link.FindString(text)
	if raw == "" || len(raw) > maxURL {
		return "", false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || allow(u) != nil {
		return "", false
	}
	return raw, true
}

// Hash identifies an address without storing it. The fragment never
// reaches the server, so it does not make another page.
func Hash(raw string) string {
	raw, _, _ = strings.Cut(raw, "#")
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

// secretParams are query parameters that authorise whoever has the link.
var secretParams = map[string]bool{
	"signature": true, "sig": true, "hmac": true, "key-pair-id": true, "policy": true, "awsaccesskeyid": true, "googleaccessid": true,
	"token": true, "access_token": true, "refresh_token": true, "id_token": true, "auth_token": true, "authtoken": true, "auth": true,
	"jwt": true, "session": true, "session_id": true, "sessionid": true, "sid": true, "ticket": true, "otp": true, "oobcode": true,
	"password": true, "passwd": true, "pwd": true, "pass": true, "secret": true, "client_secret": true, "api_key": true, "apikey": true,
	"invite_token": true, "reset_token": true, "reset_password_token": true, "confirmation_token": true, "verification_token": true,
}

var errPort = errors.New("only ports 80 and 443 are allowed")

var errCredentials = errors.New("the address carries credentials")

// allow refuses addresses that are not requested. It runs for the link,
// for every redirect and for the picture.
func allow(u *url.URL) error {
	if p := u.Port(); p != "" && p != "80" && p != "443" {
		return errPort
	}
	if u.User != nil {
		return errCredentials
	}
	// Split by hand: url.ParseQuery drops pairs it finds malformed.
	for pair := range strings.FieldsFuncSeq(u.RawQuery, func(r rune) bool { return r == '&' || r == ';' }) {
		name, _, _ := strings.Cut(pair, "=")
		if d, err := url.QueryUnescape(name); err == nil {
			name = d
		}
		name = strings.ToLower(name)
		if secretParams[name] || strings.HasPrefix(name, "x-amz-") || strings.HasPrefix(name, "x-goog-") || strings.HasPrefix(name, "x-oss-") {
			return errCredentials
		}
	}
	return nil
}
