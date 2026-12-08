// The provider programme's application (form type "provider"): after the
// site's own checks (origin, rate limit, honeypot, time trap, field
// validation in server.mjs) a submission is forwarded to the Messora API,
// which records it for the platform admins' review and e-mails the
// applicant. Pure helpers plus one fetch, so the mapping is testable.

// The public API endpoint (operation createPartnerApplication).
import { EXTRA, phrase } from './i18n.mjs';

export const PARTNER_API_URL = 'https://app.messora.tech/api/v1/partner-applications';

// The consent text exactly as the form shows it (FormBlock renders the
// privacy notice's name as a link followed by the rest of the sentence).
export const CONSENT_TEXT = {
  tr: 'KVKK Aydınlatma Metni’ni okudum; bu talebe yanıt verilmesi için bilgilerimin işlenmesini kabul ediyorum.',
  en: 'Privacy Notice: I have read it and agree that my details are processed to answer this request.',
};
for (const l of EXTRA) CONSENT_TEXT[l] = `${phrase(l, 'Privacy Notice', 'Privacy Notice')}${phrase(l, ': I have read it and agree that my details are processed to answer this request.', ': I have read it and agree that my details are processed to answer this request.')}`;

// Form field → API field. The API's validation errors name its own fields;
// fieldFor maps them back so the form can mark the right input.
const TO_API = {
  company: 'company', name: 'contact_name', email: 'email', phone: 'phone', website: 'website',
  volume: 'expected_monthly_messages', message: 'use_case', consent: 'consents',
};
const TO_FORM = Object.fromEntries(Object.entries(TO_API).map(([f, a]) => [a, f]));

/** The form field an API error field stands for ('' when none). */
export function fieldFor(apiField) {
  const f = String(apiField ?? '').split(/[.[]/)[0];
  return TO_FORM[f] ?? '';
}

/** The API request body for a validated submission (data: server.mjs validate()). */
export function payload({ data, lang, page, attribution }) {
  const body = {
    company: data.company,
    contact_name: data.name,
    email: data.email,
    phone: data.phone,
    expected_monthly_messages: data.volume,
    use_case: data.message,
    // The API e-mails the applicant in Turkish or English.
    locale: lang === 'tr' ? 'tr' : 'en',
    consents: [{ key: 'kvkk', text: CONSENT_TEXT[lang] ?? CONSENT_TEXT.en }],
  };
  if (data.website) body.website = data.website;
  if (page) body.source_page = page;
  if (attribution && Object.keys(attribution).length) body.attribution = attribution;
  return body;
}

/**
 * Sends the application. Returns what the site answers the browser:
 * { status: 200, body: { ok, ref } }, 422 with the form field, 429, or 502.
 */
export async function forward({ url = process.env.PARTNER_API_URL || PARTNER_API_URL, body, ip, fetchImpl = fetch }) {
  if (url === 'off') return { status: 502, body: { ok: false }, error: 'disabled' };
  let res;
  try {
    const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (ip) headers['X-Forwarded-For'] = ip;
    res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    return { status: 502, body: { ok: false }, error: String(e?.message || e).slice(0, 120) };
  }
  let json = null;
  try { json = await res.json(); } catch { /* not JSON */ }
  if (res.status === 202 || res.status === 200 || res.status === 201) {
    const ref = json?.data?.reference;
    if (typeof ref === 'string' && ref) return { status: 200, body: { ok: true, ref } };
    return { status: 502, body: { ok: false }, error: 'no reference' };
  }
  if (res.status === 422) {
    const details = Array.isArray(json?.error?.details) ? json.error.details : [];
    const field = details.map((d) => fieldFor(d?.field)).find(Boolean);
    return { status: 422, body: field ? { ok: false, field } : { ok: false }, error: 'invalid' };
  }
  if (res.status === 429) return { status: 429, body: { ok: false }, error: 'rate_limited' };
  return { status: 502, body: { ok: false }, error: `api ${res.status}` };
}
