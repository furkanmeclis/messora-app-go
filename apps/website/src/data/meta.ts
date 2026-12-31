// Titles (without the " | Messora" suffix) and meta descriptions of the
// static pages. Also used for the generated OpenGraph images.
import type { Lang } from './types';
import type { StaticKey } from './routes';
import { deepT, EXTRA } from '../i18n/tx';

// seoTitle: the <title> where the heading alone is too short for one (30 to 60 characters
// with the suffix, scripts/linkcheck.mjs).
export interface PageMeta { title: string; seoTitle?: string; description: string; og?: string; eyebrow?: string }

type Written = Record<StaticKey, Record<'tr' | 'en', PageMeta>>;
const written: Written = {
  home: {
    tr: { title: 'Messora — WhatsApp Business API: gelen kutusu, kampanya, AI', og: 'WhatsApp’ta satış, destek ve kampanya tek panelde', eyebrow: 'WhatsApp Business API',
      description: 'Ekip gelen kutusu, izinli WhatsApp kampanyaları, yapay zekâ ajanları ve otomasyonlar. Meta ücretini göndermeden görün. 14 gün ücretsiz deneyin.' },
    en: { title: 'Messora — WhatsApp Business API: inbox, campaigns, AI', og: 'Sales, support and campaigns on WhatsApp, in one place', eyebrow: 'WhatsApp Business API',
      description: 'Team inbox, consent-aware WhatsApp campaigns, AI agents and automations. See the Meta fee before you send. Try it free for 14 days.' },
  },
  features: {
    tr: { title: 'Özellikler: WhatsApp gelen kutusu, kampanya ve AI', og: 'Messora’nın tüm özellikleri', eyebrow: 'Özellikler',
      description: 'Messora’nın özellikleri: ekip gelen kutusu, WhatsApp toplu mesaj kampanyaları, AI ajanları, otomasyon tuvali, şablon oluşturucu, analitik, API ve webhook.' },
    en: { title: 'Features: WhatsApp inbox, campaigns and AI', og: 'Everything Messora does', eyebrow: 'Features',
      description: 'Messora features: team inbox, WhatsApp broadcast campaigns, AI agents, an automation canvas, template builder, analytics, a public API and webhooks.' },
  },
  solutions: {
    tr: { title: 'Sektörlere göre WhatsApp çözümleri', og: 'Sektörünüze göre WhatsApp kullanımı', eyebrow: 'Çözümler',
      description: 'E-ticaret, perakende, sağlık, eğitim, turizm, emlak ve hizmet işletmeleri için gerçekçi WhatsApp Business API akışları, şablon örnekleri ve izin notları.' },
    en: { title: 'WhatsApp solutions by industry', og: 'WhatsApp, the way your industry works', eyebrow: 'Solutions',
      description: 'Realistic WhatsApp Business API flows, template examples and consent notes for e-commerce, retail, healthcare, education, travel, real estate and services.' },
  },
  pricing: {
    tr: { title: 'Fiyatlar: WhatsApp Business API paketleri', og: 'Şeffaf fiyat, Meta ücreti ayrı ve görünür', eyebrow: 'Fiyatlar',
      description: 'Messora paketleri ve fiyatları. Meta mesaj ücretleri ayrıdır ve göndermeden önce gösterilir.' /* the page builds its own from live plan data */ },
    en: { title: 'Pricing: WhatsApp Business API plans', og: 'Clear prices, Meta fees shown separately', eyebrow: 'Pricing',
      description: 'Messora plans and prices. Meta message fees are separate and shown before you send.' /* the page builds its own from live plan data */ },
  },
  market: {
    tr: { title: 'Market: WhatsApp eklentileri ve entegrasyonları', og: 'Messora’ya ekleyebilecekleriniz', eyebrow: 'Market',
      description: 'Messora Market eklentileri: AI ajanları, WooCommerce, MCP sunucusu, departmanlar, hazır otomasyonlar, API, webhook ve İYS; işlevleri ve bulundukları paketler.' },
    en: { title: 'Market: WhatsApp extensions and integrations', og: 'What you can add to Messora', eyebrow: 'Market',
      description: 'Extensions in the Messora Market: AI agents, WooCommerce, MCP server, departments, ready automations, API, webhooks and İYS. What each does and in which plans.' },
  },
  security: {
    tr: { title: 'Güvenlik: KVKK, AB’de barındırma ve şifreleme', og: 'Verileriniz AB’de, ayrık ve şifreli', eyebrow: 'Güvenlik',
      description: 'Messora verinizi nasıl korur: firma bazında ayrım, şifreli sırlar, her gece şifreli yedek, roller ve denetim kaydı. Barındırma: AWS Avrupa, AB içinde.' },
    en: { title: 'Security: GDPR, EU hosting and encryption', og: 'Your data in the EU, isolated and encrypted', eyebrow: 'Security',
      description: 'How Messora protects your data: each company’s data kept apart, encrypted secrets, nightly encrypted backups, roles and an audit log, hosted on AWS in Europe.' },
  },
  guide: {
    tr: { title: 'WhatsApp Business API nedir? Kapsamlı rehber', og: 'WhatsApp Business API nedir?', eyebrow: 'Rehber',
      description: 'WhatsApp Business API nedir, uygulamadan farkı ne, kimler kullanmalı, nasıl başvurulur ve ne kadar tutar? Türkiye’deki işletmeler için sade bir rehber.' },
    en: { title: 'What is the WhatsApp Business API? A complete guide', og: 'What is the WhatsApp Business API?', eyebrow: 'Guide',
      description: 'What the WhatsApp Business API is, how it differs from the app, who should use it, how to apply and what it costs — a plain guide for businesses.' },
  },
  resources: {
    tr: { title: 'Kaynaklar: WhatsApp Business API rehberleri', og: 'WhatsApp Business API rehberleri', eyebrow: 'Kaynaklar',
      description: 'WhatsApp Business API başvurusu, toplu mesajın yasal çerçevesi, Meta ücretleri, şablon onayı ve yapay zekâ ile müşteri hizmetleri üzerine rehberler.' },
    en: { title: 'Resources: WhatsApp Business API guides', og: 'WhatsApp Business API guides', eyebrow: 'Resources',
      description: 'Guides on applying for the WhatsApp Business API, Meta pricing in 2026 and choosing between the WhatsApp Business app and the API.' },
  },
  about: {
    tr: { title: 'Hakkımızda: Messora’yı neden yapıyoruz', og: 'Messora’yı neden yapıyoruz', eyebrow: 'Hakkımızda',
      description: 'Messora’yı neden yapıyoruz: Türkiye’deki işletmelerin WhatsApp’taki satış, destek ve kampanyaları tek panelde, Meta’nın Business API’si üzerinde.' },
    en: { title: 'About us: why we build Messora', og: 'Why we build Messora', eyebrow: 'About',
      description: 'Why we build Messora: one panel for sales, support and campaigns on WhatsApp, built on Meta’s Business API, with your data hosted in the EU.' },
  },
  contact: {
    tr: { title: 'İletişim: satış, destek ve iş ortaklığı', og: 'Bize yazın', eyebrow: 'İletişim',
      description: 'Messora ekibine ulaşın: satış, destek, fatura ve iş ortaklığı soruları için iletişim formu ve şirket bilgileri. İş günlerinde yanıt veriyoruz.' },
    en: { title: 'Contact: sales, support and partnerships', og: 'Get in touch', eyebrow: 'Contact',
      description: 'Contact the Messora team: a form for sales, support, billing and partnership questions, plus our company details. We reply on business days.' },
  },
  demo: {
    tr: { title: '30 dakikalık WhatsApp demosu isteyin', og: 'Messora’yı kendi senaryonuzla görün', eyebrow: 'Demo',
      description: 'Messora’yı kendi iş akışınız üzerinden görün: gelen kutusu, kampanya maliyeti, AI ajanı ve otomasyonlar. 30 dakikalık görüşme için formu doldurun.' },
    en: { title: 'Request a 30-minute WhatsApp demo', og: 'See Messora with your own scenario', eyebrow: 'Demo',
      description: 'See Messora on your own workflow: the inbox, campaign cost preview, AI agents and automations. Fill in the form for a 30-minute call.' },
  },
  faq: {
    tr: { title: 'SSS: WhatsApp Business API, ücretler, kurulum', og: 'Sık sorulan sorular', eyebrow: 'SSS',
      description: 'WhatsApp Business API, Meta ücretleri, deneme süresi, ödeme, veri güvenliği ve kurulum hakkında Messora’ya en sık sorulan sorular ve kısa yanıtları.' },
    en: { title: 'FAQ: WhatsApp Business API, fees and setup', og: 'Frequently asked questions', eyebrow: 'FAQ',
      description: 'Short answers to the questions we hear most about the WhatsApp Business API, Meta fees, the trial, payment, data security and getting set up.' },
  },
  reviews: {
    tr: { title: 'Messora yorumları: WhatsApp için kullananlar', og: 'Müşteri yorumları', eyebrow: 'Yorumlar',
      description: 'Messora’yı her gün kullananların WhatsApp gelen kutusu, kampanyalar, AI ajanları ve otomasyonlar hakkında izinleriyle, aynen yayınlanan yorumları.' },
    en: { title: 'Customer reviews of Messora for WhatsApp', og: 'Customer reviews', eyebrow: 'Customer reviews',
      description: 'What people who use Messora every day say about its WhatsApp inbox, campaigns, AI agents and automations, published word for word with their permission.' },
  },
  partners: {
    tr: { title: 'İş ortaklığı programı: ajanslar ve danışmanlar', og: 'Messora iş ortaklığı', eyebrow: 'İş ortaklığı',
      description: 'Ajans, yazılım evi ya da danışmansanız müşterilerinize Messora ile WhatsApp Business API kurun. İş ortaklığı başvurusu için formu doldurun.' },
    en: { title: 'Partner programme for agencies and consultants', og: 'Partner with Messora', eyebrow: 'Partners',
      description: 'Agencies, software houses and consultants: set up the WhatsApp Business API for your clients with Messora. Apply with the partner form.' },
  },
  providers: {
    tr: { title: 'Bildirim sağlayıcı programı', og: 'Müşterilerinize WhatsApp bildirimi', eyebrow: 'Sağlayıcı programı',
      description: 'Yazılımınızın müşterilerine SMS yerine WhatsApp bildirimi gönderin: kendi numaranız ve adınızla, müşteri başına son kullanma tarihli kredilerle. Başvuru formu.' },
    en: { title: 'Notification provider programme', og: 'WhatsApp notifications for your customers', eyebrow: 'Provider programme',
      description: 'Send WhatsApp notifications instead of SMS to your software’s customers: from your own number and name, with expiring credits per customer. Apply with the form.' },
  },
  legal: {
    tr: { title: 'Yasal belgeler', seoTitle: 'Yasal belgeler: KVKK, gizlilik ve sözleşmeler', og: 'Yasal belgeler', eyebrow: 'Yasal',
      description: 'Messora’nın KVKK aydınlatma metni, gizlilik ve çerez politikaları, hizmet sözleşmesi, mesafeli satış, iade koşulları, veri işleme sözleşmesi ve alt işleyenler.' },
    en: { title: 'Legal documents', seoTitle: 'Legal documents: privacy, terms and refunds', og: 'Legal documents', eyebrow: 'Legal',
      description: 'Messora’s privacy notice, privacy and cookie policies, terms of service, distance sales, refund terms, data processing agreement and sub-processors.' },
  },
  dataRequest: {
    tr: { title: 'KVKK başvurusu ve veri silme talebi', og: 'KVKK başvurusu ve veri silme', eyebrow: 'Veri talepleri',
      description: 'KVKK md.11 kapsamındaki taleplerinizi ve WhatsApp/Meta kullanıcı verisi silme isteğinizi bu formla iletin. 30 gün içinde yanıtlanır.' },
    en: { title: 'Data requests and data deletion', og: 'Data requests and deletion', eyebrow: 'Data requests',
      description: 'Use this form to exercise your rights over your personal data and to ask for deletion of your data, including WhatsApp/Meta user data. Answered within 30 days.' },
  },
  deleteAccount: {
    tr: { title: 'Messora hesabınızı silme', seoTitle: 'Messora hesabı silme: adımlar ve saklanan veriler', og: 'Hesabınızı silme', eyebrow: 'Hesap silme',
      description: 'Messora hesabınızı web panelinden ya da mobil uygulamadan nasıl silersiniz; neler silinir, yasa gereği neler saklanır ve bekleme süresinde nasıl iptal edilir.' },
    en: { title: 'Delete your Messora account', seoTitle: 'Delete your Messora account: steps and data kept', og: 'Delete your account', eyebrow: 'Account deletion',
      description: 'How to delete your Messora account in the web panel or the mobile app, what is erased, what is kept by law and how to cancel within the grace period.' },
  },
  status: {
    tr: { title: 'Messora sistem durumu: kesinti ve bakım bilgisi', og: 'Messora sistem durumu', eyebrow: 'Durum',
      description: 'Messora çalışıyor mu? Panel, API, webhook ve diğer hizmetlerin güncel durumu, kesinti ve bakım duyurularının nasıl yapıldığı ve destek yolları.' },
    en: { title: 'Messora status: services, incidents and maintenance', og: 'Messora status', eyebrow: 'Status',
      description: 'Is Messora working? The current state of the panel, API, webhooks and other services, how incidents and maintenance are announced, and how to get support.' },
  },
  help: {
    tr: { title: 'Yardım merkezi: Messora kullanım rehberleri', og: 'Messora yardım merkezi', eyebrow: 'Yardım',
      description: 'Messora yardım merkezi: kurulum, WhatsApp’ı Meta ile bağlama, gelen kutusu, şablonlar, kampanyalar, otomasyonlar, API ve faturalama için resimli rehberler.' },
    en: { title: 'Help center: illustrated Messora guides', og: 'Messora help center', eyebrow: 'Help',
      description: 'The Messora help center: illustrated guides to setup, connecting WhatsApp with Meta, the inbox, templates, campaigns, automations, the API and billing.' },
  },
};

/** Page titles and descriptions in every language; German, French, Italian and Spanish are translated from English. */
export const meta = Object.fromEntries(Object.entries(written).map(([k, v]) =>
  [k, { ...v, ...Object.fromEntries(EXTRA.map((l) => [l, deepT(v.en, l)])) }])) as Record<StaticKey, Record<Lang, PageMeta>>;
