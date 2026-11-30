package storage

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/s3"
)

// ErrListUnsupported is returned by List for a store that cannot list its
// objects.
var ErrListUnsupported = errors.New("storage: listing is not supported")

// lister is implemented by stores that can enumerate their objects.
type lister interface {
	list(ctx context.Context, prefix string, fn func(Info) error) error
}

// List calls fn for every object whose key starts with prefix (a tenant's
// objects: TenantPrefix(id)), in no particular order. The prefix must be a
// valid key prefix ending in "/". fn's error stops the walk and is
// returned. Info carries the key and size (and the type where the backend
// knows it without another request).
func List(ctx context.Context, st Store, prefix string, fn func(Info) error) error {
	if !strings.HasSuffix(prefix, "/") || ValidateKey(strings.TrimSuffix(prefix, "/")) != nil {
		return fmt.Errorf("%w: prefix %q", ErrInvalidKey, prefix)
	}
	l, ok := st.(lister)
	if !ok {
		return ErrListUnsupported
	}
	return l.list(ctx, prefix, fn)
}

// list implements lister: the files under the prefix's directory, without
// the metadata sidecars.
func (l *Local) list(ctx context.Context, prefix string, fn func(Info) error) error {
	dir := filepath.Join(l.root, filepath.FromSlash(strings.TrimSuffix(prefix, "/")))
	err := filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				return nil
			}
			return err
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if d.IsDir() || strings.HasSuffix(p, metaSuffix) {
			return nil
		}
		rel, err := filepath.Rel(l.root, p)
		if err != nil {
			return err
		}
		key := filepath.ToSlash(rel)
		if ValidateKey(key) != nil {
			return nil // not an object (a staging file)
		}
		st, err := d.Info()
		if err != nil {
			if errors.Is(err, os.ErrNotExist) {
				return nil
			}
			return err
		}
		return fn(l.info(key, p, st))
	})
	return err
}

// list implements lister (ListObjectsV2, page by page).
func (s *S3) list(ctx context.Context, prefix string, fn func(Info) error) error {
	p := s3.NewListObjectsV2Paginator(s.client, &s3.ListObjectsV2Input{Bucket: aws.String(s.bucket), Prefix: aws.String(prefix)})
	for p.HasMorePages() {
		page, err := p.NextPage(ctx)
		if err != nil {
			return fmt.Errorf("storage: list %s: %w", prefix, err)
		}
		for _, o := range page.Contents {
			key := aws.ToString(o.Key)
			if ValidateKey(key) != nil {
				continue
			}
			if err := fn(Info{Key: key, Size: aws.ToInt64(o.Size), ModTime: aws.ToTime(o.LastModified), ETag: aws.ToString(o.ETag)}); err != nil {
				return err
			}
		}
	}
	return nil
}
