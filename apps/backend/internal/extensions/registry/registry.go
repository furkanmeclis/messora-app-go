// Package registry reads and checks the extensions registry: the
// repository's extensions/ folder, one folder per extension
// (docs/EXTENSIONS.md §2, extensions/README.md). Load validates every
// folder against extensions/schema/*.schema.json and the registry's own
// rules (locale keys, guides, the icon, a content pack's items); Publish
// writes the folders into extension_versions, where the API and the panel
// read them.
package registry

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"regexp"
	"slices"
	"sort"
	"strconv"
	"strings"

	"github.com/santhosh-tekuri/jsonschema/v6"
	"go.yaml.in/yaml/v4"
)

// Languages are the panel's languages, in the order texts fall back:
// a language an extension lacks reads English.
var Languages = []string{"tr", "en", "de", "fr", "it", "es"}

// Required are the languages every extension must have.
var Required = []string{"tr", "en"}

// Fallback is the language a missing text falls back to.
const Fallback = "en"

const (
	schemaDir   = "schema"
	maxIconSize = 32 << 10
	maxFileSize = 1 << 20
)

// Schema file names in schema/.
const (
	SchemaManifest = "extension.schema.json"
	SchemaPrivacy  = "privacy.schema.json"
	SchemaContent  = "content.schema.json"
)

