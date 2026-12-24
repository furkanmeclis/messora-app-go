package library

import (
	"context"
	"strings"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/furkanmeclis/messora-app-go/internal/db"
	"github.com/furkanmeclis/messora-app-go/internal/modules/audit"
	"github.com/furkanmeclis/messora-app-go/internal/shared/apperr"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

const (
	maxFolderPath = 120
	// maxFolders bounds the folder tree the panel shows.
	maxFolders = 1000
)

// Folder is a folder of the library as the viewer sees it.
type Folder struct {
	Path    string
	Files   int64
	CanEdit bool
}

// Folders lists the folders: created ones and those only files name.
func (s *Service) Folders(ctx context.Context) ([]Folder, error) {
	rows, err := s.q.ListMediaFolders(ctx, viewer(ctx))
	if err != nil {
		return nil, err
	}
	manage := managesLibrary(ctx)
	out := make([]Folder, len(rows))
	for i, r := range rows {
		out[i] = Folder{Path: r.Path, Files: r.Files, CanEdit: manage || (r.CreatedBy != nil && *r.CreatedBy == viewer(ctx))}
	}
	return out, nil
}

// CreateFolder creates an empty folder.
func (s *Service) CreateFolder(ctx context.Context, path string) (Folder, error) {
	path, err := folderPath("path", path)
	if err != nil {
		return Folder{}, err
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := q.LockMediaFolders(ctx); err != nil {
			return err
		}
		if err := s.folderFree(ctx, q, path); err != nil {
			return err
		}
		n, err := q.CountMediaFolders(ctx)
		if err != nil {
			return err
		}
		if n >= maxFolders {
			return apperr.Validation("path", "The library holds at most 1000 folders.")
		}
		var by *uuid.UUID
		if v := viewer(ctx); v != uuid.Nil {
			by = &v
		}
		if _, err := q.InsertMediaFolder(ctx, db.InsertMediaFolderParams{Path: path, CreatedBy: by}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "library.folder_create", EntityType: "media_folder", Changes: map[string]any{"path": path}})
	})
	return Folder{Path: path, CanEdit: true}, err
}

// RenameFolder renames or moves a folder with its files and subfolders.
func (s *Service) RenameFolder(ctx context.Context, path, newPath string) (Folder, error) {
	newPath, err := folderPath("new_path", newPath)
	if err != nil {
		return Folder{}, err
	}
	if strings.HasPrefix(newPath, path+"/") {
		return Folder{}, apperr.Validation("new_path", "A folder cannot be moved into itself.")
	}
	err = s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := q.LockMediaFolders(ctx); err != nil {
			return err
		}
		st, err := s.editableFolder(ctx, q, path)
		if err != nil || newPath == path {
			return err
		}
		if err := s.folderFree(ctx, q, newPath); err != nil {
			return err
		}
		if int(st.Longest)-utf8.RuneCountInString(path)+utf8.RuneCountInString(newPath) > maxFolderPath {
			return apperr.Validation("new_path", "A folder with its parents is at most 120 characters.")
		}
		if err := q.RenameMediaFolders(ctx, db.RenameMediaFoldersParams{Path: path, NewPath: newPath}); err != nil {
			return err
		}
		if err := q.RenameMediaAssetFolders(ctx, db.RenameMediaAssetFoldersParams{Path: path, NewPath: newPath}); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "library.folder_rename", EntityType: "media_folder",
			Changes: map[string]any{"path": path, "new_path": newPath}})
	})
	return Folder{Path: newPath, CanEdit: true}, err
}

// DeleteFolder removes a folder and its subfolders. Their files are kept:
// they go to the folder above.
func (s *Service) DeleteFolder(ctx context.Context, path string) error {
	return s.tx(ctx, func(_ pgx.Tx, q *db.Queries) error {
		if err := q.LockMediaFolders(ctx); err != nil {
			return err
		}
		if _, err := s.editableFolder(ctx, q, path); err != nil {
			return err
		}
		parent := ""
		if i := strings.LastIndex(path, "/"); i > 0 {
			parent = path[:i]
		}
		n, err := q.MoveMediaFolderFiles(ctx, db.MoveMediaFolderFilesParams{Path: path, NewPath: parent})
		if err != nil {
			return err
		}
		if err := q.DeleteMediaFolders(ctx, path); err != nil {
			return err
		}
		return audit.Record(ctx, q, audit.Entry{Action: "library.folder_delete", EntityType: "media_folder",
			Changes: map[string]any{"path": path, "files_moved": n}})
	})
}

// editableFolder checks that a folder is there and that the caller may
// change it: a library manager any, others one they created while nothing
// of somebody else is inside.
func (s *Service) editableFolder(ctx context.Context, q *db.Queries, path string) (db.MediaFolderStateRow, error) {
	st, err := q.MediaFolderState(ctx, db.MediaFolderStateParams{Path: path, Viewer: viewer(ctx)})
	if err != nil {
		return st, err
	}
	if path == "" || !st.Present {
		return st, apperr.NotFound("Folder not found in the library.")
	}
	if managesLibrary(ctx) {
		return st, nil
	}
	if !st.Mine || st.Others {
		return st, apperr.Forbidden("FORBIDDEN", "Only a library manager can change a folder with other people's files or folders.")
	}
	return st, nil
}

func (s *Service) folderFree(ctx context.Context, q *db.Queries, path string) error {
	st, err := q.MediaFolderState(ctx, db.MediaFolderStateParams{Path: path, Viewer: viewer(ctx)})
	if err != nil {
		return err
	}
	if st.Present {
		return apperr.Conflict("CONFLICT", "There is already a folder with this name.")
	}
	return nil
}

func managesLibrary(ctx context.Context) bool {
	p := principal.From(ctx)
	return p != nil && p.Has("library.manage")
}

// folderPath cleans the path of a folder to create; it cannot be empty.
func folderPath(field, path string) (string, error) {
	path, err := cleanFolder(path)
	if err != nil {
		return "", err
	}
	if path == "" {
		return "", apperr.Validation(field, "A folder name is required.")
	}
	return path, nil
}
