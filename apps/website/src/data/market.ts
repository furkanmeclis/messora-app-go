// Texts of the public Market pages (/market). Names, summaries and
// descriptions come from the extensions registry (market.json, `npm run market`);
// the page titles and the examples are written here. Turkish and English side
// by side, the other languages from the phrase books.
import type { Lang } from './types';
import { translator } from '../i18n/tx';

type Pair = [tr: string, en: string];
interface Written { title: Pair; description: Pair; uses: Pair[]; name?: Pair; summary?: Pair; body?: Pair }

const pages: Record<string, Written> = {
  'ai-agents': {
    title: ["WhatsApp için AI ajanları eklentisi",
      "AI agents extension for WhatsApp"],
    description: ["Messora Market’teki AI ajanları eklentisi: WhatsApp konuşmalarına yanıt, ekip için taslak ve otomasyonlarda AI adımları.",
      "The AI agents extension in the Messora Market: answers in WhatsApp conversations, drafts for your team and AI steps in automations."],
    uses: [
      ["Mesai dışında gelen sık soruları yanıtlar", "Answers common questions outside working hours"],
      ["Ekibinizin düzeltip göndereceği yanıt taslakları yazar", "Writes reply drafts your team corrects and sends"],
      ["Emin olmadığında konuşmayı bir kişiye devreder", "Hands the conversation to a person when it is unsure"],
    ],
  },
  'mcp': {
    title: ["WhatsApp MCP sunucusu: Claude ve ChatGPT",
      "WhatsApp MCP server for Claude and ChatGPT"],
    description: ["Claude, ChatGPT, Cursor ve diğer yapay zekâ uygulamaları MCP ile Messora’da çalışır: kişiler, gelen kutusu, şablonlar, kampanyalar, raporlar; rol yetkisiyle.",
      "Claude, ChatGPT, Cursor and other AI apps work in Messora over MCP: contacts, the inbox, templates, campaigns and reports, within each member’s role."],
    uses: [
      ["“Dün yanıtsız kalan konuşmaları özetle” deyin", "Ask “summarise yesterday’s unanswered conversations”"],
      ["Kampanya ve şablon taslaklarını yapay zekâ uygulamanızda hazırlayın", "Prepare campaign and template drafts in your AI app"],
      ["Yalnızca ihtiyacınız olan araçları ekleyin; uygulama üyenin rolünü aşamaz", "Add only the tools you need; an app never goes beyond the member’s role"],
    ],
  },
  'departments': {
    title: ["WhatsApp departmanları, talepler ve SLA",
      "WhatsApp departments, tickets and SLA"],
    description: ["Satış, destek ve muhasebe tek WhatsApp numarasında: konuşmaları departmana yönlendirin, talep açın, yanıt süresi hedefi koyun. Messora’da ücretsiz eklenti.",
      "Sales, support and billing on one WhatsApp number: route conversations to the right department, open tickets and set response targets. A free Messora extension."],
    uses: [
      ["Yeni konuşmayı numaraya, etikete ya da yapay zekâya göre yönlendirir", "Routes a new conversation by number, tag or AI"],
      ["Her ekip kendi gelen kutusunu görür, aktarımlar kayda geçer", "Each team sees its own inbox and transfers are logged"],
      ["Yanıt hedefi aşılmadan önce uyarır", "Warns you before a response target is missed"],
    ],
  },
  'woocommerce': {
    title: ["WooCommerce WhatsApp entegrasyonu",
      "WooCommerce WhatsApp integration"],
    description: ["WooCommerce siparişleri WhatsApp otomasyonlarını başlatsın: sipariş onayı, kargo bildirimi, ödeme hatırlatma. Bir ya da birden fazla mağazayı bağlayın.",
      "Let WooCommerce orders start WhatsApp automations: order confirmations, shipping updates and payment reminders. Connect one or more stores."],
    uses: [
      ["Sipariş onayı ve kargo bildirimini WhatsApp’tan gönderir", "Sends order confirmations and shipping updates on WhatsApp"],
      ["Ödemesi bekleyen siparişi bir saat sonra hatırlatır", "Follows up on an unpaid order after an hour"],
      ["Müşterinin yanıtını mağazadaki siparişe not olarak ekler", "Adds the customer’s answer to the order as a note in the store"],
    ],
  },
  'ecommerce-starter': {
    title: ["E-ticaret için hazır WhatsApp şablonları",
      "Ready WhatsApp templates for online stores"],
    description: ["Online mağazanız için etiketler, kitleler, sipariş ve sepet şablonları ile üç otomasyon tek tıkla Messora’da. Ücretsiz e-ticaret başlangıç paketi.",
      "Tags, audiences, order and cart templates and three automations for your online store, added to Messora in one click. The free e-commerce starter pack."],
    uses: [
      ["Sıfırdan şablon yazmadan ilk gün başlamanızı sağlar", "Lets you start on day one without writing templates from scratch"],
      ["Şablonlar taslak olarak gelir; Meta onayına siz gönderirsiniz", "Templates arrive as drafts; you decide when to submit them to Meta"],
      ["Otomasyonlar kapalı eklenir, gözden geçirip açarsınız", "Automations are added switched off, for you to review and switch on"],
    ],
  },
  'ready-automations': {
    name: ["Hazır otomasyonlar",
      "Ready automations"],
    summary: ["Karşılama, takip, devir ve daha fazlası: tek tıkla ekleyip düzenleyebileceğiniz akışlar.",
      "Welcome, follow-up, handover and more: flows you add in one click and edit."],
    body: ["En sık kurulan WhatsApp akışları Market’te hazır durur. Eklediğiniz otomasyon kapalı gelir: metnini, etiketlerini ve atanacak kişiyi seçer, sonra açarsınız. Hepsi ücretsizdir; yalnızca yapay zekâ kullananlar AI ajanları eklentisini ister.",
      "The WhatsApp flows teams set up most often are ready in the Market. An automation you add arrives switched off: choose its text, tags and assignee, then switch it on. All of them are free; only those that use AI need the AI agents extension."],
    title: ["Hazır WhatsApp otomasyonları",
      "Ready-made WhatsApp automations"],
    description: ["Karşılama, 24 saat hatırlatma, kampanya takibi, temsilciye devir ve daha fazlası: Messora’ya tek tıkla ekleyeceğiniz ücretsiz WhatsApp otomasyonları.",
      "Welcome messages, 24-hour window reminders, campaign follow-up, handover to an agent and more: free WhatsApp automations you add to Messora in one click."],
    uses: [
      ["İlk kez yazan müşteriyi karşılar", "Greets customers who write for the first time"],
      ["24 saatlik pencere kapanmadan ekibi uyarır", "Alerts the team before the 24-hour window closes"],
      ["Kampanyaya yanıt vereni hemen satışa aktarır", "Passes people who answer a campaign straight to sales"],
    ],
  },
  'public-api': {
    title: ["WhatsApp REST API: kendi sisteminizi bağlayın",
      "WhatsApp REST API: connect your own system"],
    description: ["CRM’iniz, mağazanız ya da kendi kodunuz Messora API’siyle kişi yazsın, WhatsApp mesajı ve şablon göndersin, raporları okusun. Yetkileri siz seçersiniz.",
      "Your CRM, shop or own code writes contacts, sends WhatsApp messages and templates and reads reports through the Messora API, with the scopes you choose."],
    uses: [
      ["CRM’deki yeni müşteriyi Messora’ya ekler", "Adds a new customer from your CRM to Messora"],
      ["ERP’den fatura ya da randevu bildirimi gönderir", "Sends invoice or appointment messages from your ERP"],
      ["Her sistem için ayrı, istediğinizde iptal edeceğiniz anahtar verir", "Gives each system its own key, which you can revoke at any time"],
    ],
  },
  'webhooks': {
    title: ["WhatsApp webhook’ları: imzalı olay bildirimleri",
      "WhatsApp webhooks: signed event notifications"],
    description: ["Yeni mesaj, teslim, okundu ve kampanya olaylarını kendi sisteminize imzalı webhook ile alın. Yeniden deneme ve teslimat kaydı hazır.",
      "Receive new messages, delivery and read status and campaign events in your own system as signed webhooks, with retries and a delivery log."],
    uses: [
      ["Gelen mesajı anında kendi sisteminize iletir", "Passes an incoming message to your own system at once"],
      ["n8n ve benzeri araçlarda akış başlatır", "Starts a flow in tools such as n8n"],
      ["İmza sayesinde bildirimin Messora’dan geldiğini doğrularsınız", "The signature lets you check that an event came from Messora"],
    ],
  },
  'iys': {
    title: ["WhatsApp kampanyaları için İYS eklentisi",
      "İYS extension for WhatsApp campaigns"],
    description: ["Pazarlama mesajından önce alıcının İYS durumunu kendi entegratörünüzden sorgulayın, WhatsApp retlerini İYS’ye bildirin. İleti Merkezi ve NetGSM ile çalışır.",
      "Check each recipient’s İYS status, Turkey’s consent registry, before a marketing message and report WhatsApp opt-outs. Works with İleti Merkezi and NetGSM."],
    uses: [
      ["İYS’de reddi olan numaraya pazarlama mesajı göndermez", "Does not send marketing messages to a number refused in İYS"],
      ["WhatsApp’tan gelen reddi üç iş günü içinde İYS’ye bildirir", "Reports a WhatsApp opt-out to İYS within three business days"],
      ["Kendi İYS entegratörünüzün hesabıyla çalışır", "Works with your own İYS integrator account"],
    ],
  },
  'clickfix': {
    summary: ["WhatsApp konuşmalarınızı ClickFix ile paylaşın; iki taraftan da yanıtlayın. Bağlantı ücretsiz, Messora paketi ücretlidir.",
      "Share your WhatsApp conversations with ClickFix and answer from both sides. The connection is free; a Messora plan is paid."],
    title: ["ClickFix WhatsApp entegrasyonu",
      "ClickFix WhatsApp integration"],
    description: ["WhatsApp numaralarınızı müşteri destek platformu ClickFix’e bağlayın: konuşmalar iki tarafta da görünür, iki ekip de yanıt yazar.",
      "Connect your WhatsApp numbers to the customer support platform ClickFix: conversations appear on both sides and both teams can answer."],
    uses: [
      ["WhatsApp konuşmalarını e-posta ve web sohbetiyle aynı gelen kutusunda yanıtlarsınız", "Answer WhatsApp conversations in the same inbox as email and web chat"],
      ["Otomatik cevapları kimin vereceğini her numara için siz seçersiniz", "Decide for each number who gives the automatic replies"],
      ["Bir temsilci yazınca iki taraftaki yapay zekâ da o konuşmada susar", "When an agent writes, the AI of both sides stays quiet in that conversation"],
      ["Konuşma bir tarafta kapanınca diğerinde de kapanır", "A conversation closed on one side is closed on the other"],
    ],
  },
};

export type MarketText = { title: string; description: string; uses: string[]; name?: string; summary?: string; body?: string };
export function marketText(slug: string, lang: Lang): MarketText {
  const T = translator(lang);
  const p = pages[slug];
  const one = (x?: Pair) => (x ? T(x[0], x[1]) : undefined);
  return { title: one(p.title)!, description: one(p.description)!, uses: p.uses.map((u) => one(u)!), name: one(p.name), summary: one(p.summary), body: one(p.body) };
}