var keyRe = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{1,39}$`)

// Extension is one checked registry folder.
type Extension struct {
	Key, Version, Kind, Runtime string
	Categories                  []string
	// Requires are the extension keys that must be installed and active
	// first (a sub-extension names its main one); Package is the main
	// extension a sub-extension is shown with ("" for none; requires[0]
	// when set).
	Requires []string
	Package  string
	// Bundled: a content pack the main app ships and publishes itself,
	// like the built-ins (bundled: true; the ready automations).
	Bundled bool
	// Manifest, Privacy and Content are extension.yaml, privacy.yaml and
	// content.yaml as JSON (Content is {} without one).
	Manifest, Privacy, Content json.RawMessage
	PrivacyVersion             int64
	// Locales are the texts per language; Guides the guide per language
	// (Markdown).
	Locales map[string]map[string]string
	Guides  map[string]string
	// Icon is the SVG source of assets.icon ("" without one).
	Icon string
	// Hash is the SHA-256 of every file of the folder (paths and contents).
	Hash string
}

// Text returns the locale key's text in lang, else in English, else the key.
func (e Extension) Text(lang, key string) string {
	if v, ok := e.Locales[lang][key]; ok && v != "" {
		return v
	}
	if v, ok := e.Locales[Fallback][key]; ok && v != "" {
		return v
	}
	return key
}

// schemas are the compiled registry schemas.
type schemas struct{ manifest, privacy, content *jsonschema.Schema }

func compileSchemas(fsys fs.FS) (schemas, error) {
	c := jsonschema.NewCompiler()
	var out schemas
	for _, s := range []struct {
		file string
		dst  **jsonschema.Schema
	}{{SchemaManifest, &out.manifest}, {SchemaPrivacy, &out.privacy}, {SchemaContent, &out.content}} {
		raw, err := fs.ReadFile(fsys, path.Join(schemaDir, s.file))
		if err != nil {
			return out, fmt.Errorf("registry: %w", err)
		}
		doc, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
		if err != nil {
			return out, fmt.Errorf("registry: %s: %w", s.file, err)
		}
		url := "urn:messora:extensions:schema:" + s.file
		if err := c.AddResource(url, doc); err != nil {
			return out, fmt.Errorf("registry: %s: %w", s.file, err)
		}
		if *s.dst, err = c.Compile(url); err != nil {
			return out, fmt.Errorf("registry: %s: %w", s.file, err)
		}
	}
	return out, nil
}

// LoadDir is Load on a directory of the file system.
func LoadDir(dir string) ([]Extension, error) { return Load(os.DirFS(dir)) }

// Load reads and checks every extension folder of the registry fsys (the
// extensions/ folder: schema/ and one folder per extension). Every problem
// of every folder is reported, joined; the extensions come sorted by key.
func Load(fsys fs.FS) ([]Extension, error) {
	sch, err := compileSchemas(fsys)
	if err != nil {
		return nil, err
	}
	entries, err := fs.ReadDir(fsys, ".")
	if err != nil {
		return nil, fmt.Errorf("registry: %w", err)
	}
	var out []Extension
	var errs []error
	for _, e := range entries {
		if !e.IsDir() || e.Name() == schemaDir || strings.HasPrefix(e.Name(), ".") {
			continue
		}
		ext, err := loadOne(fsys, e.Name(), sch)
		if err != nil {
			errs = append(errs, fmt.Errorf("%s: %w", e.Name(), err))
			continue
		}
		out = append(out, ext)
	}
	errs = append(errs, checkRequires(out)...)
	if len(errs) > 0 {
		return nil, errors.Join(errs...)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Key < out[j].Key })
	return out, nil
}

// readYAML decodes a YAML file into JSON-compatible values.
func readYAML(fsys fs.FS, name string) (any, []byte, error) {
	raw, err := fs.ReadFile(fsys, name)
	if err != nil {
		return nil, nil, err
	}
	var v any
	if err := yaml.Unmarshal(raw, &v); err != nil {
		return nil, nil, fmt.Errorf("%s: %w", path.Base(name), err)
	}
	j, err := json.Marshal(v)
	if err != nil {
		return nil, nil, fmt.Errorf("%s: %w", path.Base(name), err)
	}
	return v, j, nil
}

// validate checks raw (JSON) against a schema.
func validate(s *jsonschema.Schema, name string, raw []byte) error {
	inst, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	if err := s.Validate(inst); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	return nil
}

func loadOne(fsys fs.FS, dir string, sch schemas) (Extension, error) {
	sub, err := fs.Sub(fsys, dir)
	if err != nil {
		return Extension{}, err
	}
	var errs []error
	fail := func(err error) { errs = append(errs, err) }

	_, manifestJSON, err := readYAML(sub, "extension.yaml")
	if err != nil {
		return Extension{}, err
	}
	if err := validate(sch.manifest, "extension.yaml", manifestJSON); err != nil {
		return Extension{}, err
	}
	var m manifest
	if err := json.Unmarshal(manifestJSON, &m); err != nil {
		return Extension{}, fmt.Errorf("extension.yaml: %w", err)
	}
	if m.Key != dir {
		fail(fmt.Errorf("extension.yaml: key %q is not the folder name", m.Key))
	}
	if !keyRe.MatchString(dir) {
		fail(fmt.Errorf("the folder name is not a valid key"))
	}
	if m.Runtime == RuntimeBuiltin && m.Kind != "addon" {
		fail(fmt.Errorf("extension.yaml: runtime builtin is for kind addon only, not %q", m.Kind))
	}
	if m.Bundled && (m.Kind != "content" || m.Runtime != RuntimeNone) {
		fail(fmt.Errorf("extension.yaml: bundled is for kind content with runtime none only"))
	}
	if slices.Contains(m.Requires, m.Key) {
		fail(fmt.Errorf("extension.yaml: requires names the extension itself"))
	}
	if m.Package != "" && (len(m.Requires) == 0 || m.Requires[0] != m.Package) {
		fail(fmt.Errorf("extension.yaml: package %q must be the first key of requires", m.Package))
	}

	_, privacyJSON, err := readYAML(sub, "privacy.yaml")
	if err != nil {
		return Extension{}, err
	}
	if err := validate(sch.privacy, "privacy.yaml", privacyJSON); err != nil {
		return Extension{}, err
	}
	var p privacy
	if err := json.Unmarshal(privacyJSON, &p); err != nil {
		return Extension{}, fmt.Errorf("privacy.yaml: %w", err)
	}

	ext := Extension{Key: m.Key, Version: m.Version, Kind: m.Kind, Runtime: m.Runtime, Categories: m.Categories,
		Requires: m.Requires, Package: m.Package, Bundled: m.Bundled,
		Manifest: manifestJSON, Privacy: privacyJSON, Content: json.RawMessage("{}"), PrivacyVersion: p.Version,
		Locales: map[string]map[string]string{}, Guides: map[string]string{}}

	// Locales: tr and en required, the others optional; every key of
	// another language is one of English.
	for _, lang := range Languages {
		raw, err := fs.ReadFile(sub, "locales/"+lang+".json")
		if errors.Is(err, fs.ErrNotExist) {
			if slices.Contains(Required, lang) {
				fail(fmt.Errorf("locales/%s.json is required", lang))
			}
			continue
		}
		if err != nil {
			return Extension{}, err
		}
		texts := map[string]string{}
		if err := json.Unmarshal(raw, &texts); err != nil {
			fail(fmt.Errorf("locales/%s.json: %w (an object of strings)", lang, err))
			continue
		}
		ext.Locales[lang] = texts
	}
	if en := ext.Locales[Fallback]; en != nil {
		for lang, texts := range ext.Locales {
			for k, v := range texts {
				if _, ok := en[k]; !ok {
					fail(fmt.Errorf("locales/%s.json: key %q is not in en.json", lang, k))
				}
				if strings.TrimSpace(v) == "" {
					fail(fmt.Errorf("locales/%s.json: %q is empty", lang, k))
				}
			}
		}
	}
	points, err := ParseContributions(manifestJSON)
	if err != nil {
		return Extension{}, fmt.Errorf("extension.yaml: %w", err)
	}
	if err := checkPoints(points); err != nil {
		fail(fmt.Errorf("extension.yaml: %w", err))
	}
	keys := append(m.localeKeys(), p.localeKeys()...)
	for _, key := range append(keys, points.localeKeys()...) {
		for _, lang := range Required {
			if texts := ext.Locales[lang]; texts != nil {
				if _, ok := texts[key]; !ok {
					fail(fmt.Errorf("locales/%s.json: key %q is missing", lang, key))
				}
			}
		}
	}

	// Guides: docs/<lang>/guide.md, tr and en required.
	for _, lang := range Languages {
		raw, err := fs.ReadFile(sub, "docs/"+lang+"/guide.md")
		if errors.Is(err, fs.ErrNotExist) {
			if slices.Contains(Required, lang) {
				fail(fmt.Errorf("docs/%s/guide.md is required", lang))
			}
			continue
		}
		if err != nil {
			return Extension{}, err
		}
		if strings.TrimSpace(string(raw)) == "" {
			fail(fmt.Errorf("docs/%s/guide.md is empty", lang))
		}
		ext.Guides[lang] = string(raw)
	}

	// The icon: an SVG without scripts, at most 32 KiB.
	if m.Assets.Icon != "" {
		raw, err := fs.ReadFile(sub, m.Assets.Icon)
		switch {
		case err != nil:
			fail(fmt.Errorf("assets.icon: %w", err))
		case len(raw) > maxIconSize:
			fail(fmt.Errorf("assets.icon: larger than 32 KiB"))
		case !bytes.Contains(raw, []byte("<svg")):
			fail(fmt.Errorf("assets.icon: not an SVG"))
		case unsafeSVG(raw):
			fail(fmt.Errorf("assets.icon: scripts, event handlers and external references are not allowed"))
		default:
			ext.Icon = string(raw)
		}
	}

	// A content pack's items.
	if m.Content != "" {
		_, contentJSON, err := readYAML(sub, m.Content)
		if err != nil {
			return Extension{}, err
		}
		if err := validate(sch.content, m.Content, contentJSON); err != nil {
			return Extension{}, err
		}
		if err := checkContent(contentJSON); err != nil {
			fail(fmt.Errorf("%s: %w", m.Content, err))
		}
		ext.Content = contentJSON
		if err := checkPreviews(m.Previews, contentJSON); err != nil {
			fail(fmt.Errorf("extension.yaml: %w", err))
		}
	}

	hash, err := Hash(sub)
	if err != nil {
		return Extension{}, err
	}
	ext.Hash = hash
	if len(errs) > 0 {
		return Extension{}, errors.Join(errs...)
	}
	return ext, nil
}

// Runtimes of a manifest: code in the messora-extensions service, no code
// (content packs), code in the main app (the modules sold as add-ons,
// published by the main app).
const (
	RuntimeService = "service"
	RuntimeNone    = "none"
	RuntimeBuiltin = "builtin"
)

// checkRequires checks the requires of the loaded extensions against each
// other: every key is in the registry and no chain of requires comes back
// to where it started. (A key requiring itself was refused per folder.)
func checkRequires(exts []Extension) []error {
	req := map[string][]string{}
	for _, e := range exts {
		req[e.Key] = e.Requires
	}
	var errs []error
	for _, e := range exts {
		for _, k := range e.Requires {
			if _, ok := req[k]; !ok {
				errs = append(errs, fmt.Errorf("%s: requires %q, which is not in the registry", e.Key, k))
			}
		}
	}
	// Depth-first search in key order; a key met again while still on the
	// path closes a cycle, reported once from the first of its keys the
	// search reached.
	const (
		unseen = iota
		onPath
		done
	)
	state := map[string]int{}
	var path []string
	var visit func(k string)
	visit = func(k string) {
		state[k] = onPath
		path = append(path, k)
		for _, next := range req[k] {
			switch state[next] {
			case onPath:
				if next == k {
					continue // refused per folder
				}
				i := slices.Index(path, next)
				errs = append(errs, fmt.Errorf("%s: requires form a cycle: %s", next, strings.Join(append(slices.Clone(path[i:]), next), " → ")))
			case unseen:
				if _, ok := req[next]; ok {
					visit(next)
				}
			}
		}
		path = path[:len(path)-1]
		state[k] = done
	}
	keys := make([]string, 0, len(req))
	for k := range req {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	for _, k := range keys {
		if state[k] == unseen {
			visit(k)
		}
	}
	return errs
}

// ConfigField is one field a workspace fills in for an installed
// extension: a connection field or a setting. Sensitive fields are never
// read or edited by the assistant: every connection field, and a setting
// that says sensitive: true.
type ConfigField struct {
	Key, Type, Label string
	// Connection is true for a connection field, false for a setting.
	Connection bool
	Sensitive  bool
}

// ConfigFields lists a stored manifest's connection fields, then its
// settings, in manifest order.
func ConfigFields(manifestJSON json.RawMessage) ([]ConfigField, error) {
	var m struct {
		Connection *struct {
			Fields []struct {
				Key   string `json:"key"`
				Type  string `json:"type"`
				Label string `json:"label"`
			} `json:"fields"`
		} `json:"connection"`
		Settings []struct {
			Key       string `json:"key"`
			Type      string `json:"type"`
			Label     string `json:"label"`
			Sensitive bool   `json:"sensitive"`
		} `json:"settings"`
	}
	if err := json.Unmarshal(manifestJSON, &m); err != nil {
		return nil, fmt.Errorf("registry: manifest: %w", err)
	}
	var out []ConfigField
	if m.Connection != nil {
		for _, f := range m.Connection.Fields {
			out = append(out, ConfigField{Key: f.Key, Type: f.Type, Label: f.Label, Connection: true, Sensitive: true})
		}
	}
	for _, f := range m.Settings {
		out = append(out, ConfigField{Key: f.Key, Type: f.Type, Label: f.Label, Sensitive: f.Sensitive})
	}
	return out, nil
}

var svgUnsafe = regexp.MustCompile(`(?i)<script|<foreignobject|\son[a-z]+\s*=|javascript:|(?:xlink:)?href\s*=\s*["'](?:https?:|//)`)

func unsafeSVG(raw []byte) bool { return svgUnsafe.Match(raw) }

// Preview sections a manifest may opt into (extension.yaml previews): the
// content pack's items the Market shows in full before installing.
const (
	PreviewAutomations = "automations"
	PreviewTemplates   = "templates"
	PreviewTags        = "tags"
	PreviewSegments    = "segments"
)

// Previews are the preview sections a stored manifest opts into; none
// without the field (the default) or when it does not decode.
func Previews(manifestJSON json.RawMessage) []string {
	var m struct {
		Previews []string `json:"previews"`
	}
	if json.Unmarshal(manifestJSON, &m) != nil {
		return nil
	}
	return m.Previews
}

// checkPreviews refuses a preview of a section the pack has no items in.
func checkPreviews(previews []string, contentJSON json.RawMessage) error {
	if len(previews) == 0 {
		return nil
	}
	c, err := ParseContent(contentJSON)
	if err != nil {
		return err
	}
	count := map[string]int{PreviewAutomations: len(c.Automations), PreviewTemplates: len(c.Templates),
		PreviewTags: len(c.Tags), PreviewSegments: len(c.Segments)}
	var errs []error
	for _, p := range previews {
		if count[p] == 0 {
			errs = append(errs, fmt.Errorf("previews: %q but the content has no %s", p, p))
		}
	}
	return errors.Join(errs...)
}

// Hash is the SHA-256 of every file below fsys: each file's slash path and
// content, in path order. Any change to the folder changes it.
func Hash(fsys fs.FS) (string, error) {
	var files []string
	err := fs.WalkDir(fsys, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !d.IsDir() {
			files = append(files, p)
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	sort.Strings(files)
	h := sha256.New()
	for _, f := range files {
		raw, err := fs.ReadFile(fsys, f)
		if err != nil {
			return "", err
		}
		if len(raw) > maxFileSize {
			return "", fmt.Errorf("%s is larger than 1 MiB", f)
		}
		h.Write([]byte(f + "\x00" + strconv.Itoa(len(raw)) + "\x00"))
		h.Write(raw)
	}
	return hex.EncodeToString(h.Sum(nil)), nil
}

// manifest is what the registry reads of extension.yaml (the schema
// checked the rest).
type manifest struct {
	Key        string   `json:"key"`
	Version    string   `json:"version"`
	Kind       string   `json:"kind"`
	Runtime    string   `json:"runtime"`
	Categories []string `json:"categories"`
	Requires   []string `json:"requires"`
	Package    string   `json:"package"`
	Bundled    bool     `json:"bundled"`
	Name       string   `json:"name"`
	Summary    string   `json:"summary"`
	Desc       string   `json:"description"`
	Content    string   `json:"content"`
	Previews   []string `json:"previews"`
	Assets     struct {
		Icon string `json:"icon"`
	} `json:"assets"`
	Plans struct {
		Visible []string `json:"visible"`
	} `json:"plans"`
	Pricing []struct {
		Model string `json:"model"`
	} `json:"pricing"`
	Connection *struct {
		Fields []labelled `json:"fields"`
	} `json:"connection"`
	Settings    []labelled  `json:"settings"`
	Contributes contributed `json:"contributes"`
}

// contributed are the labels of the extension points, which are lists; a
// point that is an object (store) has none.
type contributed map[string][]labelled

func (c *contributed) UnmarshalJSON(b []byte) error {
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(b, &raw); err != nil {
		return err
	}
	*c = contributed{}
	for k, v := range raw {
		if len(v) == 0 || v[0] != '[' {
			continue
		}
		var l []labelled
		if err := json.Unmarshal(v, &l); err != nil {
			return err
		}
		(*c)[k] = l
	}
	return nil
}

type labelled struct {
	Label string `json:"label"`
	Help  string `json:"help"`
	// SourceFields are a field_mapping setting's fields.
	SourceFields []labelled `json:"source_fields"`
}

func (m manifest) localeKeys() []string {
	keys := []string{m.Name, m.Summary, m.Desc}
	add := func(l []labelled) {
		for _, f := range l {
			for _, k := range []string{f.Label, f.Help} {
				if k != "" {
					keys = append(keys, k)
				}
			}
		}
	}
	if m.Connection != nil {
		add(m.Connection.Fields)
	}
	add(m.Settings)
	for _, s := range m.Settings {
		add(s.SourceFields)
	}
	for _, l := range m.Contributes {
		add(l)
	}
	return keys
}

// privacy is privacy.yaml.
type privacy struct {
	Version int64  `json:"version"`
	Role    string `json:"role"`
	Flows   []struct {
		ID          string   `json:"id"`
		Direction   string   `json:"direction"`
		Data        []string `json:"data"`
		Purpose     string   `json:"purpose"`
		Optional    bool     `json:"optional"`
		Destination *struct {
			Location string `json:"location"`
		} `json:"destination"`
	} `json:"flows"`
	Stored []struct {
		Data      []string `json:"data"`
		Form      string   `json:"form"`
		Retention string   `json:"retention"`
		Purpose   string   `json:"purpose"`
	} `json:"stored_by_messora"`
	NotDone        []string `json:"not_done"`
	Responsibility string   `json:"responsibility"`
	Subprocessor   bool     `json:"subprocessor"`
}

func (p privacy) localeKeys() []string {
	keys := []string{p.Role, p.Responsibility}
	keys = append(keys, p.NotDone...)
	for _, f := range p.Flows {
		keys = append(keys, f.Purpose)
		if f.Destination != nil && f.Destination.Location != "" {
			keys = append(keys, f.Destination.Location)
		}
	}
	for _, s := range p.Stored {
		if s.Purpose != "" {
			keys = append(keys, s.Purpose)
		}
	}
	return keys
}
