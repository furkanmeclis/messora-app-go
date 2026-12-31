import type { Messages } from '../en';

const notifications: Messages['notifications'] = {
    waiting: {
        title: 'Bekleyen müşteriler',
        description:
            'Yanıt gecikince ekibinize haber verilir: her bekleyiş için bir kez. Herkes bu bildirimleri kendisi için kapatabilir.',
        late: 'Müşteri uzun süredir bekliyor',
        lateHint:
            'Konuşmadan sorumlu kişiye bildirilir. Bu süre, gelen kutusundaki “Geciken” işaretini de belirler.',
        untaken: 'Konuşmayı kimse üstlenmedi',
        untakenHint:
            'Departmanın üyelerine, departman yoksa yanıt yazabilen herkese bildirilir. Yapay zekâ bir müşteriyi devrettiğinde bu bildirim beklemeden gider, bir saat sonra bir kez hatırlatılır. Bekleyen bir müşterinin 24 saatlik süresi dolmadan iki saat önce son bir uyarı gelir.',
        after: 'Kaç dakika sonra',
        minutes: 'dakika',
    },
    title: 'Bildirimler',
    description: 'Bu çalışma alanında sizinle ilgili olan her şey.',
    bell: 'Bildirimler',
    unread: '{count} okunmamış bildirim|{count} okunmamış bildirim',
    tabs: {
        notifications: 'Bildirimler',
        activity: 'Canlı etkinlik',
    },
    filter: {
        all: 'Tümü',
        unread: 'Okunmamış',
    },
    markAllRead: 'Tümünü okundu say',
    allRead: 'Tüm bildirimler okundu sayıldı',
    markRead: 'Okundu say',
    open: 'Aç',
    live: {
        messages: '{count} yeni mesaj|{count} yeni mesaj',
        others: '{count} yeni bildirim|{count} yeni bildirim',
    },
    seeAll: 'Tüm bildirimleri gör',
    settings: 'Bildirim ayarları',
    empty: 'Yeni bir şey yok.',
    emptyUnread: 'Okunmamış bildirim yok.',
    loadMore: 'Daha fazla',
    loadFailed: 'Bildirimler yüklenemedi.',
    times: '×{count}',
    groups: {
        today: 'Bugün',
        yesterday: 'Dün',
        earlier: 'Daha önce',
    },
    categories: {
        routines: 'Ora’nın kendi işleri',
        assistant: 'Ora',
        compliance: 'Uyum (İYS)',
        inbox: 'Gelen kutusu',
        campaigns: 'Kampanyalar',
        contacts: 'Kişiler',
        automations: 'Otomasyonlar',
        channels: 'Kanallar',
        billing: 'Plan ve ödeme',
        support: 'Destek',
        security: 'Güvenlik',
        approvals: 'Onaylar',
        templates: 'Şablonlar',
        ai: 'Yapay zekâ',
        departments: 'Departmanlar',
    },
    kinds: {
        'routine.summary': 'Ora’nın özeti hazır olduğunda',
        'routine.result': 'Ora’nın bir işi bittiğinde',
        'routine.suggestions': 'Ora’nın AI profilleri için önerisi olduğunda',
        'routine.problem': 'Ora bir işi yapamadığında',
        'iys.opt_out': 'İYS’ye bildirilecek bir ret var',
        'iys.report_due': 'İYS bildirimlerinin süresi dolmak üzere',
        'iys.report_failed': 'Bir İYS bildirimi gönderilemedi',
        'iys.connection_failed': 'İYS bağlantısı çalışmayı bırakıyor',
        'conversation.assigned': 'Bana bir konuşma atandığında',
        'conversation.waiting': 'Müşterim uzun süredir yanıt beklediğinde',
        'conversation.ai_handoff':
            'Yapay zekâ bir müşteriyi ekibe devrettiğinde',
        'conversation.unassigned': 'Bir konuşmayı kimse üstlenmediğinde',
        'conversation.bulk_handover':
            'Bir ekip arkadaşımın konuşmaları bana devredildiğinde',
        'conversation.message': 'Konuşmalarıma yeni mesaj geldiğinde',
        'note.mention': 'Bir notta benden bahsedildiğinde',
        'conversation.handoff': 'Bir konuşma bana devredildiğinde',
        'campaign.awaiting_approval':
            'API ile oluşturulan bir taslak onay beklediğinde',
        'campaign.finished': 'Bir kampanya tamamlandığında',
        'campaign.failed': 'Bir kampanya hatayla durduğunda',
        'campaign.resumed':
            'WhatsApp yeniden bağlanınca bir kampanya devam ettiğinde',
        'campaign.category_changed':
            'Şablonun kategorisi değiştiği için bir kampanya onay beklediğinde',
        'campaign.not_resumed':
            'WhatsApp yeniden bağlansa da bir kampanya devam etmediğinde',
        'answer_review.on': 'Ekibin yanıtları değerlendirilmeye başladı',
        'answer_review.objection': 'Bir yanıt değerlendirmesine itiraz edildi',
        'answer_review.decided': 'Değerlendirmeye itirazım sonuçlandı',
        'assistant.colleague_question': 'Bir meslektaşım bana soru sorduğunda',
        'assistant.colleague_answer':
            'Meslektaşıma sorum yanıtlandığında ya da sona erdiğinde',
        'assistant.team_question': 'Yapay zekâ ekibe soru sorduğunda',
        'assistant.file_ready': 'Ora’nın hazırladığı dosya hazır olduğunda',
        'assistant.file_failed': 'Ora bir dosyayı hazırlayamadığında',
        'import.finished': 'Kişi içe aktarma bittiğinde',
        'automation.failed': 'Bir otomasyon hata verdiğinde',
        'channel.disconnected': 'WhatsApp bağlantısı kesildiğinde',
        'channel.sync_failed':
            'Telefondaki WhatsApp verileri aktarılamadığında',
        'plan.limit_approaching': 'Bir plan limitine yaklaşıldığında',
        'plan.limit_reached': 'Bir plan limitine ulaşıldığında',
        'billing.payment_due': 'Bir ödeme günü yaklaştığında',
        'billing.payment_failed': 'Bir ödeme alınamadığında',
        'billing.extension_pause': 'Eklentiler duraklatılacağında',
        'support.reply': 'Destek talebime yanıt geldiğinde',
        'security.new_login': 'Hesabıma yeni bir giriş yapıldığında',
        'approval.requested': 'Biri onayımı istiyor',
        'approval.decided': 'Onay isteğim sonuçlandı',
        'template.approved': 'Bir şablon onaylandı',
        'template.rejected': 'Bir şablon reddedildi',
        'template.paused': 'Meta bir şablonu duraklattı',
        'template.disabled': 'Meta bir şablonu devre dışı bıraktı',
        'template.quality_dropped': 'Bir şablonun kalitesi düştü',
        'template.category_changed':
            'Meta bir şablonun kategorisini değiştiriyor',
        'ai.access_lost': 'Şirketin yapay zekâ erişimi kesilir',
        'classifier.unavailable': 'Kendi yönlendirme sisteminiz yanıt vermez',
        'conversation.transferred_in':
            'Departmanıma ya da bana bir konuşma aktarılır',
        'ticket.assigned': 'Bana bir talep atanır',
        'ticket.customer_replied': 'Müşteri talebim hakkında yazar',
        'sla.warning': 'Bir yanıt ya da çözüm hedefi yaklaşıyor',
        'sla.breached': 'Bir yanıt ya da çözüm hedefi kaçırıldı',
        'conversation.window_closing':
            'Bir müşterinin 24 saatlik penceresi kapanıyor',
        'note.department_mention': 'Bir not departmanımdan bahseder',
        'partner.credit_low': 'Bir müşterinin kredisi azaldığında (sağlayıcı)',
        'partner.sends_failed':
            'Birçok gönderim başarısız olduğunda (sağlayıcı)',
    },
    channels: {
        in_app: 'Panelde',
        push: 'Tarayıcı',
        mobile_push: 'Mobil uygulama',
        email: 'E-posta',
    },
    locked: 'Her zaman açık',
    defaultHint: 'Varsayılan: {value}',
    on: 'açık',
    off: 'kapalı',
    prefs: {
        title: 'Bildirimler',
        description: 'Hangi olaydan nerede haberdar olacağınızı seçin.',
        matrix: 'Neyi, nerede almak istersiniz?',
        event: 'Olay',
        matrixHint:
            'Seçimleriniz yalnızca bu çalışma alanında geçerlidir. Değiştirmediğiniz her şey çalışma alanının varsayılanını izler.',
        saved: 'Bildirim ayarları kaydedildi.',
        save: 'Kaydet',
        reset: 'Çalışma alanı varsayılanlarını kullan',
        digest: {
            title: 'E-postalar ne sıklıkta gelsin?',
            hint: 'Yukarıda E-posta sütununda açtığınız olaylar için geçerlidir. Panel ve anlık bildirimleri etkilemez.',
            immediate: 'Hemen',
            hourly: 'Saatte bir',
            daily: 'Günde bir',
            immediateHint: 'Her olay için ayrı bir e-posta.',
            hourlyHint: 'Son bir saatin olayları tek e-postada.',
            dailyHint: 'Günün olayları her sabah 08:00’de tek e-postada.',
            none: 'Yukarıda e-postayla gelen bir olay seçmediniz; bu yüzden e-posta gönderilmez.',
            default: 'Firma varsayılanı',
        },
        quiet: {
            title: 'Sessiz saatler',
            hint: 'Bu saatler arasında ({timezone}) tarayıcı ve mobil bildirimleri ya da anında e-posta gönderilmez; sessiz saatler bitince gelir. Panel her şeyi göstermeye devam eder.',
            enable: 'Sessiz saatleri kullan',
            from: 'Başlangıç',
            to: 'Bitiş',
        },
    },
    mobile: {
        title: 'Mobil uygulama',
        description:
            'Messora uygulamasında oturum açtığınız telefon ve tabletlere gelen bildirimler.',
        previews: 'Mesaj önizlemelerini göster',
        previewsHint:
            'Kapalıyken kilit ekranında yalnızca "Yeni bir bildiriminiz var" görünür. Açıkken başlık ve metin (örneğin müşterinin mesajı) görünür.',
        devices:
            'Anlık bildirim alan {count} cihaz var.|Anlık bildirim alan {count} cihaz var.',
        noDevices:
            'Anlık bildirim alan, oturumu açık bir cihaz yok. Messora uygulamasında oturum açıp bildirimlere izin verin.',
        manage: 'Cihazları yönet',
    },
    push: {
        title: 'Anlık bildirimler',
        description:
            'Messora açık değilken bile bu cihazda haberdar olun. Chrome, Edge, Firefox ve Safari’de (macOS; iOS’ta ana ekrana eklendiğinde) çalışır.',
        unavailable: 'Messora için anlık bildirimler henüz ayarlanmadı.',
        unsupported: 'Bu tarayıcı anlık bildirimleri desteklemiyor.',
        denied: 'Bu site için bildirimler engellenmiş. Tarayıcı ayarlarından izin verip tekrar deneyin.',
        enable: 'Bu cihazda aç',
        disable: 'Bu cihazda kapat',
        enabled: 'Bu cihazda anlık bildirimler açık.',
        test: 'Deneme gönder',
        testSent:
            'Deneme bildirimi {count} cihaza gönderildi.|Deneme bildirimi {count} cihaza gönderildi.',
        testNone: 'Deneme bildirimi hiçbir cihaza ulaşmadı.',
        devices: 'Cihazlar',
        noDevices: 'Henüz anlık bildirim alan bir cihaz yok.',
        thisDevice: 'Bu cihaz',
        remove: 'Kaldır',
        removed: 'Cihaz kaldırıldı.',
        lastUsed: 'Son kullanım {time}',
        neverUsed: 'Henüz kullanılmadı',
    },
    workspace: {
        tab: 'Bildirimler',
        title: 'Varsayılan bildirimler',
        description:
            'Üyelerin kendileri başka bir seçim yapmadığında alacakları bildirimler. Herkes kendininkini Hesap → Bildirimler’den değiştirebilir.',
        saved: 'Varsayılan bildirimler kaydedildi.',
        catalog: 'Messora varsayılanı',
    },
    admin: {
        title: 'Web bildirimleri',
        description:
            'Tarayıcıların abone olduğu VAPID anahtar çifti. Gizli anahtar şifreli saklanır ve hiçbir zaman gösterilmez.',
        enabled: 'Web bildirimleri açık',
        subject: 'Bildirim servisleri için iletişim',
        subjectHint: 'Bir mailto: adresi ya da https:// bağlantısı.',
        publicKey: 'Açık anahtar',
        notConfigured: 'Henüz anahtar çifti yok: kaydedince oluşturulur.',
        regenerate: 'Yeni anahtar çifti oluştur',
        regenerateHint:
            'Eski anahtarla abone olan tarayıcılar, bildirimleri yeniden açana kadar bildirim alamaz.',
        saved: 'Web bildirimi ayarları kaydedildi.',
    },
    mobileAdmin: {
        title: 'Mobil bildirimler',
        description:
            'Messora mobil uygulamasına giden bildirimler Expo’nun bildirim servisi (FCM ve APNs) üzerinden gönderilir. Erişim anahtarı şifreli saklanır ve hiçbir zaman gösterilmez.',
        enabled: 'Mobil bildirimler açık',
        accessToken: 'Expo erişim anahtarı',
        accessTokenHint:
            'Expo projesinde gelişmiş bildirim güvenliği açıksa gerekir (Expo → Project settings → Access tokens).',
        tokenSet: 'Kayıtlı bir erişim anahtarı var.',
        tokenUnset: 'Kayıtlı erişim anahtarı yok.',
        clearToken: 'Erişim anahtarını kaldır',
        saved: 'Mobil bildirim ayarları kaydedildi.',
    },
    platformPage: {
        nav: 'Bildirim ve e-posta',
        title: 'Bildirim ayarları',
        description:
            'Messora’nın insanlara ulaştığı üç yol: e-posta, tarayıcı ve mobil uygulama.',
    },
};

export default notifications;
