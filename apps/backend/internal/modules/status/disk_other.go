//go:build !unix

package status

func freeSpace(string) (float64, bool) { return 0, false }
