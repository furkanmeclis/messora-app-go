# route.py (Python 3.9 or newer, no packages)
import hashlib, hmac, json, os, re, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API = "https://acme.messora.tech/api/v1"
SECRET = os.environ["MESSORA_SECRET"]
WEBHOOK_SECRET = os.environ["MESSORA_WEBHOOK_SECRET"]
API_KEY = os.environ["MESSORA_API_KEY"]

# Example data. Look the order up in your own ERP or database instead.
ORDERS = {"10482": "returned", "10517": "shipped"}


def choose_department(request):
    text = " ".join(message["text"] for message in request["messages"])
    number = re.search("[0-9]{5,}", text)
    status = ORDERS.get(number.group()) if number else None
    return "returns" if status == "returned" else "support"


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
            if event["type"] == "conversation.routing_requested":
                answer(event["data"])
        elif verify(SECRET, signature, body):
            # The panel's test: the bare request, answered in the response.
            self.reply(200, {"department": choose_department(json.loads(body))})
        else:
            self.reply(401)

    def reply(self, status, answer=None):
        body = json.dumps(answer).encode() if answer else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


port = int(os.environ.get("PORT", "8080"))
ThreadingHTTPServer(("", port), Handler).serve_forever()
