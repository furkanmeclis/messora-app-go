// route.mjs (Node.js 18 or newer, no packages)
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

const SECRET = process.env.MESSORA_SECRET;
if (!SECRET) throw new Error('Set MESSORA_SECRET');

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
