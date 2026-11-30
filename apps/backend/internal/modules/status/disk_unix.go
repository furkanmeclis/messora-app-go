//go:build unix

package status

import "syscall"

// freeSpace is the percentage of path's file system available to
// unprivileged users.
func freeSpace(path string) (float64, bool) {
	var st syscall.Statfs_t
	if err := syscall.Statfs(path, &st); err != nil || st.Blocks == 0 {
		return 0, false
	}
	return float64(st.Bavail) / float64(st.Blocks) * 100, true
}
