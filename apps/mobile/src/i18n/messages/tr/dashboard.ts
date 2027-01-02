import type { Messages } from '../en';

const dashboard: Messages['dashboard'] = {
    title: 'Genel bakış',
    greeting: {
        morning: 'Günaydın {name}',
        afternoon: 'İyi günler {name}',
        evening: 'İyi akşamlar {name}',
    },
    greetingPlain: {
        morning: 'Günaydın',
        afternoon: 'İyi günler',
        evening: 'İyi akşamlar',
    },
    heading: {
        waiting: '{greeting}, {count} iş sizi bekliyor',
        calm: '{greeting}, her şey yolunda',
    },
    summary: {
        campaign: '“{name}” %{percent} oranında gönderildi.',
        aiOnly: 'Son 7 günde Ora {count} sohbeti tek başına yanıtladı.',
        waiting: '{name} {age} süredir bekliyor.',
    },
    figures: {
        title: 'Son 7 gün',
        compare: 'Önceki 7 günle karşılaştırma',
        inbound: 'Gelen mesajlar',
        firstResponse: 'İlk yanıt süresi',
        readRate: 'Kampanya okunma oranı',
        aiOnly: 'Ora’nın tek başına yanıtladığı sohbetler',
        closed: 'Kapanan sohbetler',
        points: '{points} puan',
        faster: '{percent} daha hızlı',
        slower: '{percent} daha yavaş',
        same: 'Değişiklik yok',
    },
    live: {
        connected: 'Güncel, canlı izleniyor',
        connecting: 'Bağlanıyor…',
        disconnected: 'Bağlantı yok, birkaç saniyede bir yenileniyor',
    },
    unavailable: 'Genel bakış yüklenemedi',
    nothingToShow:
        'Rolünüzün takip edeceği bir işlem yok. Kampanya ya da konuşma erişimi için bir yöneticiye danışın.',
    protect: {
        title: 'Hesabınızı koruyun',
        body: 'İki adımlı doğrulamayı açın; çalınan bir şifre yetmesin.',
    },
    alerts: {
        failedJobs:
            '{count} arka plan işi yeniden deneme hakkını bitirdi.|{count} arka plan işi yeniden deneme hakkını bitirdi.',
        accountStatus: {
            error: 'WhatsApp hesabında sorun var',
            disabled: 'WhatsApp hesabı devre dışı',
            disconnected: 'WhatsApp bağlantısı kesildi',
            active: 'WhatsApp hesabı etkin',
        },
        tokenExpires: 'Erişim anahtarının süresi {date} tarihinde doluyor',
        budget: 'Aylık Ora bütçesi doldu; Ora cevapları durduruldu.',
        accountCheck: 'WhatsApp hesabını kontrol edin',
        failedJobsWhere: 'Web panelinden inceleyin',
    },
    campaigns: {
        title: 'Kampanyalar',
        all: 'Tüm kampanyalar',
        progress: '%{percent} · {total} kişiden {done}',
        rate: '{rate}/sn',
        eta: '{time} kaldı',
        spam: '{count} mesajda gönderim sınırı (131048)|{count} mesajda gönderim sınırı (131048)',
        pause: 'Duraklat',
        pausing: 'Duraklatılıyor…',
        paused: 'Kampanya duraklatıldı',
        scheduledFor: '{at} başlar',
        status: {
            draft: 'Taslak',
            scheduled: 'Zamanlanmış',
            preparing: 'Hazırlanıyor',
            running: 'Gönderiyor',
            paused: 'Duraklatıldı',
            paused_limit: 'Mesaj limitini bekliyor',
            completed: 'Tamamlandı',
            cancelled: 'İptal edildi',
            failed: 'Başarısız',
        },
        counts: {
            read: 'Okundu',
            delivered: 'Teslim edildi',
            sent: 'Gönderildi',
            unknown: 'Bilinmiyor',
            failed: 'Başarısız',
            skipped: 'Atlandı',
        },
    },
    shortcuts: 'Kısayollar',
    units: { s: 'sn', m: 'dk', h: 'sa', d: 'g' },
    showAll: 'Tümü ({count})',
    showFewer: 'Daha az',
    times: '{count} kez',
    news: 'Meta’dan gelenler, son 7 gün',
    attention: {
        title: 'İlgilenmeniz gerekenler',
        calm: 'Her şey yolunda',
        calmBody:
            'Sorunlar ve bekleyen müşteriler burada kendiliğinden görünür.',
        awaiting:
            '{count} müşteri temsilci bekliyor|{count} müşteri temsilci bekliyor',
        failedRuns:
            'Son 24 saatte {count} otomasyon çalışması başarısız oldu|Son 24 saatte {count} otomasyon çalışması başarısız oldu',
        unassigned: '{count} sohbet kimseye atanmadı',
        longest: 'En uzun bekleme: {age}',
        campaignPaused: '“{name}” kampanyası duraklatıldı',
        campaignsFailed: 'Bugün {count} kampanya başarısız oldu',
        setup: 'Çalışma alanınızın kurulumunu bitirin',
        setupWhere: 'Web panelinde devam edin',
    },
};
export default dashboard;
