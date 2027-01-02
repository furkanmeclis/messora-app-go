import type { Messages } from '../en';

const team: Messages['team'] = {
    title: 'Ekip',
    tabs: { members: 'Üyeler', invitations: 'Davetler', roles: 'Roller' },
    you: 'Siz',
    yourRole: 'Rolünüz',
    membersHidden:
        'Üye listesini ekibi yönetenler görebilir. Gerekirse bir yöneticiye danışın.',
    empty: 'Henüz üye yok.',
    status: { active: 'Etkin', disabled: 'Devre dışı' },
    twoFactor: 'İki adımlı giriş',
    twoFactorOn: '2FA açık',
    twoFactorOff: '2FA kapalı',
    lastSignIn: 'Son oturum {when}',
    neverSignedIn: 'Hiç oturum açmadı',
    activity: 'Etkinlik',
    activityHint:
        'Messora her üyenin en son ne zaman oturum açtığını gösterir; anlık çevrimiçi durumu izlenmez.',
    email: 'E-posta',
    role: 'Rol',
    timezone: 'Saat dilimi',
    memberSince: '{date} tarihinden beri üye',
    roles: {
        owner: 'Sahip',
        admin: 'Yönetici',
        manager: 'Müdür',
        agent: 'Temsilci',
    },
    roleSummary: {
        owner: 'Tema ve diğer sahipler dahil her şey.',
        admin: 'Çalışma alanını yönetir: kullanıcılar, kanallar, ayarlar ve tüm özellikler.',
        manager:
            'Mesajlaşmayı yönetir: kişiler, kampanyalar, şablonlar ve otomasyonlar.',
        agent: 'Gelen kutusunda müşterilere cevap verir.',
    },
    permissionCount: '{total} yetkiden {count}',
    areas: {
        ai: 'Ora',
        api_keys: 'API anahtarları',
        audit: 'Denetim kaydı',
        automations: 'Otomasyonlar',
        campaigns: 'Kampanyalar',
        channels: 'WhatsApp hesapları',
        contacts: 'Kişiler',
        conversations: 'Konuşmalar',
        extensions: 'Market',
        knowledge: 'Bilgi bankası',
        library: 'Kütüphane',
        messages: 'Mesajlar',
        partner: 'Partner API',
        privacy: 'Gizlilik',
        search: 'Arama',
        segments: 'Segmentler',
        settings: 'Ayarlar',
        support: 'Destek',
        templates: 'Şablonlar',
        users: 'Ekip',
        webhooks: 'Webhook’lar',
    },
    permissions: {
        knowledge_manage:
            'Ora bilgi bankası kaynaklarını ekleme, yenileme ve silme',
        knowledge_read: 'Ora bilgi bankasını görüntüleme',
        ai_manage:
            'Yapay zekâ sağlayıcılarını bağlama; fiyatları, Ora ayarlarını ve profilleri düzenleme',
        ai_read: 'AI sağlayıcılarını, modelleri, fiyatları ve profilleri görme',
        api_keys_manage: 'API anahtarı oluşturma ve iptal etme',
        audit_read: 'Denetim kaydını görme',
        automations_manage: 'Otomasyon oluşturma, düzenleme, açma ve kapatma',
        automations_read: 'Otomasyonları görme',
        campaigns_create: 'Taslak kampanya oluşturma ve düzenleme',
        campaigns_delete: 'Kampanya silme ve arşivleme',
        campaigns_pause: 'Kampanyaları duraklatma ve iptal etme',
        campaigns_read: 'Kampanyaları ve istatistiklerini görme',
        campaigns_start: 'Kampanyaları başlatma ve devam ettirme',
        channels_manage:
            'WhatsApp hesabı bağlama ve kimlik bilgilerini değiştirme',
        channels_read: 'WhatsApp hesaplarını ve numaralarını görme',
        contacts_create: 'Kişi oluşturma',
        contacts_delete: 'Kişi silme',
        contacts_export: 'Kişileri dışa aktarma',
        contacts_import: 'Dosyadan kişi içe aktarma',
        contacts_read: 'Kişileri, etiketleri ve grupları görme',
        contacts_update: 'Kişileri, etiketleri, grupları ve notları düzenleme',
        conversations_assign: 'Konuşmaları atama, kapatma ve yeniden açma',
        conversations_read: 'Kendisine atanan ve atanmamış konuşmaları görme',
        conversations_read_all: 'Tüm konuşmaları görme',
        conversations_reply: 'Konuşmalarda mesaj gönderme',
        extensions_manage:
            'Market eklentilerini çalışma alanına kurma ve kaldırma',
        library_manage:
            'Kütüphanedeki tüm ekip dosyalarını düzenleme, paylaşma ve silme',
        library_read: 'Medya kütüphanesini görme ve kullanma',
        library_upload:
            'Medya kütüphanesine dosya yükleme ve kendi dosyalarını düzenleme',
        messages_send: 'Geliştirici API’si ile mesaj gönderme',
        partner_manage:
            'Alt müşteri oluşturma ve değiştirme, kredi yükleme ve düzeltme, şablon kredi tarifesini belirleme',
        partner_read:
            'Alt müşterileri, kredilerini ve şablon kredi tarifesini görme',
        partner_send:
            'Alt müşteriler adına bildirim gönderme, gönderim durumlarını ve şablonları okuma (Partner API’nin geri kalanı kapalı)',
        privacy_manage:
            'Firma verilerinin dışa aktarılmasını, anonimleştirilmesini veya silinmesini isteme',
        search_read:
            'Çalışma alanında arama (her tür için kendi görme izni de gerekir)',
        segments_manage: 'Segment oluşturma, düzenleme ve silme',
        segments_read: 'Segmentleri görme',
        settings_read: 'Çalışma alanı ayarlarını görme',
        settings_update: 'Çalışma alanı ayarlarını değiştirme',
        support_manage:
            'Çalışma alanının tüm destek taleplerini yanıtlama, kapatma ve değerlendirme',
        templates_manage: 'Şablon oluşturma, silme ve eşitleme',
        templates_read: 'Mesaj şablonlarını görme',
        users_manage:
            'Kullanıcı davet etme, rol değiştirme ve hesapları devre dışı bırakma',
        webhooks_manage: 'Giden webhook’ları yönetme',
    },
    invite: {
        button: 'Davet et',
        title: 'Üye davet edin',
        body: 'Hesabını oluşturması için bir bağlantı alır. Davetlerin süresi 7 günde dolar.',
        email: 'E-posta',
        emailInvalid: 'Geçerli bir e-posta adresi girin.',
        role: 'Rol',
        send: 'Daveti gönder',
        emailed:
            '{email} adresine davet e-postası gönderdik. Bu bağlantıyı da paylaşabilirsiniz:',
        noEmail:
            'E-posta ayarlı değil. Bu bağlantıyı {email} ile paylaşın; yalnızca bir kez gösterilir:',
        link: 'Davet bağlantısı',
        copyLink: 'Bağlantıyı kopyala',
        linkCopied: 'Bağlantı kopyalandı',
    },
    invitation: {
        empty: 'Bekleyen davet yok.',
        expires: 'Son geçerlilik {when}',
        expired: 'Süresi doldu',
        revoke: 'Geri al',
        revokeConfirm: '{email} davetini geri almak istiyor musunuz?',
        revoked: 'Davet geri alındı',
    },
};
export default team;
