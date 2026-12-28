import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Ayar bölümleri',
    jump: 'Bir ayar sayfasına git',
    groups: {
        company: 'Firma',
        plan: 'Plan ve ödeme',
        whatsapp: 'WhatsApp',
        messaging: 'Mesajlaşma',
        ai: 'Yapay zekâ',
        integrations: 'Bağlantılar',
        records: 'Kayıtlar ve veriler',
    },
    items: {
        approvals: 'Onaylar',
        iys: 'İYS',
        general: 'Firma ayarları',
        team: 'Ekip ve roller',
        plan: 'Plan ve kullanım',
        billing: 'Faturalama',
        referrals: 'Tavsiye programı',
        meta: 'WhatsApp bağlantısı',
        'phone-numbers': 'Numaralar',
        'meta-rates': 'Meta ücretleri',
        consent: 'İzin ve abonelikten çıkma',
        'campaign-protection': 'Kampanya koruması',
        'quiet-hours': 'Sessiz saatler',
        'auto-replies': 'Otomatik yanıtlar',
        'template-defaults': 'Şablon varsayılanları',
        'quick-replies': 'Hazır yanıtlar',
        'ai-settings': 'Yapay zekâ ayarları',
        'ai-usage': 'Kullanım',
        'api-keys': 'API anahtarları',
        webhooks: "Webhook'lar",
        mcp: 'Bağlı uygulamalar (MCP)',
        email: 'E-posta sunucusu',
        'audit-log': 'Denetim kaydı',
        'failed-jobs': 'Başarısız işler',
        privacy: 'Veri ve gizlilik',
        notifications: 'Bildirim varsayılanları',
    },
    pages: {
        approvals: {
            title: 'Onaylar',
            description: 'Sahip ya da yönetici bekleyen şablon talepleri.',
        },
        iys: {
            title: 'İYS',
            description:
                'Türkiye’nin İleti Yönetim Sistemi: Türkiye (+90) numaraları için izin kontrolleri ve ret bildirimleri.',
        },
        mcp: {
            title: 'Bağlı uygulamalar',
            description:
                'Bu çalışma alanında sizin adınıza çalışan Claude, ChatGPT ve Cursor gibi yapay zekâ istemcileri.',
        },
        general: {
            title: 'Firma ayarları',
            description: 'Firma adı ve logosu, dil ve saat, giriş kuralları.',
        },
        plan: {
            title: 'Plan ve kullanım',
            description:
                'Planınızın neleri kapsadığı ve ne kadarının kullanıldığı.',
        },
        billing: {
            title: 'Faturalama',
            description: 'Abonelik, proformalar, ödemeler ve faturalar.',
        },
        meta: {
            title: 'WhatsApp bağlantısı',
            description:
                'Messora’nın WhatsApp numaralarınız için Meta’ya nasıl bağlandığı.',
        },
        'meta-rates': {
            title: 'Meta ücretleri',
            description:
                'Maliyet tahminlerinde kullanılan, Meta’nın mesaj başı ücret tarifesi.',
        },
        consent: {
            title: 'İzin ve abonelikten çıkma',
            description:
                'Pazarlama mesajlarını kimin aldığı, müşterinin nasıl çıktığı ve nasıl geri döndüğü.',
        },
        'template-defaults': {
            title: 'Şablon varsayılanları',
            description:
                'Şablon oluşturucuda yeni bir şablonun dili, kategorisi ve alt bilgisi.',
        },
        'quick-replies': {
            title: 'Hazır yanıtlar',
            description:
                'Ekibin gelen kutusunda "/" ile eklediği kayıtlı yanıtlar.',
        },
        'campaign-protection': {
            title: 'Kampanya koruması',
            description:
                'Çalışan bir kampanyanın numaranızı korumak için kendini ne zaman durduracağı.',
        },
        'quiet-hours': {
            title: 'Sessiz saatler',
            description:
                'Kampanyaların ve otomasyonların mesajlarını beklettiği saatler.',
        },
        'auto-replies': {
            title: 'Otomatik yanıtlar',
            description:
                'Müşterilerin otomatik karşılama ve uzakta mesajlarının nasıl tanınacağı ve onlarla ne yapılacağı.',
        },
        ai: {
            title: 'Yapay zekâ',
            description:
                'Yapay zekâyı açın, sınırlarını belirleyin ve kredi kullanımını izleyin.',
        },
        'ai-usage': {
            title: 'Yapay zekâ kullanımı',
            description:
                'Harcanan AI kredileri: güne, amaca ve kampanyaya göre.',
        },
        email: {
            title: 'E-posta',
            description:
                'Çalışma alanınızın e-postalarının göndereni ve kendi SMTP sunucunuz.',
        },
        referrals: {
            title: 'Tavsiye programı',
            description:
                'Bağlantınızla firma davet edin, ödeme yaptıklarında ödül kazanın.',
        },
        privacy: {
            title: 'Veri ve gizlilik',
            description:
                'Firmanızın tüm verilerini dışa aktarma, anonimleştirme veya silme talepleri.',
        },
        'failed-jobs': {
            title: 'Başarısız işler',
            description:
                'Birkaç denemeden sonra tamamlanamayan arka plan işleri. Yeniden deneyin ya da silin.',
        },
        notifications: {
            title: 'Bildirim varsayılanları',
            description:
                'Bu çalışma alanının üyelerinin varsayılan bildirimleri; herkes kendi hesabından değiştirebilir.',
            body: 'Bildirimler kişi bazındadır: her üye kendi hesabından seçer.',
            open: 'Bildirim tercihlerimi aç',
        },
    },
    unsavedTitle: 'Kaydetmeden çıkılsın mı?',
    unsavedBody: 'Bu sayfadaki değişiklikler henüz kaydedilmedi.',
    leave: 'Kaydetmeden çık',
    stay: 'Sayfada kal',
};
export default settingsNav;
