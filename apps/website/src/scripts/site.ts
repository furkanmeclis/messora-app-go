import './ui';
import { CONSENT_VERSION, consentState, destinations, gtmAllowed, hasTags, parseConsent, withdrawnCookies, type Consent, type TagConfig } from './consent';
import { COOKIE, INVITE, WINDOW_DAYS, consentParams, decode, encode, formSummary, inviteFrom, signupParams, update, withoutClickIds, type Attribution } from './attribution';
import { showCopyrightYear } from './year';
// Site behaviour (interface motion lives in ui.ts): consent, Google tag and GTM (what may
// load is decided in consent.ts), signup link attribution (first/last touch, see
// attribution.ts), cross-domain linker and forms.

declare global {
  interface Window { dataLayer: unknown[]; gtag: (...args: unknown[]) => void; gtmLayer?: unknown[]; __MSR_CFG?: TagConfig }
}

showCopyrightYear();

const cfg: TagConfig = window.__MSR_CFG || {};
const lang = ['en', 'de', 'fr', 'it', 'es'].includes(document.documentElement.lang) ? document.documentElement.lang : 'tr';

/* ── Consent + Google tag (Consent Mode v2) ─────────────── */
const CK = 'msr_consent';
const readConsent = (): Consent | null => parseConsent(document.cookie.match(/(?:^|; )msr_consent=([^;]+)/)?.[1]);
function writeConsent(c: Consent) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CK}=${encodeURIComponent(JSON.stringify(c))}; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax${secure}`;
}
const LINKER = { domains: ['app.messora.tech'], accept_incoming: true };
const configured = new Set<string>();
function addScript(src: string) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}
/** The site's own Google tag: GA4 and Google Ads, each configured once. */
function loadTag(ids: string[]) {
  const fresh = ids.filter((id) => !configured.has(id));
  if (!fresh.length) return;
  if (!configured.size) {
    addScript(`https://www.googletagmanager.com/gtag/js?id=${fresh[0]}`);
    window.gtag('js', new Date());
    window.gtag('set', 'linker', LINKER);
    // Without ad cookies, ad click ids travel in the page addresses: advanced mode only.
    if (cfg.mode === 'advanced') window.gtag('set', 'url_passthrough', true);
  }
  for (const id of fresh) {
    configured.add(id);
    window.gtag('config', id, { linker: LINKER });
  }
}
/** Analytics' ids of this visitor and session, as the tag tells them: they go
 * with a click on a sign-up link, and only with consent (consentParams). */
const ga: { client?: string; session?: string } = {};
function readGaIds() {
  const take = (key: 'client' | 'session') => (v: unknown) => {
    ga[key] = typeof v === 'string' || typeof v === 'number' ? String(v) : undefined;
    decorateSignupLinks();
  };
  window.gtag('get', cfg.gtag, 'client_id', take('client'));
  window.gtag('get', cfg.gtag, 'session_id', take('session'));
}
/** The optional GTM container, for pixels of other companies. GA4 belongs to
 * the Google tag above: the container has its own data layer (it does not see
 * gtag() calls) and its Google tag and GA4 event tags are blocked, so GA4
 * cannot be counted twice whatever is published in it. */
