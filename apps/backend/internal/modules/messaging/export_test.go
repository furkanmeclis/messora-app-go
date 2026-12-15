package messaging

import "time"

// ExpireCeilings makes th look every number's ceiling up again.
func ExpireCeilings(th *Throttle) {
	th.mu.Lock()
	defer th.mu.Unlock()
	for k, c := range th.cache {
		c.expires = time.Time{}
		th.cache[k] = c
	}
}
