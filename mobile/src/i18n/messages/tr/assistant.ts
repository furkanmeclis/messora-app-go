import type { Messages } from '../en';

const assistant: Messages['assistant'] = {
    title: 'AI asistan',
    subtitle:
        'Çalışma alanınız hakkında sorun. Rolünüzün yetkileriyle çalışır; değişiklikler yalnızca onayınızdan sonra yapılır.',
    newChat: 'Yeni sohbet',
    threads: 'Sohbetler',
    noThreads: 'Henüz sohbet yok.',
    noThreadsBody: 'Başlamak için ilk sorunuzu sorun.',
    untitled: 'Yeni sohbet',
    rename: 'Yeniden adlandır',
    renameTitle: 'Sohbeti yeniden adlandır',
    renameLabel: 'Başlık',
    renamed: 'Sohbet yeniden adlandırıldı.',
    remove: 'Sil',
    removeTitle: 'Bu sohbet silinsin mi?',
    removeBody: 'Sohbet ve mesajları silinir. Bu işlem geri alınamaz.',
    removed: 'Sohbet silindi.',
    chatActions: 'Sohbet işlemleri',
    placeholder: 'Kişiler, konuşmalar, şablonlar hakkında sorun…',
    send: 'Gönder',
    stop: 'Durdur',
    disclaimer:
        'Asistan hata yapabilir; önemli yanıtları kontrol edin. Her değişiklik onayınızı bekler.',
    thinking: 'Düşünüyor…',
    welcome: {
        title: 'Merhaba {name}, nasıl yardımcı olabilirim?',
        body: 'Çalışma alanınızda bilgi bulabilir, onayınıza sunulacak değişiklikler hazırlayabilirim.',
    },
    suggestions: {
        unread: {
            title: 'Bekleyen konuşmalar',
            prompt: 'Yanıt bekleyen konuşmalar hangileri? Kısaca özetler misin?',
        },
        contacts: {
            title: 'Yeni kişiler',
            prompt: 'Son eklenen kişiler kimler? Bir tabloda listele.',
        },
        templates: {
            title: 'Onaylı şablonlar',
            prompt: 'Hangi mesaj şablonları onaylı ve gönderime hazır?',
        },
        campaigns: {
            title: 'Kampanya sonuçları',
            prompt: 'Son kampanyalar nasıl sonuç verdi? Sonuçlarını karşılaştır.',
        },
    },
    tool: {
        running: 'Çalışıyor',
        done: 'Tamamlandı',
        error: 'Başarısız',
        pending: 'Onayınızı bekliyor',
        denied: 'Reddedildi',
        cancelled: 'Çalıştırılmadı',
        items: '{count} kayıt|{count} kayıt',
        write: 'Veri değiştirir',
    },
    approval: {
        title: 'Bu işlem onaylansın mı?',
        body: 'Asistan “{tool}” işlemini sizin adınıza çalıştırmak istiyor. İşlem denetim kaydına yazılır.',
        approve: 'Onayla ve çalıştır',
        deny: 'Reddet',
    },
    status: {
        cancelled: 'Durduruldu.',
    },
    errors: {
        AI_CREDITS_EXHAUSTED: 'Çalışma alanının AI kredisi bitti.',
        AI_BUDGET_EXCEEDED: 'Çalışma alanının aylık AI bütçesi doldu.',
        AI_BUSY: 'Yapay zekâ sağlayıcısı yoğun. Biraz sonra yeniden deneyin.',
        AI_REFUSED: 'Model yanıt vermeyi reddetti.',
        AI_DISABLED: 'Çalışma alanında yapay zekâ kapalı.',
        ASSISTANT_BUSY: 'Asistan bu sohbette hâlâ yanıt veriyor.',
        ASSISTANT_RATE_LIMITED: 'Bir dakikada çok fazla soru. Biraz bekleyin.',
        ASSISTANT_NOT_CONFIGURED: 'Asistanın henüz bir AI modeli yok.',
        network: 'Bağlantı koptu. Yeniden deneyin.',
        generic: 'Asistan yanıt veremedi. Yeniden deneyin.',
    },
    unavailable: {
        ai_disabled: {
            title: 'Yapay zekâ kapalı',
            body: 'Bir yönetici, çalışma alanının AI ayarlarından yapay zekâyı açabilir.',
        },
        budget_exceeded: {
            title: 'Aylık AI bütçesi doldu',
            body: 'Bir yönetici AI ayarlarından bütçeyi artırabilir ya da gelecek ay beklenebilir.',
        },
        credits_exhausted: {
            title: 'AI kredisi bitti',
            body: 'Asistan, kredi yenilenene kadar duraklar.',
        },
        not_configured: {
            title: 'Asistan henüz hazır değil',
            body: 'Messora asistanın AI modelini henüz seçmedi. Daha sonra yeniden deneyin.',
        },
        support_session: {
            title: 'Destek oturumunda kullanılamaz',
            body: 'Asistan yalnızca üyelerin kendi oturumlarında çalışır.',
        },
        not_in_plan: {
            title: 'Planınızda yok',
            body: 'Çalışma alanının planı AI asistanını içermiyor.',
        },
    },
    copy: 'Kopyala',
    copied: 'Kopyalandı.',
};
export default assistant;
