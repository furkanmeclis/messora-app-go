// Cold start under a request storm: a constant mixed load (panel pages,
// API calls, webhook deliveries) that keeps arriving whatever the server
// does, while the server is restarted. Every response is written with its
// time so the outage and the recovery can be read second by second
// (docs/PERFORMANCE.md, "Soğuk başlatma").
//
//   k6 run --out csv=storm.csv -e MINUTES=10 loadtest/k6/storm.js
//
// Env: RATE (requests/s in total, default 150; 20% panel, 40% API, 40%
// webhooks), MINUTES (default 10), APP, HOOKS as in public.js.
import http from 'k6/http';

const RATE = Number(__ENV.RATE || 150);
const MINUTES = Number(__ENV.MINUTES || 10);
const APP = __ENV.APP || 'https://app.messora.tech';
const HOOKS = __ENV.HOOKS || 'https://hooks.messora.tech';
const KEY = 'a'.repeat(52); // well formed, unknown: one indexed lookup

const scenario = (exec, share) => ({
    executor: 'constant-arrival-rate',
    exec,
    rate: Math.max(1, Math.round(RATE * share)),
    timeUnit: '1s',
    duration: `${MINUTES}m`,
    preAllocatedVUs: Math.round(RATE * share * 2),
    maxVUs: Math.round(RATE * share * 12),
});

export const options = {
    scenarios: {
        panel: scenario('panel', 0.2),
        api: scenario('api', 0.4),
        hooks: scenario('hooks', 0.4),
    },
    // A request waits at most 10 s, like an impatient browser or Meta.
    httpTimeout: '10s',
    summaryTrendStats: ['med', 'p(95)', 'max'],
    userAgent: 'messora-loadtest/1',
};

const enc = { headers: { 'Accept-Encoding': 'br, gzip' }, timeout: '10s' };

export function panel() {
    http.get(`${APP}/login`, { ...enc, tags: { name: 'panel' } });
}
export function api() {
    http.get(`${APP}/api/v1/contacts`, { ...enc, tags: { name: 'api' } });
}
export function hooks() {
    http.post(`${HOOKS}/meta/${KEY}`, '{"object":"whatsapp_business_account","entry":[]}', {
        headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=00' },
        timeout: '10s',
        tags: { name: 'hooks' },
    });
}