let gtmLoaded = false;
function gtmPush(...args: unknown[]) { window.gtmLayer!.push(...args); }
// gtag()-style commands reach a data layer as an `arguments` object.
function gtmConsent(..._args: unknown[]) { gtmPush(arguments); }
function loadGtm(c: Consent) {
  if (!gtmLoaded) {
    gtmLoaded = true;
    window.gtmLayer = [];
    gtmConsent('consent', 'default', consentState(null));
    gtmPush({ 'gtm.blocklist': ['googtag', 'gaawc', 'gaawe'] });
    gtmConsent('consent', 'update', consentState(c));
    gtmPush({ 'gtm.start': Date.now(), event: 'gtm.js' });
    addScript(`https://www.googletagmanager.com/gtm.js?id=${cfg.gtm}&l=gtmLayer`);
  } else gtmConsent('consent', 'update', consentState(c));
}
function applyConsent(c: Consent | null) {
  window.gtag('consent', 'update', consentState(c));
  const ids = destinations(cfg, c);
  // A loaded GA4 tag keeps running until the next page: switch it off and on with the choice.
  if (cfg.gtag) (window as unknown as Record<string, boolean>)[`ga-disable-${cfg.gtag}`] = !ids.includes(cfg.gtag);
  loadTag(ids);
  if (c?.a && cfg.gtag) readGaIds();
  if (c && gtmAllowed(cfg, c)) loadGtm(c);
}
/** Sends an event to the tags the visitor allowed; before that it is dropped, not queued. */
function measure(name: string, params: Record<string, unknown>, label?: string) {
  const c = readConsent();
  const ids = destinations(cfg, c);
  if (ids.length) window.gtag('event', name, { ...params, send_to: ids });
  if (cfg.ads && label && ids.includes(cfg.ads)) window.gtag('event', 'conversion', { send_to: `${cfg.ads}/${label}` });
  if (gtmLoaded && gtmAllowed(cfg, c)) gtmPush({ event: name, ...params });
}
function deleteCookies(names: string[]) {
  const hosts = ['', ...location.hostname.split('.').map((_, i, p) => p.slice(i).join('.')).filter((h) => h.includes('.'))];
  for (const n of names) for (const h of hosts) document.cookie = `${n}=; Max-Age=0; Path=/${h ? `; Domain=${h}` : ''}`;
}
const cc = document.getElementById('cc');
const ccA = document.getElementById('cc-a') as HTMLInputElement | null;
const ccM = document.getElementById('cc-m') as HTMLInputElement | null;
function showBanner(more = false) {
  if (!cc) return;
  const c = readConsent();
  if (ccA) ccA.checked = !!c?.a;
  if (ccM) ccM.checked = !!c?.m;
  cc.classList.add('show');
  cc.classList.toggle('more', more);
  document.getElementById('cc-more')!.hidden = more;
  document.getElementById('cc-save')!.hidden = !more;
  (cc.querySelector('.btn') as HTMLElement | null)?.focus({ preventScroll: true });
}
function decide(a: boolean, m: boolean) {
  const c: Consent = { a, m, v: CONSENT_VERSION, t: Date.now() };
  writeConsent(c);
  applyConsent(c);
  track();
  cc?.classList.remove('show', 'more');
  deleteCookies(withdrawnCookies(document.cookie.split('; ').map((x) => x.split('=')[0]), c));
  // Pixels that already run in the container stop only with the page.
  if (gtmLoaded && !m) location.reload();
}
cc?.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-cc]')?.dataset.cc;
  if (act === 'accept') decide(true, true);
  else if (act === 'reject') decide(false, false);
  else if (act === 'save') decide(!!ccA?.checked, !!ccM?.checked);
  else if (act === 'more') showBanner(true);
});
document.querySelectorAll('[data-cc-open]').forEach((b) => b.addEventListener('click', () => showBanner(true)));
const existing = readConsent();
if (existing) applyConsent(existing);
else if (hasTags(cfg)) {
  applyConsent(null); // advanced mode loads the tag without cookies, basic mode nothing
  showBanner();
}

