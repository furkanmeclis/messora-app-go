import type { Messages } from '../en';

const gates: Messages['gates'] = {
    locked: 'Planınızda yok',
    badge: 'Plan',
    includedIn: 'Dahil olduğu planlar',
    notSoldYet: 'Yakında ek paket olarak.',
    upgrade: 'Planı yükselt',
    market: {
        badge: 'Market eklentisi',
        install: 'Market’ten kurun',
        get: 'Market’ten edinin',
        resume: 'Market’te devam ettirin',
        open: 'Market’te açın',
        not_installed:
            'Bu modül bir Market eklentisi. Planınız bunu kullanabilir: Market’ten kurun.',
        not_entitled:
            'Bu modül, planınıza dahil olmayan bir Market eklentisi. Market’ten edinebilirsiniz.',
        paused: 'Bu modülün Market eklentisi duraklatılmış. Yeniden kullanmak için Market’te devam ettirin.',
        requires_inactive:
            'Bu modülün Market eklentisi, etkin olmayan başka bir eklentiye ihtiyaç duyuyor. Market’te kontrol edin.',
    },
    learnMore: 'Daha fazla bilgi',
    close: 'Şimdi değil',
    existing:
        'Planınız artık bu modülü içermiyor. Daha önce kurduklarınız görünür kalır: inceleyip silebilirsiniz, ama değiştiremez ya da yenisini ekleyemezsiniz.',
    public_api: {
        title: 'API erişimi',
        body: 'Mağazanızı, CRM’inizi ya da kendi yazılımınızı REST API ile Messora’ya bağlayın.',
        b1: 'Sistemlerinizden mesaj ve şablon gönderin, kişileri yönetin',
        b2: 'Yetki kapsamlı API anahtarları ve aylık kota',
        b3: 'Çalışma alanınızın adresine özel etkileşimli API dokümanı',
    },
    webhooks: {
        title: "Webhook'lar",
        body: 'Bir şey olduğu anda Messora sistemlerinize haber verir: adresinize imzalı HTTPS istekleri.',
        b1: 'Mesaj, konuşma, kampanya ve kişi olayları',
        b2: 'İmzalı istekler, otomatik yeniden deneme ve gönderim kaydı',
        b3: 'Her olay için test gönderimi ve örnek veri',
    },
    ai_agents: {
        title: 'Yapay zekâ ajanları',
        body: 'Yapay zekâ ajanları müşterilerinize kendi bilgilerinizle 7/24 cevap verir, gerektiğinde ekibinize devreder.',
        b1: 'Bilgi bankanız ve kurallarınızla cevaplar',
        b2: 'Özetle birlikte temsilciye devir',
        b3: 'Otomasyonlarınızda yapay zekâ adımları',
    },
    byo_ai_keys: {
        title: 'Kendi yapay zekâ anahtarlarınız',
        body: 'Messora’nın yapay zekâ kredisi yerine kendi OpenAI, Anthropic ya da Gemini anahtarlarınızı kullanın.',
        b1: 'Ücretlendirme doğrudan sağlayıcınızla',
        b2: 'Tercih ettiğiniz modelleri seçin',
        b3: 'Ajanlarınız için kredi sınırı yok',
    },
    custom_smtp: {
        title: 'Kendi e-posta sunucunuz',
        body: 'Davet ve bildirimleri kendi alan adınızdan, kendi SMTP sunucunuzla gönderin.',
        b1: 'E-postalar kendi adresinizden ve alan adınızdan',
        b2: 'Sunucunuzun teslim oranı ve itibarı',
        b3: 'Geçmeden önce test gönderimi',
    },
    custom_domain: {
        title: 'Kendi adresiniz',
        body: 'Ekibiniz kendi alan adınızda ya da alt alan adınızda oturum açar.',
        b1: 'Adres çubuğunda kendi markanız',
        b2: 'Sertifika otomatik kurulur',
        b3: 'API ve dokümanı aynı adreste',
    },
    mcp_server: {
        title: 'MCP sunucusu',
        body: 'Claude, ChatGPT ya da Cursor gibi yapay zekâ araçları Messora çalışma alanınızla çalışsın.',
        b1: 'Her yapay zekâ aracı için tek güvenli adres',
        b2: 'Rolünüzün yetkileri kadar erişim',
        b3: 'Yapay zekâ aracınızdan otomasyon, şablon ve mesaj',
    },
    ai_assistant: {
        title: 'Yapay zekâ asistanı',
        body: 'Panelin içinde kampanya, otomasyon ve raporları sizinle birlikte hazırlayan bir asistan.',
        b1: 'Gündelik dille sorun, işi bitirsin',
        b2: 'Verilerinizle ve rolünüzün yetkileriyle çalışır',
        b3: 'Kritik her adım sizin onayınızla',
    },
};
export default gates;
