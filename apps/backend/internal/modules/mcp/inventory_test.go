package mcp

import (
	"fmt"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/furkanmeclis/messora-app-go/internal/api"
)

// inventoryDoc holds the inventory: "Every panel operation", one table per
// tag. The tables are the source; there is no second list in the code.
const inventoryDoc = "../../../../../docs/ASSISTANT.md"

const (
	stateTool    = "has a tool"
	statePlanned = "planned"
	stateOutside = "outside"
)

// inventoryRow is what the inventory says about one operation.
type inventoryRow struct {
	tag, state, note string
}

// panelOp is an operation a member's session can call.
type panelOp struct {
	tag, method, path string
}

var backticked = regexp.MustCompile("`([^`]+)`")

func codes(s string) []string {
	var out []string
	for _, m := range backticked.FindAllStringSubmatch(s, -1) {
		out = append(out, m[1])
	}
	return out
}

// parseInventory reads the tables of "## Every panel operation" and what is
// wrong with their form.
func parseInventory(doc string) (rows map[string]inventoryRow, problems []string) {
	rows = map[string]inventoryRow{}
	_, section, ok := strings.Cut(doc, "\n## Every panel operation\n")
	if !ok {
		return rows, []string{`no section "## Every panel operation"`}
	}
	section, _, _ = strings.Cut(section, "\n## ")
	tag := ""
	for line := range strings.Lines(section) {
		line = strings.TrimSpace(line)
		if t, ok := strings.CutPrefix(line, "#### "); ok {
			tag = t
			continue
		}
		if tag == "" || !strings.HasPrefix(line, "| `") {
			continue
		}
		cells := strings.Split(strings.Trim(line, "|"), "|")
		if len(cells) != 3 {
			problems = append(problems, fmt.Sprintf("%s: a row needs three cells: %s", tag, line))
			continue
		}
		row := inventoryRow{tag: tag, state: strings.TrimSpace(cells[1]), note: strings.TrimSpace(cells[2])}
		for _, op := range codes(cells[0]) {
			if _, dup := rows[op]; dup {
				problems = append(problems, op+": listed twice")
			}
			rows[op] = row
		}
	}
	return rows, problems
}

// panelOps are the API's operations a member's session can call, without the
// platform's administration.
func panelOps(t *testing.T) map[string]panelOp {
	t.Helper()
	spec, err := api.GetSpec()
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]panelOp{}
	for path, item := range spec.Paths.Map() {
		if path == "/platform" || strings.HasPrefix(path, "/platform/") {
			continue
		}
		for method, op := range item.Operations() {
			if len(op.Tags) == 0 || op.OperationID == "" {
				continue
			}
			tool := &Tool{}
			if op.Security != nil {
				tool.security = *op.Security
			}
			if len(tool.Permissions()) == 0 {
				continue // public, the sign-in pages' or an API key's only
			}
			out[lowerFirst(op.OperationID)] = panelOp{tag: op.Tags[0], method: method, path: path}
		}
	}
	return out
}

// lowerFirst undoes the generated spec's capital letter (ListContacts).
func lowerFirst(s string) string { return strings.ToLower(s[:1]) + s[1:] }

// alwaysOutside reports an operation that is never a tool and never planned
// as one, whatever its row says: deletions, sign-in and security, payment,
// keys, export files, members' rights.
func alwaysOutside(id string, op panelOp) bool {
	if op.method == http.MethodDelete {
		return true
	}
	for _, p := range []string{"/auth", "/oauth", "/billing", "/plan", "/api-keys", "/me/password", "/me/mfa", "/me/passkeys", "/me/sessions",
		"/me/devices", "/me/recognized-devices", "/me/identities", "/me/email", "/me/account-deletion", "/channels/meta-connection",
		"/channels/tech-provider", "/settings/smtp", "/departments/classifier", "/contact-exports", "/privacy/contact-exports", "/contacts/trash/erase"} {
		if op.path == p || strings.HasPrefix(op.path, p+"/") {
			return true
		}
	}
	if op.method != http.MethodGet && slices.ContainsFunc([]string{"/users", "/roles", "/invitations", "/approval-policies", "/privacy/"},
		func(p string) bool { return strings.HasPrefix(op.path, p) }) {
		return true
	}
	low := strings.ToLower(id)
	return slices.ContainsFunc([]string{"export", "download", "rotate", "password", "secret", "purchase", "checkout"},
		func(w string) bool { return strings.Contains(low, w) })
}

