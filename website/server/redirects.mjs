// Permanent redirects of retired paths (docs/PHASE-18.md P13: no public
// address is Turkish). Every target must be a page of the build:
// scripts/postbuild.mjs fails the build otherwise, and no source may be a
// page itself. Keys and values are paths without a trailing slash; the
// server matches a request with or without one and keeps the query string.
// Fragments never reach the server, so pages keep the old anchor ids next
// to the new ones (e.g. #veri-silme on /data-request).

const legalTr = {
  'kvkk-aydinlatma-metni': 'kvkk-notice',
  'gizlilik-politikasi': 'privacy-policy',
  'cerez-politikasi': 'cookie-policy',
  'kullanim-kosullari': 'terms',
  'mesafeli-satis-sozlesmesi': 'distance-sales-agreement',
  'on-bilgilendirme-formu': 'pre-information-form',
  'iptal-iade-ve-cayma': 'cancellation-refund',
  'teslimat-ve-hizmetin-ifasi': 'service-delivery',
  'veri-isleme-sozlesmesi': 'dpa',
  'alt-isleyenler': 'subprocessors',
};

// English slugs that changed when both languages moved to one scheme.
const legalEn = {
  'privacy-notice': 'kvkk-notice',
  'terms-of-service': 'terms',
  'pre-contract-information': 'pre-information-form',
  'cancellation-and-refunds': 'cancellation-refund',
  'data-processing-agreement': 'dpa',
};

const featuresTr = {
  'ekip-gelen-kutusu': 'team-inbox',
  'whatsapp-kampanyalari': 'campaigns',
  'yapay-zeka-ajanlari': 'ai-agents',
  otomasyonlar: 'automations',
  'sablon-olusturucu': 'template-builder',
  'analitik-ve-raporlar': 'analytics-and-reports',
  'api-ve-webhook': 'api-and-webhooks',
};

const solutionsTr = {
  'e-ticaret': 'ecommerce',
  perakende: 'retail',
  'saglik-ve-klinikler': 'healthcare-and-clinics',
  egitim: 'education',
  'turizm-ve-otel': 'travel-and-hotels',
  emlak: 'real-estate',
  'hizmet-isletmeleri': 'service-businesses',
};

const blogTr = {
  'meta-whatsapp-ucretleri-2026-rehberi': 'whatsapp-pricing-2026-guide',
  'whatsapp-business-api-nedir-nasil-basvurulur': 'what-is-whatsapp-business-api-how-to-apply',
  'whatsapp-business-uygulamasi-ve-api-farki': 'whatsapp-business-app-vs-api',
  'whatsapp-crm-entegrasyonu': 'whatsapp-crm-integration',
  'whatsapp-sablon-mesajlari-onay-sureci': 'whatsapp-template-message-approval',
  'whatsapp-toplu-mesaj-gonderme-yasal-cerceve': 'whatsapp-bulk-messaging-legal-framework',
  'whatsapp-yapay-zeka-musteri-hizmetleri': 'whatsapp-ai-customer-service',
};

const prefixed = (from, to, map) => Object.entries(map).map(([a, b]) => [`${from}/${a}`, `${to}/${b}`]);

/** old path → new path */
export const redirects = new Map([
  ['/ozellikler', '/features'],
  ['/cozumler', '/solutions'],
  ['/fiyatlar', '/pricing'],
  ['/guvenlik', '/security'],
  ['/whatsapp-business-api-nedir', '/what-is-whatsapp-business-api'],
  ['/kaynaklar', '/resources'],
  ['/hakkimizda', '/about'],
  ['/iletisim', '/contact'],
  ['/sss', '/faq'],
  ['/is-ortakligi', '/partners'],
  ['/yasal', '/legal'],
  ['/kvkk-basvuru', '/data-request'],
  ['/durum', '/status'],
  ...prefixed('/yasal', '/legal', legalTr),
  ...prefixed('/en/legal', '/en/legal', legalEn),
  ...prefixed('/ozellikler', '/features', featuresTr),
  ...prefixed('/cozumler', '/solutions', solutionsTr),
  ...prefixed('/blog', '/blog', blogTr),
  ['/lp/whatsapp-toplu-mesaj', '/lp/whatsapp-bulk-messaging'],
  // Addresses the app linked to before Phase 18 (sign-in screens, e-mail
  // footers); they never existed on the site.
  ['/gizlilik', '/legal/privacy-policy'],
  ['/kosullar', '/legal/terms'],
  ['/destek', '/contact'],
  ['/kvkk', '/legal/kvkk-notice'],
]);

/** The redirect target of pathname (with or without a trailing slash), or null. */
export function redirectFor(pathname) {
  let p = pathname;
  try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return redirects.get(p.toLowerCase()) ?? null;
}
