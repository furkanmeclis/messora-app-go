import type { Messages } from '../en';

const apiKeys: Messages['apiKeys'] = {
    requiresExtension: '{extension} eklentisini gerektirir',
    title: 'API anahtarları',
    description:
        'Entegrasyonlar için kimlik bilgileri. Authorization: Bearer msk_live_… başlığıyla kullanın.',
    empty: 'Henüz API anahtarı yok',
    emptyHint:
        "Başka bir sistemi Messora'ya bağlamak için bir anahtar oluşturun.",
    columns: {
        name: 'Ad',
        scopes: 'Yetki kapsamları',
        lastUsed: 'Son kullanım',
        expires: 'Son geçerlilik',
    },
    base: {
        title: 'API adresiniz',
        description:
            'İsteklerinizi bu adrese gönderin. Bir anahtar yalnızca bu çalışma alanını açar; başka bir firmanın adresinde 401 yanıtı alırsınız.',
        copy: 'Taban adresi kopyala',
        copied: 'Taban adres kopyalandı',
        sample: 'Bir anahtarı deneyin',
    },
    never: 'Süresiz',
    revoke: 'İptal et',
    revoked: 'API anahtarı iptal edildi.',
    revokedMany: '{count} API anahtarı iptal edildi.',
    revokeManyTitle: '{count} API anahtarı iptal edilsin mi?',
    create: {
        button: 'Anahtar oluştur',
        title: 'API anahtarı oluşturun',
        description: 'Yalnızca entegrasyonun ihtiyaç duyduğu yetkileri verin.',
        copyNow:
            'Anahtarı şimdi kopyalayın. Güvenliğiniz için bir daha gösterilmeyecek.',
        copyKey: 'Anahtarı kopyala',
        keyCopied: 'Anahtar kopyalandı',
        done: 'Tamam',
        name: 'Ad',
        namePlaceholder: 'CRM senkronizasyonu',
        expiresAfter: 'Geçerlilik süresi (gün)',
        expiresHint: 'Süresiz bir anahtar için boş bırakın.',
        scopes: 'Yetki kapsamları',
        search: 'Yetki ara',
        selectedCount: '{count} yetki seçili|{count} yetki seçili',
    },
    /** What each permission allows; the same keys as the API's catalogue. */
    permissions: {
        'answer_reviews.decide':
            'Yanıt değerlendirmelerinin konularını görme ve itirazları sonuçlandırma; yalnızca panelde',
        'knowledge.read': 'AI bilgi bankasını görüntüleme',
        'knowledge.answer':
            'Yanıtlanamayan soruları görme ve yanıtlama; bilgi bankasını yönetme yetkisi olmayanın yanıtı onay bekler',
        'knowledge.manage':
            'AI bilgi bankası kaynaklarını ekleme, yenileme ve silme',
        'iys.read':
            'İYS ayarlarını, ret bildirimlerini ve şablon kontrollerini görme',
        'iys.manage':
            'İYS ayarlarını değiştirme ve İYS bildirimlerini onaylama ya da iptal etme',
        'ai.manage':
            'Yapay zekâ profillerini düzenleme; seçilen kişiler için yapay zekâ ayarlarını değiştirme',
        'ai.read':
            'Yapay zekâ ayarlarını, profilleri ve kredi kullanımını görme',
        'api_keys.manage': 'API anahtarı oluşturma ve iptal etme',
        'audit.read': 'Denetim kaydını görme',
        'automations.manage': 'Otomasyon oluşturma, düzenleme, açma ve kapatma',
        'automations.read': 'Otomasyonları görme',
        'campaigns.create': 'Taslak kampanya oluşturma ve düzenleme',
        'campaigns.delete': 'Kampanya silme ve arşivleme',
        'campaigns.pause': 'Kampanyaları duraklatma ve iptal etme',
        'campaigns.read': 'Kampanyaları ve istatistiklerini görme',
        'campaigns.start': 'Kampanyaları başlatma ve devam ettirme',
        'channels.manage':
            'WhatsApp hesabı bağlama ve kimlik bilgilerini değiştirme',
        'channels.read': 'WhatsApp hesaplarını ve numaralarını görme',
        'contacts.create': 'Kişi oluşturma',
        'contacts.delete': 'Kişi silme',
        'contacts.export': 'Kişileri dışa aktarma',
        'contacts.import': 'Dosyadan kişi içe aktarma',
        'contacts.read': 'Kişileri, etiketleri ve grupları görme',
        'contacts.update':
            'Kişileri, etiketleri, grupları ve notları düzenleme',
        'conversations.assign': 'Konuşmaları atama, kapatma ve yeniden açma',
        'conversations.read': 'Kendisine atanan ve atanmamış konuşmaları görme',
        'conversations.read_all': 'Tüm konuşmaları görme',
        'conversations.reply': 'Konuşmalarda mesaj gönderme',
        'extensions.manage':
            'Market eklentilerini çalışma alanına kurma ve kaldırma',
        'library.manage':
            'Kütüphanedeki tüm ekip dosyalarını düzenleme, paylaşma ve silme',
        'library.read': 'Medya kütüphanesini görme ve kullanma',
        'library.upload':
            'Medya kütüphanesine dosya yükleme ve kendi dosyalarını düzenleme',
        'messages.send': 'Geliştirici API’si ile mesaj gönderme',
        'partner.manage':
            'Alt müşteri oluşturma ve değiştirme, kredi yükleme ve düzeltme, şablon kredi tarifesini belirleme',
        'partner.read':
            'Alt müşterileri, kredilerini ve şablon kredi tarifesini görme',
        'partner.send':
            'Alt müşteriler adına bildirim gönderme, gönderim durumlarını ve şablonları okuma (Partner API’nin geri kalanı kapalı)',
        'privacy.manage':
            'Firma verilerinin dışa aktarılmasını, anonimleştirilmesini veya silinmesini isteme',
        'search.read':
            'Çalışma alanında arama (her tür için kendi görme izni de gerekir)',
        'segments.manage': 'Segment oluşturma, düzenleme ve silme',
        'segments.read': 'Segmentleri görme',
        'settings.read': 'Çalışma alanı ayarlarını görme',
        'settings.update': 'Çalışma alanı ayarlarını değiştirme',
        'support.manage':
            'Çalışma alanının tüm destek taleplerini yanıtlama, kapatma ve değerlendirme',
        'templates.manage':
            'Şablon oluşturma, düzenleme, etiketleme, silme ve eşitleme',
        'templates.read': 'Mesaj şablonlarını görme',
        'users.manage':
            'Kullanıcı davet etme, rol değiştirme ve hesapları devre dışı bırakma',
        'webhooks.manage': 'Giden webhook’ları yönetme',
        'approvals.manage': 'Onay taleplerine karar verme',
        'quick_replies.read': 'Hazır yanıtları görme ve kullanma',
        'quick_replies.manage': 'Hazır yanıt oluşturma, düzenleme ve silme',
        'departments.read': 'Departmanları ve üyelerini görme',
        'departments.manage':
            'Departmanları, üyelerini ve yönlendirmeyi değiştirme',
        'conversations.transfer': 'Konuşmaları departmanlar arasında aktarma',
        'conversations.route':
            'Bir konuşmanın departmanını belirleme (kendi sisteminiz)',
        'commerce.read': 'Mağazaları ve müşteri siparişlerini görme',
        'contact_cards.read':
            'Müşterinin bağlı sistemdeki (CRM) kaydını konuşmanın yanında görme',
        'contact_cards.write':
            'Konuşmadan bağlı sisteme (CRM) not, görev ve randevu ekleme',
        'tickets.read': 'Talepleri görme',
        'tickets.manage': 'Talep oluşturma ve değiştirme',
        templates: {
            create: 'Şablon oluşturma; sahip veya yönetici yetkisi yoksa onay bekler',
        },
    },
    revokeOneTitle: '“{name}” API anahtarı iptal edilsin mi?',
    revokeOneText:
        'Bu anahtarı kullanan her program hemen çalışmaz olur. Bu işlem geri alınamaz. Son kullanım: {used}.',
    neverUsed: 'hiç kullanılmadı',
};
export default apiKeys;
