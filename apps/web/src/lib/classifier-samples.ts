/**
 * What Departments › own system shows a developer: the request Messora
 * sends, the answer it takes, and services in four languages that verify
 * the signature and answer.
 *
 * Nothing here may drift from the backend. classifier-samples.test.ts writes
 * these texts to apps/backend/internal/modules/departments/testdata/samples
 * and to the help article; the Go tests there compare the examples with the
 * real request type and run every service against a request signed by the
 * real code. After a change here: UPDATE_SAMPLES=1 npm run test:unit
 */

export type ClassifierMode = 'direct' | 'webhook';

export const SAMPLE_LANGUAGES = ['node', 'php', 'python', 'go'] as const;
export type SampleLanguage = (typeof SAMPLE_LANGUAGES)[number];

export const SAMPLE_LABELS: Record<SampleLanguage, string> = {
    node: 'Node.js',
    php: 'PHP',
    python: 'Python',
    go: 'Go',
};

/** The file each sample is saved as. */
export const SAMPLE_FILES: Record<SampleLanguage, string> = {
    node: 'route.mjs',
    php: 'route.php',
    python: 'route.py',
    go: 'route.go',
};

/** The event of webhook mode and the scope its answer needs. */
export const ROUTING_EVENT = 'conversation.routing_requested';
export const ROUTE_SCOPE = 'conversations.route';

/** The limits the page names, as the backend has them (the Go test compares). */
export const LIMITS = {
    messages: 10,
    previousDepartments: 10,
    responseKB: 64,
    noteCharacters: 1000,
    breakerFailures: 5,
    breakerMinutes: 5,
    overlapHours: 24,
    replyCapSeconds: 15,
} as const;

export type SampleDepartment = {
    id: string;
    code: string;
    name: string;
    is_default?: boolean;
};

const RETURNS =
    /[iİ]ade|return|refund|retour|\bres[oi]\b|rimbors|rembours|devol|r[üu]cks|r[üu]ckg/i;

/**
 * The two departments the samples choose between: one for returned orders
 * (by its name or code, else the first that is not the default) and the
 * default one for the rest.
 */
export function sampleDepartments<T extends SampleDepartment>(
    departments: readonly T[],
): { returns: T; rest: T } | null {
    const rest = departments.find((d) => d.is_default) ?? departments[0];
    if (!rest) return null;
    const others = departments.filter((d) => d !== rest);
    const returns =
        others.find((d) => RETURNS.test(d.code) || RETURNS.test(d.name)) ??
        others[0] ??
        rest;
    return { returns, rest };
}

/** The contact fields typed on the form: trimmed, each once, in order. */
export function contactFields(text: string): string[] {
    return [
        ...new Set(
            text
                .split(',')
                .map((f) => f.trim())
                .filter(Boolean),
        ),
    ];
}

export type ExampleInput = {
    mode: ClassifierMode;
    text: string;
    sendPhone: boolean;
    fields: readonly string[];
    waitSeconds: number;
    departments: readonly SampleDepartment[];
};

const CONVERSATION_ID = '01a20000-0000-7000-8000-000000000001';
const CREATED_AT = '2026-12-22T09:30:04Z';

/** The body Messora sends, with the settings of the form. */
export function exampleRequest(o: ExampleInput): object {
    const brief = ({ id, code, name }: SampleDepartment) => ({
        id,
        code,
        name,
    });
    const chosen = sampleDepartments(o.departments);
    const request = {
        messages: [
            {
                id: '01a20000-0000-7000-8000-000000000002',
                text: o.text,
                type: 'text',
                media_type: null,
            },
        ],
        conversation: {
            id: CONVERSATION_ID,
            receiving_number: '+90 850 000 00 00',
            reopened: false,
            last_closed_at: null,
        },
        contact: {
            id: '01a20000-0000-7000-8000-000000000003',
            name: 'Ayşe Örnek',
            ...(o.sendPhone ? { phone: '+905550000000' } : {}),
            tags: ['vip'],
            custom_fields: Object.fromEntries(
                // Go writes a map's keys in this order.
                [...o.fields].sort().map((f) => [f, 'C-1042']),
            ),
            language: 'tr',
        },
        previous_departments: chosen
            ? [
                  {
                      department: brief(chosen.rest),
                      from: '2026-11-02T10:00:00Z',
                      to: '2026-11-03T08:00:00Z',
                  },
              ]
            : [],
        departments: o.departments.map(brief),
    };
    if (o.mode === 'direct') return request;
    return {
        id: '01a20000-0000-7000-8000-000000000004',
        type: ROUTING_EVENT,
        version: 1,
        created_at: CREATED_AT,
        data: {
            ...request,
            answer_before: new Date(
                Date.parse(CREATED_AT) + o.waitSeconds * 1000,
            )
                .toISOString()
                .replace('.000Z', 'Z'),
        },
    };
}

