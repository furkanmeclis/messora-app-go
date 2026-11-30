import './ui';
import { COOKIE, INVITE, WINDOW_DAYS, decode, encode, formSummary, inviteFrom, signupParams, update, withoutClickIds, type Attribution } from './attribution';
// Site behaviour (interface motion lives in ui.ts): consent + Google tag, signup link
// attribution (first/last touch, see attribution.ts), cross-domain linker and forms.
type Cfg = { gtag?: string; ads?: string; leadLabel?: string; signupLabel?: string; mode?: 'basic' | 'advanced' };
type Consent = { a: boolean; m: boolean; v: 1; t: number };

declare global {
  interface Window { dataLayer: unknown[]; gtag: (...args: unknown[]) => void; __MSR_CFG?: Cfg }
}

const cfg: Cfg = window.__MSR_CFG || {};
const tagIds = [cfg.gtag, cfg.ads].filter((x): x is string => !!x && /^(G|AW)-[A-Z0-9]+$/.test(x));
const lang = document.documentElement.lang === 'en' ? 'en' : 'tr';

/* ── Consent + Google tag (Consent Mode v2) ─────────────── */
const CK = 'msr_consent';
function readConsent(): Consent | null {
  try {
    const m = document.cookie.match(/(?:^|; )msr_consent=([^;]+)/);
    return m ? (JSON.parse(decodeURIComponent(m[1])) as Consent) : null;
  } catch { return null; }
}
function writeConsent(c: Consent) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CK}=${encodeURIComponent(JSON.stringify(c))}; Max-Age=${60 * 60 * 24 * 365}; Path=/; SameSite=Lax${secure}`;
}
let tagLoaded = false;
function loadTag() {
  if (tagLoaded || !tagIds.length) return;
  tagLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${tagIds[0]}`;
  document.head.appendChild(s);
  window.gtag('js', new Date());
  window.gtag('set', 'linker', { domains: ['app.messora.tech'], accept_incoming: true });
  tagIds.forEach((id) => window.gtag('config', id, { linker: { domains: ['app.messora.tech'] } }));
}
function applyConsent(c: Consent | null) {
  const a = c?.a ? 'granted' : 'denied';
  const m = c?.m ? 'granted' : 'denied';
  window.gtag('consent', 'update', { analytics_storage: a, ad_storage: m, ad_user_data: m, ad_personalization: m });
  if (cfg.mode === 'advanced' || c?.a || c?.m) loadTag();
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
  const c: Consent = { a, m, v: 1, t: Date.now() };
  writeConsent(c);
  applyConsent(c);
  track();
  cc?.classList.remove('show', 'more');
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
else if (tagIds.length) {
  if (cfg.mode === 'advanced') loadTag();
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
    if (invite) u.searchParams.set(INVITE, invite);
    if (!u.searchParams.has('lang')) u.searchParams.set('lang', lang);
    a.href = u.toString();
  }
}
signupLinks.forEach((a) => a.addEventListener('click', () => {
  window.gtag('event', 'sign_up_click', { link_url: a.href, page_path: location.pathname });
  if (cfg.ads && cfg.signupLabel) window.gtag('event', 'conversion', { send_to: `${cfg.ads}/${cfg.signupLabel}` });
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
        window.gtag('event', 'generate_lead', { form_type: form.dataset.form });
        if (cfg.ads && cfg.leadLabel) window.gtag('event', 'conversion', { send_to: `${cfg.ads}/${cfg.leadLabel}` });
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
