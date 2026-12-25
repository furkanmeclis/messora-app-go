package extract

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"runtime/debug"
	"syscall"
	"time"
)

// Command is the messora sub-command that reads one file (internal: the
// worker starts it).
const Command = "extract-text"

// The limits of the child process.
const (
	childMemory  = 256 << 20
	childSeconds = 30
	// MaxFile is the largest file that is read.
	MaxFile = 20 << 20
)

type result struct {
	Text  Text   `json:"text"`
	Error string `json:"error,omitempty"`
}

var codes = map[string]error{"type": ErrType, "broken": ErrBroken, "password": ErrPassword, "empty": ErrEmpty, "too_big": ErrTooBig}

// Child reads the file on standard input as type args[0] and writes the
// result to standard output, under its own memory and processor limits.
func Child(args []string) error {
	debug.SetMemoryLimit(childMemory * 3 / 4)
	debug.SetMaxStack(64 << 20)
	if limitMemory {
		if err := syscall.Setrlimit(syscall.RLIMIT_DATA, &syscall.Rlimit{Cur: childMemory, Max: childMemory}); err != nil {
			return fmt.Errorf("extract: memory limit: %w", err)
		}
	}
	if err := syscall.Setrlimit(syscall.RLIMIT_CPU, &syscall.Rlimit{Cur: childSeconds, Max: childSeconds}); err != nil {
		return fmt.Errorf("extract: time limit: %w", err)
	}
	if len(args) != 1 {
		return errors.New("usage: messora " + Command + " <content type> < file")
	}
	st, err := os.Stdin.Stat()
	if err != nil {
		return err
	}
	var out result
	t, err := file(os.Stdin, st.Size(), args[0])
	out.Text = t
	if err != nil {
		for code, e := range codes {
			if errors.Is(err, e) {
				out.Error = code
			}
		}
		if out.Error == "" {
			return err
		}
	}
	return json.NewEncoder(os.Stdout).Encode(out)
}

// executable is the program that Child runs in: this one.
var executable = os.Executable

// Run reads f, a file of type mime, in a child process. The child gets no
// environment (no secrets) and only the open file.
func Run(ctx context.Context, f *os.File, mime string) (Text, error) {
	exe, err := executable()
	if err != nil {
		return Text{}, err
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return Text{}, err
	}
	ctx, cancel := context.WithTimeout(ctx, (childSeconds+15)*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, exe, Command, mime) //nolint:gosec // G204: this program itself; mime is one of our constants
	cmd.Env = []string{"GOMAXPROCS=1", "GOTRACEBACK=none"}
	cmd.Stdin = f
	// JSON may write a character as six bytes.
	out := &limited{max: 6*(MaxText+4*MaxTitle) + 1024}
	cmd.Stdout = out
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil && !errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return Text{}, ctx.Err() // the worker stops
		}
		var ee *exec.ExitError
		if errors.As(err, &ee) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return Text{}, ErrTooBig
		}
		return Text{}, fmt.Errorf("extract: start: %w", err)
	}
	var r result
	if err := json.Unmarshal(out.b.Bytes(), &r); err != nil {
		return Text{}, ErrBroken
	}
	if r.Error != "" {
		if e := codes[r.Error]; e != nil {
			return Text{}, e
		}
		return Text{}, ErrBroken
	}
	return r.Text, nil
}

// limited keeps at most max bytes and fails on more.
type limited struct {
	b   bytes.Buffer
	max int
}

func (l *limited) Write(p []byte) (int, error) {
	if l.b.Len()+len(p) > l.max {
		return 0, errors.New("extract: too much output")
	}
	return l.b.Write(p)
}
