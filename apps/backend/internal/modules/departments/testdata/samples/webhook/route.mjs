// route.mjs (Node.js 18 or newer, no packages)
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const API = 'https://acme.messora.tech/api/v1';
const { MESSORA_SECRET, MESSORA_WEBHOOK_SECRET, MESSORA_API_KEY } = process.env;
if (!MESSORA_SECRET || !MESSORA_WEBHOOK_SECRET || !MESSORA_API_KEY) {
  throw new Error('Set MESSORA_SECRET, MESSORA_WEBHOOK_SECRET and MESSORA_API_KEY');
}

// Example data. Look the order up in your own ERP or database instead.
const orders = { 10482: 'returned', 10517: 'shipped' };

function chooseDepartment(request) {
  const text = request.messages.map((message) => message.text).join(' ');
  const [number] = text.match(/[0-9]{5,}/) ?? [];
  return orders[number] === 'returned' ? 'returns' : 'support';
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
    if (event.type === 'conversation.routing_requested') {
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
