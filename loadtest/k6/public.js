// Load profile of the unauthenticated surfaces of a Messora installation:
// the panel's server-rendered sign-in page, the API liveness probe, the
// marketing site and the webhook ingress (requests with a bad signature,
// which every installation must refuse cheaply).
//
//   k6 run -e TARGET=web  loadtest/k6/public.js
//   k6 run -e TARGET=site -e PEAK=300 loadtest/k6/public.js
//
// Env: TARGET (web|api|site|hooks), PEAK (virtual users at the top step,
// default 200), APP (https://app.messora.tech), SITE (https://messora.tech),
// HOOKS (https://hooks.messora.tech). Results: docs/PERFORMANCE.md.
import http from 'k6/http';
import { check } from 'k6';
import { Rate } from 'k6/metrics';

const TARGET = __ENV.TARGET || 'web';
const PEAK = Number(__ENV.PEAK || 200);
const APP = __ENV.APP || 'https://app.messora.tech';
const SITE = __ENV.SITE || 'https://messora.tech';
const HOOKS = __ENV.HOOKS || 'https://hooks.messora.tech';

const unexpected = new Rate('unexpected_status');
// Browsers ask for compressed responses; without this k6 downloads raw HTML
// and the client's own bandwidth becomes the limit.
const params = (name) => ({ headers: { 'Accept-Encoding': 'br, gzip' }, tags: { name } });

const step = (f) => Math.max(1, Math.round(PEAK * f));
export const options = {
    scenarios: {
        ramp: {
            executor: 'ramping-vus',
            startVUs: 1,
            stages: [
                { duration: '30s', target: step(0.1) },
                { duration: '1m', target: step(0.25) },
                { duration: '1m', target: step(0.5) },
                { duration: '1m', target: step(1) },
                { duration: '30s', target: 0 },
            ],
            gracefulRampDown: '10s',
        },
    },
    thresholds: {
        http_req_duration: ['p(95)<1000'],
        unexpected_status: [{ threshold: 'rate<0.05', abortOnFail: true, delayAbortEval: '20s' }],
    },
    summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
    userAgent: 'messora-loadtest/1',
};

const SITE_PAGES = ['/', '/pricing', '/features', '/en', '/en/pricing'];
const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });

export default function () {
    let res;
    let ok;
    switch (TARGET) {
        case 'web':
            res = http.get(`${APP}/login`, params('login'));
            ok = res.status === 200;
            break;
        case 'api':
            // No credentials: the API guard must refuse cheaply (401).
            res = http.get(`${APP}/api/v1/contacts`, { tags: { name: "api-unauth" } });
            ok = res.status === 401;
            break;
        case 'site':
            res = http.get(SITE + SITE_PAGES[__ITER % SITE_PAGES.length], params('site'));
            ok = res.status === 200;
            break;
        case 'hooks':
            // A key that does not exist and a signature that cannot match:
            // the cheapest refusal must stay cheap under load.
            res = http.post(`${HOOKS}/meta/loadtest-${__VU}-${__ITER}`, body, {
                headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=00' },
                tags: { name: 'hooks' },
            });
            ok = res.status >= 400 && res.status < 500 && res.status !== 429;
            break;
        default:
            throw new Error(`unknown TARGET ${TARGET}`);
    }
    unexpected.add(!ok);
    check(res, { expected: () => ok });
}
