package feedback

import (
	"slices"

	"github.com/furkanmeclis/messora-app-go/internal/platform/entitlements"
	"github.com/furkanmeclis/messora-app-go/internal/shared/principal"
)

// Locales are the panel's languages, in the order they are edited in.
var Locales = []string{"tr", "en", "de", "fr", "it", "es"}

// module is a part of Messora people are asked about: a section of the panel
// or a Market extension.
type module struct {
	key string
	// permission opens it ("" for every member).
	permission string
	// extension must be active in the workspace ("" for the panel's own).
	extension string
	// counted: the clients report its use, so it can be missing ("Why did
	// you not use it?"). The others are asked about only when chosen.
	counted bool
}

// modules are what people may give feedback on, most used first. The web's
// and the app's counting use the same keys. They have no names here: the
// panel and the app call a module what their menus call it, so a renamed
// module is renamed in the questions too.
var modules = []module{
	{key: "inbox", permission: "conversations.read", counted: true},
	{key: "contacts", permission: "contacts.read", counted: true},
	{key: "campaigns", permission: "campaigns.read", counted: true},
	{key: "templates", permission: "templates.read", counted: true},
	{key: "automations", permission: "automations.read", counted: true},
	{key: "library", permission: "library.read", counted: true},
	{key: "ai-assistant", extension: "ai-assistant", counted: true},
	{key: "ai-agents", permission: "ai.read", extension: "ai-agents", counted: true},
	{key: "ai-knowledge", permission: "knowledge.read", extension: "ai-knowledge", counted: true},
	{key: "departments", permission: "departments.read", extension: "departments", counted: true},
	{key: "tickets", permission: "tickets.read", extension: "departments-tickets", counted: true},
	{key: "public-api", permission: "api_keys.manage", extension: "public-api"},
	{key: "webhooks", permission: "webhooks.manage", extension: "webhooks"},
	{key: "mcp", extension: "mcp"},
	{key: "iys", permission: "iys.read", extension: "iys"},
	{key: "woocommerce", permission: "commerce.read", extension: "woocommerce"},
	{key: "clickfix", permission: "extensions.manage", extension: "clickfix"},
	{key: "twenty", permission: "contact_cards.read", extension: "twenty"},
	{key: "easytrade-crm", permission: "contact_cards.read", extension: "easytrade-crm"},
}

// partOf are the Market extensions that are no module of their own: they
// add to one that is listed, or are ready contents installed once.
var partOf = map[string]string{
	"departments-notes": "departments", "departments-sla": "departments", "ecommerce-starter": "",
}

func moduleOf(key string) (module, bool) {
	i := slices.IndexFunc(modules, func(m module) bool { return m.key == key })
	if i < 0 {
		return module{}, false
	}
	return modules[i], true
}

// open reports whether p may use m in a workspace on plan.
func (m module) open(p *principal.Principal, plan entitlements.Plan) bool {
	if m.permission != "" && !p.Has(m.permission) {
		return false
	}
	if m.extension == "" {
		return true
	}
	// A plan without the extension system decides by feature; what never
	// was a feature is not there.
	if plan.Extensions == nil {
		f, ok := entitlements.MainFeature(m.extension)
		return ok && plan.Has(f)
	}
	return plan.Extension(m.extension) == entitlements.ExtActive
}

// language is l when the panel has it, else English.
func language(l string) string {
	if len(l) > 2 {
		l = l[:2]
	}
	if slices.Contains(Locales, l) {
		return l
	}
	return "en"
}
