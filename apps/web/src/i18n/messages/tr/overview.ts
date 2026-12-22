import type { Messages } from '../en';

const overview: Messages['overview'] = {
    title: 'Genel bakış',
    refresh: 'Yenile',
    live: {
        connected: 'Canlı',
        connecting: 'Bağlanıyor…',
        disconnected: 'Çevrim dışı',
        kinds: {
            text: 'metin',
            image: 'görsel',
            video: 'video',
            audio: 'ses',
            document: 'belge',
            sticker: 'çıkartma',
            location: 'konum',
            contacts: 'kişi kartı',
            interactive: 'etkileşimli',
            template: 'şablon',
            reaction: 'tepki',
            revoked: 'silinmiş mesaj',
            media_placeholder: 'medya',
            unsupported: 'desteklenmeyen mesaj',
        },
    },
    ops: {
        unavailable: 'Operasyon görünümü kullanılamıyor',
        nothingToShow:
            'Rolünüzün takip edeceği bir operasyon yok. Kampanyalara veya konuşmalara erişim için bir yöneticiye başvurun.',
        loadFailed: 'Genel bakış yenilenemedi: {message}',
        campaigns: {
            empty: 'Gönderen, duran veya zamanlanmış kampanya yok.',
            all: 'Tüm kampanyalar',
            spam: '{count} spam/kalite hatası|{count} spam/kalite hatası',
            pause: 'Durdur',
            scheduledFor: '{at} başlar',
            perSecond: '{rate}/sn',
        },
    },
    home: {
        greeting: {
            morning: 'Günaydın {name}',
            afternoon: 'İyi günler {name}',
            evening: 'İyi akşamlar {name}',
        },
        heading: {
            waiting: '{greeting}, {count} iş sizi bekliyor',
            calm: '{greeting}, her şey yolunda',
        },
        list: {
            title: 'Sizi bekleyenler',
            emptyTitle: 'Şu an sizi bekleyen bir şey yok',
            emptyBody:
                'İlgilenmeniz gereken yeni bir şey olduğunda burada görünür.',
            dismiss: 'Gizle',
        },
        figures: {
            title: 'Son 7 gün',
            compare: 'Önceki 7 günle karşılaştırma',
            inbound: 'Gelen mesajlar',
            firstResponse: 'İlk yanıt süresi',
            readRate: 'Kampanya okunma oranı',
            aiOnly: 'AI’ın tek başına yanıtladığı sohbetler',
            closed: 'Kapanan sohbetler',
            points: '{points} puan',
            faster: '{percent} daha hızlı',
            slower: '{percent} daha yavaş',
            same: 'Değişiklik yok',
        },
        cards: {
            sending: 'Şu an gönderilen',
            news: 'Meta’dan haberler',
            newsEmpty: 'Son 7 günde Meta’dan haber yok.',
            times: '{count} kez',
            left: '{time} kaldı',
        },
        rows: {
            people: '{count} müşteri bir kişiyi bekliyor',
            unassigned: '{count} sohbet kimseye atanmadı',
            longest: 'En uzun bekleme: {age}',
            accountStatus: {
                error: '“{name}” WhatsApp hesabı hata veriyor',
                disabled: '“{name}” WhatsApp hesabı devre dışı',
                disconnected: '“{name}” WhatsApp hesabının bağlantısı koptu',
            },
            tokenExpires:
                '“{name}” hesabının erişim anahtarı {date} tarihinde sona eriyor',
            accountCheck: '“{name}” WhatsApp hesabını kontrol edin',
            budget: 'Aylık AI bütçesi doldu ({spent} / {limit}); AI yanıtları durdu',
            budgetNoLimit:
                'Aylık AI bütçesi doldu ({spent} harcandı); AI yanıtları durdu',
            campaignPaused: '“{name}” kampanyası duraklatıldı',
            campaignsFailed: 'Bugün {count} kampanya başarısız oldu',
            runs: 'Son 24 saatte {count} otomasyon çalışması başarısız oldu',
            jobs: '{count} arka plan işinin yeniden deneme hakkı bitti',
            mfa: 'İki adımlı doğrulamayı açın',
            mfaDetail:
                'Böylece çalınan bir şifre tek başına giriş için yetmez.',
            setup: 'Çalışma alanınızın kurulumunu bitirin',
            sector: 'Sektörünüze göre öneriler',
        },
        actions: {
            inbox: 'Gelen kutusunu aç',
            assign: 'Ata',
            channels: 'Kanalları aç',
            templates: 'Şablonları aç',
            aiUsage: 'AI kullanımı',
            campaign: 'Kampanyayı aç',
            campaigns: 'Kampanyaları aç',
            automations: 'Otomasyonları aç',
            jobs: 'Başarısız işleri incele',
            mfa: 'Şimdi kur',
            setup: 'Kuruluma devam et',
            sector: 'Önerileri gör',
        },
        age: {
            minutes: '{count} dakika',
            hours: '{count} saat',
            days: '{count} gün',
        },
        summary: {
            campaign: '“{name}” %{percent} oranında gönderildi.',
            aiOnly: 'Son 7 günde AI {count} sohbeti tek başına yanıtladı.',
            waiting: '{name} {age} süredir bekliyor.',
        },
    },
    error: {
        title: 'Bu sayfa yüklenemedi',
        body: 'Birazdan tekrar deneyin. Sorun sürerse destekle iletişime geçin.',
        reference: '(referans {digest})',
    },
};
export default overview;