/** The answer of both modes. */
export function exampleAnswer(code: string): object {
    return {
        department: code,
        assignee: 'ayse@example.com',
        note: 'Order 10482 was returned',
    };
}

export const pretty = (v: unknown) => JSON.stringify(v, null, 2);

export type SampleInput = {
    /** The code for a returned order, and the code for everything else. */
    returns: string;
    rest: string;
    /** The workspace's API address (…/api/v1). */
    apiBase: string;
};

/** A complete service in one language: save it, set the secret, run it. */
export function sampleService(
    language: SampleLanguage,
    mode: ClassifierMode,
    o: SampleInput,
): string {
    return SERVICES[language][mode](o).trimStart();
}

/** How the sample is started. */
export function runCommand(
    language: SampleLanguage,
    mode: ClassifierMode,
): string {
    const start = {
        node: 'node route.mjs',
        php: 'php -S 0.0.0.0:8080 route.php',
        python: 'python3 route.py',
        go: 'go run route.go',
    }[language];
    const env = [
        'MESSORA_SECRET=mcls_…',
        ...(mode === 'webhook'
            ? ['MESSORA_WEBHOOK_SECRET=whsec_…', 'MESSORA_API_KEY=msk_live_…']
            : []),
    ];
    return [...env, start].join(' \\\n  ');
}

/** 'text' as one word of a POSIX shell. */
const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;

/** Direct mode: the example request, signed, sent to the service. */
export function curlRequest(url: string, request: object): string {
    return `
SECRET='mcls_…'
BODY=${quote(JSON.stringify(request))}
T=$(date +%s)
SIGNATURE=$(printf '%s.%s' "$T" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')
curl ${quote(url)} \\
  -H 'Content-Type: application/json' \\
  -H "Messora-Signature: t=$T,v1=$SIGNATURE" \\
  --data-binary "$BODY"
`.trim();
}

/** Webhook mode: the API call that sends the answer. */
export function curlAnswer(apiBase: string, code: string): string {
    return `
curl -X POST ${quote(`${apiBase}/conversations/${CONVERSATION_ID}/route`)} \\
  -H 'Authorization: Bearer msk_live_…' \\
  -H 'Content-Type: application/json' \\
  --data-binary ${quote(JSON.stringify(exampleAnswer(code)))}
`.trim();
}

// ── Node.js ────────────────────────────────────────────────────────────────

const nodeCore = (o: SampleInput) => `
// Example data. Look the order up in your own ERP or database instead.
const orders = { 10482: 'returned', 10517: 'shipped' };

function chooseDepartment(request) {
  const text = request.messages.map((message) => message.text).join(' ');
  const [number] = text.match(/[0-9]{5,}/) ?? [];
  return orders[number] === 'returned' ? '${o.returns}' : '${o.rest}';
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
function verify(secret, header, body) {
  const parts = (header ?? '').split(',').map((part) => part.trim().split('='));
  const t = parts.find(([key]) => key === 't')?.[1];
  const age = Math.abs(Date.now() / 1000 - Number(t));
  if (!(age <= 300)) return false; // older than 5 minutes: a replay
  const want = createHmac('sha256', secret).update(t + '.').update(body).digest();
  return parts.some(([key, value]) => {
    const got = Buffer.from(key === 'v1' ? (value ?? '') : '', 'hex');
    return got.length === want.length && timingSafeEqual(got, want);
  });
}
`;

