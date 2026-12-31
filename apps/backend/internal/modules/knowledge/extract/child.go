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
	if len(args) != 1 && (len(args) != 2 || args[1] != documentMode) {
		return errors.New("usage: messora " + Command + " <content type> [" + documentMode + "] < file")
	}
	st, err := os.Stdin.Stat()
	if err != nil {
		return err
	}
	if len(args) == 2 {
		var out documentResult
		out.Document, err = document(os.Stdin, st.Size(), args[0])
		if out.Error = codeOf(err); err != nil && out.Error == "" {
			return err
		}
		return json.NewEncoder(os.Stdout).Encode(out)
	}
	var out result
	t, err := file(os.Stdin, st.Size(), args[0])
	out.Text = t
	if out.Error = codeOf(err); err != nil && out.Error == "" {
		return err
	}
	return json.NewEncoder(os.Stdout).Encode(out)
}

// documentMode is the second argument of a child that reads a Document.
const documentMode = "document"

// codeOf is how the child tells err ("" = none of the known ones).
func codeOf(err error) string {
	for code, e := range codes {
		if errors.Is(err, e) {
			return code
		}
	}
	return ""
}

// executable is the program that Child runs in: this one.
var executable = os.Executable

// Run reads f, a file of type mime, in a child process. The child gets no
// environment (no secrets) and only the open file.
func Run(ctx context.Context, f *os.File, mime string) (Text, error) {
	var t Text
	// JSON may write a character as six bytes.
	err := child(ctx, f, mime, "", 6*(MaxText+4*MaxTitle)+1024, func(b []byte) (string, error) {
		var r result
		err := json.Unmarshal(b, &r)
		t = r.Text
		return r.Error, err
	})
	if err != nil {
		return Text{}, err
	}
	return t, nil
}

// child runs the child process on f and hands its answer, at most limit
// bytes, to decode, which returns the error's code.
func child(ctx context.Context, f *os.File, mime, mode string, limit int, decode func([]byte) (string, error)) error {
	exe, err := executable()
	if err != nil {
		return err
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, (childSeconds+15)*time.Second)
	defer cancel()
	args := []string{Command, mime}
	if mode != "" {
		args = append(args, mode)
	}
	cmd := exec.CommandContext(ctx, exe, args...) //nolint:gosec // G204: this program itself; the arguments are our constants
	cmd.Env = []string{"GOMAXPROCS=1", "GOTRACEBACK=none"}
	cmd.Stdin = f
	out := &limited{max: limit}
	cmd.Stdout = out
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil && !errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return ctx.Err() // the worker stops
		}
		var ee *exec.ExitError
		if errors.As(err, &ee) || errors.Is(ctx.Err(), context.DeadlineExceeded) {
			return ErrTooBig
		}
		return fmt.Errorf("extract: start: %w", err)
	}
	code, err := decode(out.b.Bytes())
	if err != nil {
		return ErrBroken
	}
	if code != "" {
		if e := codes[code]; e != nil {
			return e
		}
		return ErrBroken
	}
	return nil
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
