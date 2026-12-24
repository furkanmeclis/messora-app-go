import type { Messages } from '../en';

/** Panel içi yapay zekâ asistanı. */
const assistant: Messages['assistant'] = {
    title: 'AI asistanı',
    subtitle:
        'Çalışma alanınız hakkında sorun. Rolünüzün yetkileriyle çalışır; değişiklikler yalnızca onayınızdan sonra yapılır.',
    open: 'Asistana sor',
    openShort: 'Asistan',
    fullPage: 'Sayfada aç',
    close: 'Kapat',
    newChat: 'Yeni sohbet',
    threads: 'Sohbetler',
    noThreads: 'Henüz sohbet yok.',
    untitled: 'Yeni sohbet',
    rename: 'Yeniden adlandır',
    renameTitle: 'Sohbeti yeniden adlandır',
    renameLabel: 'Başlık',
    renamed: 'Sohbet yeniden adlandırıldı.',
    remove: 'Sil',
    removeTitle: 'Bu sohbet silinsin mi?',
    removeBody: 'Sohbet ve mesajları silinir. Bu işlem geri alınamaz.',
    removed: 'Sohbet silindi.',
    placeholder: 'Kişiler, konuşmalar, şablonlar hakkında sorun…',
    send: 'Gönder',
    stop: 'Durdur',
    disclaimer:
        'Asistan hata yapabilir; önemli yanıtları kontrol edin. Her değişiklik onayınızı bekler.',
    thinking: 'Düşünüyor…',
    welcome: {
        title: 'Merhaba {name}, nasıl yardımcı olabilirim?',
        body: 'Çalışma alanınızda bilgi bulabilir, onayınıza sunulacak değişiklikler hazırlayabilirim.',
        short: 'Sorun, bakayım. Değişiklikleri siz onaylayınca yaparım.',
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
        extensions: {
            title: 'Eklentiler',
            prompt: 'Hangi eklentiler var?',
        },
        installedExtensions: {
            title: 'Kurulu eklentiler',
            prompt: 'Hangi eklentiler kurulu, bağlantıları çalışıyor mu?',
        },
        aiProfiles: {
            title: 'AI profilleri',
            prompt: 'Hangi AI profillerimiz var, hangi numaralara yanıt veriyorlar?',
        },
        aiProfileHandoff: {
            title: 'Ekibe devir',
            prompt: 'Yapay zekâ bir konuşmayı ne zaman ekibe devrediyor?',
        },
        supportTickets: {
            title: 'Destek talepleri',
            prompt: 'Açık destek taleplerimiz hangileri? Özetler misin?',
        },
        supportWaiting: {
            title: 'Destek yanıtları',
            prompt: 'Messora destek ekibi taleplerimizden birine yanıt verdi mi?',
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
        details: 'Ayrıntılar',
        args: 'Parametreler',
        result: 'Sonuç',
    },
    approval: {
        title: 'Bu işlem onaylansın mı?',
        body: 'Asistan “{tool}” işlemini sizin adınıza çalıştırmak istiyor. İşlem denetim kaydına yazılır.',
        approve: 'Onayla ve çalıştır',
        deny: 'Reddet',
        privacy: '“{name}” gizlilik beyanı (sürüm {version})',
        privacyAccept:
            'Onaylarsanız eklenti kurulur ve beyanın tamamı çalışma alanı adına kabul edilir.',
        privacyFull: 'Beyanın tamamını okuyun',
    },
    status: {
        cancelled: 'Durduruldu.',
        maxSteps: 'Adım sınırında durdu.',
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
        gone: 'Bu sohbet artık yok.',
        generic: 'Asistan yanıt veremedi. Yeniden deneyin.',
    },
    unavailable: {
        ai_disabled: {
            title: 'Yapay zekâ kapalı',
            body: 'Asistanı kullanmak için çalışma alanının AI ayarlarından yapay zekâyı açın.',
            action: 'AI ayarları',
        },
        budget_exceeded: {
            title: 'Aylık AI bütçesi doldu',
            body: 'AI ayarlarından bütçeyi artırın ya da gelecek ayı bekleyin.',
            action: 'AI ayarları',
        },
        credits_exhausted: {
            title: 'AI kredisi bitti',
            body: 'Asistan, kredi yenilenene ya da eklenene kadar duraklar.',
            action: 'Plan ve kredi',
        },
        not_configured: {
            title: 'Asistan henüz hazır değil',
            body: 'Messora asistanın AI modelini henüz seçmedi. Daha sonra yeniden deneyin.',
            action: '',
        },
        support_session: {
            title: 'Destek oturumunda kullanılamaz',
            body: 'Asistan yalnızca üyelerin kendi oturumlarında çalışır.',
            action: '',
        },
        not_in_plan: {
            title: 'Planınızda yok',
            body: 'AI asistanı Büyüme, Pro ve Kurumsal planlarla gelir.',
            action: 'Planları gör',
        },
    },
    usage: '{credits} kredi',
    via: 'AI asistanı üzerinden',
    copy: 'Kopyala',
    copied: 'Kopyalandı.',
    tools: '{count} araç kullanılabilir|{count} araç kullanılabilir',
    admin: {
        title: 'Asistan kullanımı',
        description:
            'Her çalışma alanının panel içi AI asistanını ne kadar kullandığı: yanıtlar, araç çağrıları, token ve harcanan AI kredisi (mesaj metni yok).',
        days: 'Son {count} gün',
        search: 'Çalışma alanı ara',
        empty: 'Bu dönemde asistanı kullanan çalışma alanı yok.',
        cols: {
            tenant: 'Çalışma alanı',
            tenants: 'Çalışma alanı',
            members: 'Üye',
            turns: 'Yanıt',
            toolCalls: 'Araç çağrısı',
            tokens: 'Token (giriş / çıkış)',
            credits: 'Kredi',
            cost: 'Maliyet (USD)',
            errors: 'Hata',
            lastUsed: 'Son kullanım',
        },
        modelTitle: 'AI asistanı modeli',
        modelHint:
            'Panel içi asistanın yanıt verdiği anahtar ve model. Seçilmezse yukarıdaki varsayılan model kullanılır. Çağrılar çalışma alanının AI kredisinden düşer.',
        model: 'Model',
        useDefault: 'Varsayılan model',
        toolsHint:
            'Araç çağırmada iyi bir model seçin (ör. Claude Sonnet, GPT-5): asistan MCP araçlarıyla çalışır.',
    },
};

export default assistant;