const node = {
    direct: (o: SampleInput) => `
// route.mjs (Node.js 18 or newer, no packages)
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const SECRET = process.env.MESSORA_SECRET;
if (!SECRET) throw new Error('Set MESSORA_SECRET');
${nodeCore(o)}
createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks); // verify the raw bytes, then parse them
  if (!verify(SECRET, req.headers['messora-signature'], body)) {
    res.writeHead(401).end();
    return;
  }
  const department = chooseDepartment(JSON.parse(body));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ department }));
}).listen(process.env.PORT ?? 8080);
`,
    webhook: (o: SampleInput) => `
// route.mjs (Node.js 18 or newer, no packages)
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const API = '${o.apiBase}';
const { MESSORA_SECRET, MESSORA_WEBHOOK_SECRET, MESSORA_API_KEY } = process.env;
if (!MESSORA_SECRET || !MESSORA_WEBHOOK_SECRET || !MESSORA_API_KEY) {
  throw new Error('Set MESSORA_SECRET, MESSORA_WEBHOOK_SECRET and MESSORA_API_KEY');
}
${nodeCore(o)}
// Sends the answer. 409 means it came too late or was answered already.
async function answer(request) {
  const res = await fetch(API + '/conversations/' + request.conversation.id + '/route', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + MESSORA_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ department: chooseDepartment(request) }),
  });
  if (!res.ok) console.error('Messora answered', res.status, await res.text());
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = Buffer.concat(chunks); // verify the raw bytes, then parse them
  const signature = req.headers['messora-signature'];
  if (verify(MESSORA_WEBHOOK_SECRET, signature, body)) {
    // A real event: accept it at once, then answer through the API.
    res.writeHead(204).end();
    const event = JSON.parse(body);
    if (event.type === '${ROUTING_EVENT}') {
      answer(event.data).catch(console.error);
    }
  } else if (verify(MESSORA_SECRET, signature, body)) {
    // The panel's test: the bare request, answered in the response.
    const department = chooseDepartment(JSON.parse(body));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ department }));
  } else {
    res.writeHead(401).end();
  }
}).listen(process.env.PORT ?? 8080);
`,
};

// ── PHP ────────────────────────────────────────────────────────────────────

const phpCore = (o: SampleInput) => `
function choose_department(array $request): string
{
    // Example data. Look the order up in your own ERP or database instead.
    $orders = ['10482' => 'returned', '10517' => 'shipped'];
    $text = implode(' ', array_column($request['messages'], 'text'));
    $number = preg_match('/[0-9]{5,}/', $text, $match) ? $match[0] : '';
    return ($orders[$number] ?? '') === 'returned' ? '${o.returns}' : '${o.rest}';
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
function verify(string $secret, string $header, string $body): bool
{
    $t = '';
    $signatures = [];
    foreach (explode(',', $header) as $part) {
        [$key, $value] = array_pad(explode('=', trim($part), 2), 2, '');
        if ($key === 't') $t = $value;
        if ($key === 'v1') $signatures[] = $value;
    }
    if (abs(time() - (int) $t) > 300) return false; // older than 5 minutes: a replay
    $want = hash_hmac('sha256', $t . '.' . $body, $secret);
    foreach ($signatures as $signature) {
        if (hash_equals($want, $signature)) return true;
    }
    return false;
}
`;

const php = {
    direct: (o: SampleInput) => `
<?php
// route.php (PHP 8 or newer, no packages)
$secret = getenv('MESSORA_SECRET');
if (!$secret) {
    http_response_code(500);
    exit('Set MESSORA_SECRET');
}
${phpCore(o)}
$body = file_get_contents('php://input'); // verify the raw bytes, then parse them
if (!verify($secret, $_SERVER['HTTP_MESSORA_SIGNATURE'] ?? '', $body)) {
    http_response_code(401);
    exit;
}
header('Content-Type: application/json');
echo json_encode(['department' => choose_department(json_decode($body, true))]);
`,
    webhook: (o: SampleInput) => `
<?php
// route.php (PHP 8 or newer, no packages)
const API = '${o.apiBase}';
$secret = getenv('MESSORA_SECRET');
$webhookSecret = getenv('MESSORA_WEBHOOK_SECRET');
$apiKey = getenv('MESSORA_API_KEY');
if (!$secret || !$webhookSecret || !$apiKey) {
    http_response_code(500);
    exit('Set MESSORA_SECRET, MESSORA_WEBHOOK_SECRET and MESSORA_API_KEY');
}
${phpCore(o)}
// Sends the answer. 409 means it came too late or was answered already.
function answer(array $request, string $apiKey): void
{
    $url = API . '/conversations/' . $request['conversation']['id'] . '/route';
    $sent = @file_get_contents($url, false, stream_context_create(['http' => [
        'method' => 'POST',
        'header' => ['Authorization: Bearer ' . $apiKey, 'Content-Type: application/json'],
        'content' => json_encode(['department' => choose_department($request)]),
        'timeout' => 5,
    ]]));
    if ($sent === false) error_log('Messora answered: ' . error_get_last()['message']);
}

$body = file_get_contents('php://input'); // verify the raw bytes, then parse them
$signature = $_SERVER['HTTP_MESSORA_SIGNATURE'] ?? '';
if (verify($webhookSecret, $signature, $body)) {
    // A real event: accept it, and answer through the API.
    http_response_code(204);
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
    $event = json_decode($body, true);
    if ($event['type'] === '${ROUTING_EVENT}') answer($event['data'], $apiKey);
} elseif (verify($secret, $signature, $body)) {
    // The panel's test: the bare request, answered in the response.
    header('Content-Type: application/json');
    echo json_encode(['department' => choose_department(json_decode($body, true))]);
} else {
    http_response_code(401);
}
`,
};

