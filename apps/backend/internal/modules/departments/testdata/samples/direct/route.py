# route.py (Python 3.9 or newer, no packages)
import hashlib, hmac, json, os, re, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SECRET = os.environ["MESSORA_SECRET"]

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


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        # Verify the raw bytes, then parse them.
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if not verify(SECRET, self.headers.get("Messora-Signature", ""), body):
            return self.reply(401)
        self.reply(200, {"department": choose_department(json.loads(body))})

    def reply(self, status, answer=None):
        body = json.dumps(answer).encode() if answer else b""
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


port = int(os.environ.get("PORT", "8080"))
ThreadingHTTPServer(("", port), Handler).serve_forever()