// checkInventory compares the inventory with the API's operations and the
// catalogue (tools: operation → tool names).
func checkInventory(rows map[string]inventoryRow, ops map[string]panelOp, tools map[string][]string) []string {
	var out []string
	bad := func(format string, a ...any) { out = append(out, fmt.Sprintf(format, a...)) }
	names := map[string]bool{}
	for _, list := range tools {
		for _, n := range list {
			names[n] = true
		}
	}
	for id, op := range ops {
		row, ok := rows[id]
		if !ok {
			bad("%s (%s %s) is missing: give it a tool, plan one, or say why it stays outside, under %q", id, op.method, op.path, op.tag)
			continue
		}
		if row.tag != op.tag {
			bad("%s is under %q, its tag is %q", id, row.tag, op.tag)
		}
		has := tools[id]
		if len(has) > 0 && row.state != stateTool {
			bad("%s has the tool %s, but its row says %q", id, strings.Join(has, ", "), row.state)
		}
		switch row.state {
		case stateTool:
			said := codes(row.note)
			slices.Sort(said)
			want := slices.Sorted(slices.Values(has))
			if !slices.Equal(said, want) {
				bad("%s: the row names %v, the catalogue has %v", id, said, want)
			}
		case statePlanned:
			for _, n := range codes(row.note) {
				if names[n] {
					bad("%s: %s is planned, but the catalogue has a tool of that name", id, n)
				}
			}
			if row.note == "" {
				bad("%s: name the planned tool, or the work that adds it", id)
			}
		case stateOutside:
			if len(row.note) < 15 {
				bad("%s: say why it stays outside", id)
			}
		default:
			bad("%s: unknown state %q", id, row.state)
		}
		if row.state != stateOutside && alwaysOutside(id, op) {
			bad("%s (%s %s) must stay outside", id, op.method, op.path)
		}
	}
	for id := range rows {
		if _, ok := ops[id]; !ok {
			bad("%s: the API has no such panel operation; remove the row", id)
		}
	}
	slices.Sort(out)
	return out
}

// Every operation a member can call in the panel is in the inventory of
// docs/ASSISTANT.md, with its tool, a plan or the reason it has none.
func TestEveryPanelOperationIsInTheInventory(t *testing.T) {
	doc, err := os.ReadFile(inventoryDoc)
	if err != nil {
		t.Fatal(err)
	}
	rows, problems := parseInventory(string(doc))
	tools := map[string][]string{}
	for _, tool := range catalogue(t).Tools() {
		tools[lowerFirst(tool.Op)] = append(tools[lowerFirst(tool.Op)], tool.Name)
	}
	ops := panelOps(t)
	if len(ops) < 400 {
		t.Fatalf("only %d panel operations found", len(ops))
	}
	for _, p := range append(problems, checkInventory(rows, ops, tools)...) {
		t.Errorf("docs/ASSISTANT.md, Every panel operation: %s", p)
	}
}

// The check itself finds what it is for.
func TestInventoryCheckFindsGaps(t *testing.T) {
	doc := "# x\n\n## Every panel operation\n\n#### contacts\n\n| Operation | State | Tool, or why not |\n|---|---|---|\n" +
		"| `listContacts` | has a tool | `search_contacts` |\n" +
		"| `getContact` | planned | `get_contact` |\n" +
		"| `goneOperation`, `mergeContact` | outside | a person decides about it |\n" +
		"| `deleteContact` | planned | `delete_contact` |\n" +
		"| `listTags` | outside | no |\n\n## Next\n\n| `notHere` | outside | another section's table |\n"
	rows, problems := parseInventory(doc)
	if len(problems) != 0 || len(rows) != 6 {
		t.Fatalf("rows %v, problems %v", rows, problems)
	}
	ops := map[string]panelOp{
		"listContacts":  {"contacts", "GET", "/contacts"},
		"getContact":    {"contacts", "GET", "/contacts/{contactId}"},
		"mergeContact":  {"other", "POST", "/contacts/{contactId}/merge"},
		"deleteContact": {"contacts", "DELETE", "/contacts/{contactId}"},
		"listTags":      {"contacts", "GET", "/tags"},
		"brandNew":      {"contacts", "GET", "/brand-new"},
	}
	got := strings.Join(checkInventory(rows, ops, map[string][]string{"listContacts": {"find_contacts"}, "getContact": {"get_contact"}}), "\n")
	for _, want := range []string{
		"brandNew (GET /brand-new) is missing",
		"goneOperation: the API has no such panel operation",
		"listContacts: the row names [search_contacts], the catalogue has [find_contacts]",
		"getContact has the tool get_contact, but its row says \"planned\"",
		"mergeContact is under \"contacts\", its tag is \"other\"",
		"deleteContact (DELETE /contacts/{contactId}) must stay outside",
		"listTags: say why it stays outside",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("not found: %s\nin:\n%s", want, got)
		}
	}
}