// ── Python ─────────────────────────────────────────────────────────────────

const pythonCore = (o: SampleInput) => `
# Example data. Look the order up in your own ERP or database instead.
ORDERS = {"10482": "returned", "10517": "shipped"}


def choose_department(request):
    text = " ".join(message["text"] for message in request["messages"])
    number = re.search("[0-9]{5,}", text)
    status = ORDERS.get(number.group()) if number else None
    return "${o.returns}" if status == "returned" else "${o.rest}"


# Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
# After a secret is renewed there are two v1 values for a while: one must match.
def verify(secret, header, body):
    parts = [part.strip().partition("=")[::2] for part in header.split(",")]
    t = dict(parts).get("t", "")
    if not t.isdecimal() or abs(time.time() - int(t)) > 300:
        return False  # older than 5 minutes: a replay
    want = hmac.new(secret.encode(), t.encode() + b"." + body, hashlib.sha256).hexdigest()
    return any(
        key == "v1" and hmac.compare_digest(value.encode(), want.encode())
        for key, value in parts
    )
`;

const pythonReply = `
    def reply(self, status, answer=None):
        body = json.dumps(answer).encode() if answer else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
`;

const python = {
    direct: (o: SampleInput) => `
# route.py (Python 3.9 or newer, no packages)
import hashlib, hmac, json, os, re, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SECRET = os.environ["MESSORA_SECRET"]
${pythonCore(o)}

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        # Verify the raw bytes, then parse them.
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if not verify(SECRET, self.headers.get("Messora-Signature", ""), body):
            return self.reply(401)
        self.reply(200, {"department": choose_department(json.loads(body))})
${pythonReply}

port = int(os.environ.get("PORT", "8080"))
ThreadingHTTPServer(("", port), Handler).serve_forever()
`,
    webhook: (o: SampleInput) => `
# route.py (Python 3.9 or newer, no packages)
import hashlib, hmac, json, os, re, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API = "${o.apiBase}"
SECRET = os.environ["MESSORA_SECRET"]
WEBHOOK_SECRET = os.environ["MESSORA_WEBHOOK_SECRET"]
API_KEY = os.environ["MESSORA_API_KEY"]
${pythonCore(o)}

# Sends the answer. 409 means it came too late or was answered already.
def answer(request):
    call = urllib.request.Request(
        API + "/conversations/" + request["conversation"]["id"] + "/route",
        data=json.dumps({"department": choose_department(request)}).encode(),
        headers={"Authorization": "Bearer " + API_KEY, "Content-Type": "application/json"},
    )
    try:
        urllib.request.urlopen(call, timeout=5).close()
    except urllib.error.HTTPError as error:
        print("Messora answered", error.code, error.read().decode())


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        # Verify the raw bytes, then parse them.
        body = self.rfile.read(int(self.headers["Content-Length"]))
        signature = self.headers.get("Messora-Signature", "")
        if verify(WEBHOOK_SECRET, signature, body):
            # A real event: accept it at once, then answer through the API.
            self.reply(200)
            event = json.loads(body)
            if event["type"] == "${ROUTING_EVENT}":
                answer(event["data"])
        elif verify(SECRET, signature, body):
            # The panel's test: the bare request, answered in the response.
            self.reply(200, {"department": choose_department(json.loads(body))})
        else:
            self.reply(401)
${pythonReply}

port = int(os.environ.get("PORT", "8080"))
ThreadingHTTPServer(("", port), Handler).serve_forever()
`,
};

// ── Go ─────────────────────────────────────────────────────────────────────