/* ── Attribution + signup links (scripts/attribution.ts) ── */
function readAttr(): Attribution | null {
  const m = document.cookie.match(/(?:^|; )msr_attr=([^;]+)/);
  return decode(m?.[1]);
}
function writeAttr(a: Attribution | null) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = a
    ? `${COOKIE}=${encode(a)}; Max-Age=${60 * 60 * 24 * WINDOW_DAYS}; Path=/; SameSite=Lax${secure}`
    : `${COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
}
const visitNow = Date.now();
let attrib: Attribution | null = null;
/** Recompute after a page view or a consent decision. */
/** A referral link's invitation code, kept for the visit (sessionStorage):
 * the visitor's own choice, carried to the sign-up whatever the consent. */
const INVITE_KEY = 'msr_invite';
const invite = (() => {
  const fresh = inviteFrom(location.search);
  try {
    if (fresh) sessionStorage.setItem(INVITE_KEY, fresh);
    return fresh ?? inviteFrom(`?${INVITE}=${sessionStorage.getItem(INVITE_KEY) ?? ''}`);
  } catch { return fresh; } // storage blocked
})();
function track() {
  const c = readConsent();
  if (c && !c.a && !c.m) { attrib = null; writeAttr(null); decorateSignupLinks(); return; } // rejected: keep nothing
  const clickIds = !!c?.m;
  const prev = readAttr();
  attrib = update(prev && !clickIds ? withoutClickIds(prev) : prev, {
    search: location.search, referrer: document.referrer, path: location.pathname, now: visitNow, clickIds,
  });
  try { writeAttr(attrib); } catch { /* cookies blocked */ }
  decorateSignupLinks();
}
const signupLinks = [...document.querySelectorAll<HTMLAnchorElement>('a[href^="https://app.messora.tech/signup"]')];
const signupBase = new Map(signupLinks.map((a) => [a, a.href]));
function decorateSignupLinks() {
  for (const a of signupLinks) {
    const u = new URL(signupBase.get(a)!);
    if (attrib) for (const [k, v] of Object.entries(signupParams(attrib))) u.searchParams.set(k, v);
    for (const [k, v] of Object.entries(consentParams(readConsent(), ga))) u.searchParams.set(k, v);
    if (invite) u.searchParams.set(INVITE, invite);
    if (!u.searchParams.has('lang')) u.searchParams.set('lang', lang);
    a.href = u.toString();
  }
}
signupLinks.forEach((a) => a.addEventListener('click', () => {
  // The plain address: what the link carries for our server is not for the tags.
  measure('sign_up_click', { link_url: signupBase.get(a), page_path: location.pathname }, cfg.signupLabel);
}));
track();

/* ── Forms ─────────────────────────────────────────────── */
document.querySelectorAll<HTMLFormElement>('form[data-form]').forEach((form) => {
  const started = Date.now();
  const status = form.querySelector<HTMLElement>('.form-status')!;
  const btn = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const label = btn.textContent;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    let firstBad: HTMLElement | null = null;
    form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select').forEach((el) => {
      if (el.closest('.hp')) return;
      const bad = !el.checkValidity();
      el.setAttribute('aria-invalid', String(bad));
      if (bad && !firstBad) firstBad = el;
    });
    if (firstBad) { (firstBad as HTMLElement).focus(); return; }
    const data: Record<string, unknown> = {};
    new FormData(form).forEach((v, k) => { data[k] = typeof v === 'string' ? v.trim() : ''; });
    data.t = started;
    data.lang = lang;
    data.page = location.pathname;
    data.attribution = formSummary(attrib);
    btn.disabled = true;
    btn.textContent = form.dataset.sending || '…';
    status.className = 'form-status';
    try {
      const res = await fetch(`/api/forms/${form.dataset.form}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) {
        status.className = 'form-status ok';
        status.innerHTML = '';
        const s = document.createElement('strong');
        s.textContent = `${form.dataset.ok} ${body.ref}`;
        status.append(s, document.createElement('br'), document.createTextNode(form.dataset.okmail || ''));
        form.querySelectorAll<HTMLElement>('.field, .check, .row2').forEach((el) => (el.hidden = true));
        btn.hidden = true;
        // A data protection request is not a lead.
        if (form.dataset.form !== 'kvkk') measure('generate_lead', { form_type: form.dataset.form }, cfg.leadLabel);
      } else {
        status.className = 'form-status bad';
        status.textContent = res.status === 429 ? form.dataset.rate || '' : form.dataset.err || '';
        if (body.field) {
          const el = form.querySelector<HTMLElement>(`[name="${body.field}"]`);
          el?.setAttribute('aria-invalid', 'true');
          el?.focus();
        }
      }
    } catch {
      status.className = 'form-status bad';
      status.textContent = form.dataset.err || '';
    } finally {
      btn.disabled = false;
      btn.textContent = label;
    }
  });
});

export {};
