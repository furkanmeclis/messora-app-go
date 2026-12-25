//go:build race

package extract

// The race detector reserves far more memory than the limit allows.
const limitMemory = false
