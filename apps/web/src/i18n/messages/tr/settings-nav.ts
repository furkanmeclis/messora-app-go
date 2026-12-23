import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Ayar bölümleri',
    jump: 'Bir ayar sayfasına git',
    groups: {
        workspace: 'Çalışma alanı',
        channels: 'Kanallar',
        messaging: 'Mesajlaşma',
        ai: 'Yapay zekâ',
        developer: 'Geliştirici',
        email: 'E-posta',
        security: 'Güvenlik',
        notifications: 'Bildirimler',
    },
    items: {
        approvals: 'Onaylar',
        iys: 'İYS',
        general: 'Genel',
        regional: 'Dil ve saat',
        team: 'Ekip ve roller',
        plan: 'Plan ve kullanım',
        billing: 'Faturalama',
        referrals: 'Davetler',
        meta: 'WhatsApp bağlantısı',
        'phone-numbers': 'Numaralar',
        'meta-rates': 'Meta ücretleri',
        consent: 'İzin ve abonelikten çıkma',
        'campaign-protection': 'Kampanya koruması',
        'quiet-hours': 'Sessiz saatler',
        'template-defaults': 'Şablon varsayılanları',
        library: 'Medya kütüphanesi',
        'quick-replies': 'Hazır yanıtlar',
        'ai-settings': 'Yapay zekâ ayarları',
        'ai-profiles': 'Yapay zekâ profilleri',
        'ai-providers': 'Sağlayıcılar',
        'ai-models': 'Modeller',
        'ai-usage': 'Kullanım',
        'api-keys': 'API anahtarları',
        webhooks: "Webhook'lar",
        mcp: 'Bağlı uygulamalar (MCP)',
        'api-docs': 'API dokümanı',
        email: 'E-posta sunucusu',
        security: '2 adımlı doğrulama, oturum',
        'audit-log': 'Denetim kaydı',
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
            title: 'Genel',
            description: 'Kuruluşunuzun adı ve logosu.',
        },
        regional: {
            title: 'Dil ve saat',
            description:
                'Yeni üyeler için varsayılanlar: dil, saat dilimi, tarih ve saat biçimi.',
        },
        security: {
            title: 'İki adımlı doğrulama ve oturumlar',
            description:
                'Hangi rollerin iki adımlı doğrulama kullanması gerektiği ve bir oturumun ne kadar süreceği.',
        },
        plan: {
            title: 'Plan ve kullanım',
            description:
                'Planınızın neleri kapsadığı ve ne kadarının kullanıldığı.',
        },
        billing: {
            title: 'Faturalama',
            description: 'Abonelik, ödemeler, faturalar ve mesaj cüzdanı.',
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
                'Durdurma ve yeniden başlatma kelimeleri, onay mesajları ve izni bilinmeyen kişiler.',
        },
        'template-defaults': {
            title: 'Şablon varsayılanları',
            description:
                'Şablon oluşturucuda yeni bir şablonun dili, kategorisi ve alt bilgisi.',
        },
        library: {
            title: 'Medya kütüphanesi',
            description:
                'Yeni yüklenen dosyaların varsayılan olarak bütün ekiple paylaşılıp paylaşılmayacağı.',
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
        ai: {
            title: 'Yapay zekâ',
            description:
                'Çalışma alanınızda yapay zekâ: varsayılanlar, sağlayıcılar, modeller ve kullanım.',
        },
        email: {
            title: 'E-posta',
            description:
                'Çalışma alanınızın e-postalarının göndereni ve kendi SMTP sunucunuz.',
        },
        referrals: {
            title: 'Davetler',
            description:
                'Bağlantınızla firma davet edin, ödeme yaptıklarında ödül kazanın.',
        },
        privacy: {
            title: 'Veri ve gizlilik',
            description:
                'Firmanızın tüm verilerini dışa aktarma, anonimleştirme veya silme talepleri.',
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
    leave: 'Çık',
    stay: 'Kal',
};
export default settingsNav;
