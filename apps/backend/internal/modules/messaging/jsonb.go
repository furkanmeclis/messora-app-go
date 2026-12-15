package messaging

import (
	"bytes"
	"strconv"
	"unicode/utf16"
)

// storableJSON is JSON text b without what PostgreSQL's jsonb refuses: the
// character U+0000, halves of a surrogate pair and bytes that are not
// UTF-8. Chats contain them, and Meta sends some events once: a body that
// cannot be stored would be lost.
func storableJSON(b []byte) []byte {
	b = bytes.ToValidUTF8(b, []byte("�"))
	if !bytes.Contains(b, []byte(`\u`)) {
		return b
	}
	out := make([]byte, 0, len(b))
	for i := 0; i < len(b); {
		if b[i] != '\\' || i+1 == len(b) {
			out = append(out, b[i])
			i++
			continue
		}
		r, ok := escapedUnit(b[i:])
		switch {
		case !ok: // \n, \" or an escaped backslash, which takes its pair along
			out = append(out, b[i], b[i+1])
			i += 2
		case r == 0:
			i += 6
		case utf16.IsSurrogate(r):
			if low, ok := escapedUnit(b[i+6:]); ok && utf16.DecodeRune(r, low) != '�' {
				out = append(out, b[i:i+12]...)
				i += 12
				continue
			}
			i += 6
		default:
			out = append(out, b[i:i+6]...)
			i += 6
		}
	}
	return out
}

// escapedUnit is the UTF-16 code unit of the \uXXXX escape b starts with.
func escapedUnit(b []byte) (rune, bool) {
	if len(b) < 6 || b[0] != '\\' || b[1] != 'u' {
		return 0, false
	}
	n, err := strconv.ParseUint(string(b[2:6]), 16, 16)
	return rune(n), err == nil
}