const goCore = (o: SampleInput) => `
// Example data. Look the order up in your own ERP or database instead.
var orders = map[string]string{"10482": "returned", "10517": "shipped"}

var orderNumber = regexp.MustCompile("[0-9]{5,}")

// Request is the part of the request this service reads.
type Request struct {
	Conversation struct{ ID string }
	Messages     []struct{ Text string }
}

func chooseDepartment(req Request) string {
	var text strings.Builder
	for _, m := range req.Messages {
		text.WriteString(m.Text + " ")
	}
	if orders[orderNumber.FindString(text.String())] == "returned" {
		return "${o.returns}"
	}
	return "${o.rest}"
}

// Messora-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">
// After a secret is renewed there are two v1 values for a while: one must match.
func verify(secret, header string, body []byte) bool {
	var t string
	var signatures []string
	for _, part := range strings.Split(header, ",") {
		key, value, _ := strings.Cut(strings.TrimSpace(part), "=")
		switch key {
		case "t":
			t = value
		case "v1":
			signatures = append(signatures, value)
		}
	}
	sent, err := strconv.ParseInt(t, 10, 64)
	if err != nil || time.Since(time.Unix(sent, 0)).Abs() > 5*time.Minute {
		return false // older than 5 minutes: a replay
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(t + "."))
	mac.Write(body)
	want := hex.EncodeToString(mac.Sum(nil))
	for _, signature := range signatures {
		if hmac.Equal([]byte(signature), []byte(want)) {
			return true
		}
	}
	return false
}
`;

const go = {
    direct: (o: SampleInput) => `
// route.go (Go 1.22 or newer, no packages)
package main

import (
	"cmp"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var secret = os.Getenv("MESSORA_SECRET")
${goCore(o)}
func handle(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body) // verify the raw bytes, then parse them
	if err != nil || !verify(secret, r.Header.Get("Messora-Signature"), body) {
		w.WriteHeader(http.StatusUnauthorized)
		return
	}
	var req Request
	if err := json.Unmarshal(body, &req); err != nil {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"department": chooseDepartment(req)})
}

func main() {
	if secret == "" {
		log.Fatal("Set MESSORA_SECRET")
	}
	http.HandleFunc("/", handle)
	log.Fatal(http.ListenAndServe(":"+cmp.Or(os.Getenv("PORT"), "8080"), nil))
}
`,
    webhook: (o: SampleInput) => `
// route.go (Go 1.22 or newer, no packages)
package main

import (
	"bytes"
	"cmp"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const api = "${o.apiBase}"

var (
	secret        = os.Getenv("MESSORA_SECRET")
	webhookSecret = os.Getenv("MESSORA_WEBHOOK_SECRET")
	apiKey        = os.Getenv("MESSORA_API_KEY")
)
${goCore(o)}
// answer sends the answer. 409 means it came too late or was answered already.
func answer(req Request) {
	body, _ := json.Marshal(map[string]string{"department": chooseDepartment(req)})
	call, err := http.NewRequest("POST", api+"/conversations/"+req.Conversation.ID+"/route", bytes.NewReader(body))
	if err != nil {
		log.Print(err)
		return
	}
	call.Header.Set("Authorization", "Bearer "+apiKey)
	call.Header.Set("Content-Type", "application/json")
	client := http.Client{Timeout: 5 * time.Second}
	res, err := client.Do(call)
	if err != nil {
		log.Print(err)
		return
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		message, _ := io.ReadAll(res.Body)
		log.Printf("Messora answered %d %s", res.StatusCode, message)
	}
}

func handle(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(r.Body) // verify the raw bytes, then parse them
	signature := r.Header.Get("Messora-Signature")
	switch {
	case err == nil && verify(webhookSecret, signature, body):
		// A real event: accept it at once, then answer through the API.
		var event struct {
			Type string
			Data Request
		}
		if json.Unmarshal(body, &event) == nil && event.Type == "${ROUTING_EVENT}" {
			go answer(event.Data)
		}
		w.WriteHeader(http.StatusNoContent)
	case err == nil && verify(secret, signature, body):
		// The panel's test: the bare request, answered in the response.
		var req Request
		if err := json.Unmarshal(body, &req); err != nil {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]string{"department": chooseDepartment(req)})
	default:
		w.WriteHeader(http.StatusUnauthorized)
	}
}

func main() {
	if secret == "" || webhookSecret == "" || apiKey == "" {
		log.Fatal("Set MESSORA_SECRET, MESSORA_WEBHOOK_SECRET and MESSORA_API_KEY")
	}
	http.HandleFunc("/", handle)
	log.Fatal(http.ListenAndServe(":"+cmp.Or(os.Getenv("PORT"), "8080"), nil))
}
`,
};

const SERVICES = { node, php, python, go };
