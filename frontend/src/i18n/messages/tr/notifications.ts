import type { Messages } from '../en';

const notifications: Messages['notifications'] = {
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
    markRead: 'Okundu say',
    open: 'Aç',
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
        inbox: 'Gelen kutusu',
        campaigns: 'Kampanyalar',
        contacts: 'Kişiler',
        automations: 'Otomasyonlar',
        billing: 'Plan ve ödeme',
        support: 'Destek',
        security: 'Güvenlik',
    },
    kinds: {
        'conversation.assigned': 'Bana bir sohbet atandığında',
        'conversation.message': 'Sohbetime yeni mesaj geldiğinde',
        'note.mention': 'Bir notta benden bahsedildiğinde',
        'conversation.handoff': 'Bir sohbet bana devredildiğinde',
        'campaign.finished': 'Bir kampanya tamamlandığında',
        'campaign.failed': 'Bir kampanya hatayla durduğunda',
        'import.finished': 'Kişi içe aktarma bittiğinde',
        'automation.failed': 'Bir otomasyon hata verdiğinde',
        'plan.limit_approaching': 'Bir plan limitine yaklaşıldığında',
        'plan.limit_reached': 'Bir plan limitine ulaşıldığında',
        'billing.payment_due': 'Bir ödeme günü yaklaştığında',
        'billing.payment_failed': 'Bir ödeme alınamadığında',
        'support.reply': 'Destek talebime yanıt geldiğinde',
        'security.new_login': 'Hesabıma yeni bir giriş yapıldığında',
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
        description:
            'Hangi olayların size nasıl ulaşacağını seçin: panelde, tarayıcı bildirimi olarak, mobil uygulamada ya da e-postayla.',
        matrix: 'Olaylar',
        matrixHint:
            'Seçimleriniz yalnızca bu çalışma alanında geçerlidir. Değiştirmediğiniz her şey çalışma alanının varsayılanını izler.',
        saved: 'Bildirim ayarları kaydedildi.',
        save: 'Kaydet',
        reset: 'Çalışma alanı varsayılanlarını kullan',
        digest: {
            title: 'E-posta gönderimi',
            hint: 'Her e-postayı hemen gönderin ya da bir özette toplayın.',
            immediate: 'Hemen',
            hourly: 'Saatlik özet',
            daily: 'Günlük özet (08:00)',
            default: 'Çalışma alanı varsayılanı ({value})',
        },
        previews: {
            title: 'Mobil uygulama',
            hint: 'Önizlemelere izin vermezseniz Messora uygulamasındaki bildirimler yalnızca “Yeni bir bildiriminiz var” der. Önizlemeler gönderen kişiyi ve mesajı kilit ekranında gösterir.',
            enable: 'Mobil bildirimlerde önizleme göster',
        },
        quiet: {
            title: 'Sessiz saatler',
            hint: 'Bu saatler arasında ({timezone}) anlık bildirim (tarayıcı ya da mobil uygulama) ya da anında e-posta gönderilmez; sessiz saatler bitince gelir. Panel her şeyi göstermeye devam eder.',
            enable: 'Sessiz saatleri kullan',
            from: 'Başlangıç',
            to: 'Bitiş',
        },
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
            'Messora mobil uygulamasına giden bildirimler Expo’nun bildirim servisinden (FCM ve APNs) geçer. Erişim anahtarı şifreli saklanır ve hiçbir zaman gösterilmez.',
        enabled: 'Mobil bildirimler açık',
        enabledHint:
            'Kapalıyken telefonlara hiçbir şey gönderilmez; kişiler her şeyi panelde ve uygulamada görmeye devam eder.',
        token: 'Expo erişim anahtarı',
        tokenHint:
            '“Enhanced security for push notifications” ayarı açık olan Expo hesabının erişim anahtarı. Kayıtlı anahtarı korumak için boş bırakın.',
        tokenSet: 'Kaydedildi — değiştirmek için yenisini girin',
        tokenUnset:
            'Ayarlanmadı: Expo, anahtarsız bildirimleri yalnızca gelişmiş güvenlik kapalıyken kabul eder.',
        clearToken: 'Anahtarı kaldır',
        saved: 'Mobil bildirim ayarları kaydedildi.',
    },
};

export default notifications;
