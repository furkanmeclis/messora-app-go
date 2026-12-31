import type { Messages } from '../en';

const aiApps: Messages['aiApps'] = {
    packs: {
        contacts: {
            name: 'Kişiler',
            desc: 'Kişi arama, ekleme, güncelleme ve silinenleri geri alma; mesaj izinlerini değiştirme; etiketler, gruplar, segmentler, notlar.',
        },
        inbox: {
            name: 'Gelen kutusu',
            desc: 'Konuşmaları okuma, yanıtlama, atama, devretme, kapatma; yapay zekâ taslağını gönderme; iç notlar, hazır yanıtlar.',
        },
        messaging: {
            name: 'Mesajlar',
            desc: 'WhatsApp mesajı ve onaylı şablon gönderme.',
        },
        templates: {
            name: 'Şablonlar ve teklifler',
            desc: 'Şablonları listeleme, şablon taslağı ve teklif oluşturma ve değiştirme.',
        },
        campaigns: {
            name: 'Kampanyalar',
            desc: 'Kampanya taslağı, ön kontrol, deneme mesajı, başlatma ve zamanlama, duraklatma, iptal; sonuçlar.',
        },
        automations: {
            name: 'Otomasyonlar',
            desc: 'Otomasyon oluşturma, açıp kapatma.',
        },
        webhooks: {
            name: 'Webhook’lar',
            desc: 'Webhook uç noktalarını yapılandırma ve test etme.',
        },
        library: {
            name: 'Medya kütüphanesi',
            desc: 'Çalışma alanının dosyalarını görme; dosyaları adlandırma, taşıma ve paylaşma; klasörler.',
        },
        insights: {
            name: 'Arama ve analiz',
            desc: 'Genel bakış, içgörüler, sessiz saatler, Meta fiyatları, davetler, veri taleplerinin durumu ve sağlayıcılar için müşterilerinin kullanımı; arama ve bildirimleriniz burada izin verdiğiniz alanlarla sınırlıdır.',
        },
        market: {
            name: 'Market',
            desc: 'Market’teki eklentileri durumlarıyla, bağlantılarını ve eklediklerini görme, Market bağlantısıyla eklenti önerme, kurulu bir eklentinin hassas olmayan ayarlarını görme ve değiştirme (kurma, satın alma ve kaldırma Market’te kalır).',
        },
        ai_profiles: {
            name: 'AI profilleri',
            desc: 'AI profillerini görme ve değiştirme; konuşmayı yapay zekâya devretme veya geri alma.',
        },
        support: {
            name: 'Destek',
            desc: 'Çalışma alanınızın Messora’ya açtığı destek talepleri: okuma, açma ve yanıtlama.',
        },
        departments: {
            name: 'Departmanlar',
            desc: 'Departmanlar, üyeler ve yönlendirme; görüşmeleri aktarma ya da alma ve durumunu ayarlama (sınıflandırıcı ve şirket geneli ayarlar panelde kalır).',
        },
        tickets: {
            name: 'Talepler',
            desc: 'Talepleri okuma, açma ve değiştirme; kişisine yazma ve not ekleme.',
        },
        knowledge: {
            name: 'Bilgi bankası',
            desc: 'Yapay zekânızın cevap verirken kullandığı kaynaklar, sayfalar ve cevaplar: okuma, ekleme ve değiştirme.',
        },
        iys: {
            name: 'İYS',
            desc: 'İYS’nin sizin için geçerli olup olmadığı, bildirilecek retler ve şablonlardaki eksikler; kimlik bilgileri hiç gösterilmez.',
        },
        stores: {
            name: 'Mağazalar',
            desc: 'Bağlı online mağazalarınız ve konuşmadaki müşterinin siparişleri.',
        },
        workspace: {
            name: 'Çalışma alanı ve ekip',
            desc: 'Çalışma alanı ayarları, üyeler ve roller, yapay zekâ kullanımı ve başarısız işler. Yalnızca okunur, e-posta adresleri gösterilmez.',
        },
    },
    title: 'Yapay zekâ uygulamaları',
    heroTitle: 'Messora ile yapay zekâ uygulamanızdan çalışın',
    heroBody:
        'Claude, ChatGPT ya da Cursor’a kimin yanıt beklediğini sorun veya bir kampanya hazırlatın. Bu çalışma alanında sizin adınıza, rolünüzün yetkileriyle çalışırlar.',
    connect: 'Uygulama bağlayın',
    connectHint:
        'Bunu her uygulama için bir kez, en rahat bilgisayarınızda yaparsınız.',
    other: 'Başka bir uygulama',
    otherNote: 'Uzak MCP sunucusu kabul eden her uygulama',
    claudeCodeNote: 'Terminalde',
    setupTitle: '{app} bağlantısı',
    step: {
        copy: 'Messora adresinizi kopyalayın',
        run: 'Terminalde bunu çalıştırın',
        add: '{app} içinde ekleyin',
        addOther: 'Uygulamada ekleyin',
        allow: 'Messora’da izin verin',
        allowBody:
            'Uygulama tarayıcıda Messora’yı açar. Giriş yapın, neler yapabileceğine bakın ve “Erişime izin ver” seçin.',
        done: 'Ardından burada görünür; bağlantısını istediğiniz zaman kesebilirsiniz.',
    },
    how: {
        other: 'Ayarlarında “uzak MCP sunucusu” ya da “özel bağlayıcı” bölümünü bulup adresi yapıştırın. Kimlik doğrulama sorarsa OAuth seçin.',
        claude: 'Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle, adresi yapıştırın.',
        chatgpt:
            'Ayarlar → Uygulamalar ve Bağlayıcılar → Oluştur (geliştirici modu), adresi yapıştırın, kimlik doğrulama OAuth.',
        cursor: 'Ayarlar → Tools & MCP → Yeni MCP sunucusu, adresi url olarak girin.',
        vscode: 'Komut Paleti → “MCP: Add Server” → HTTP, adresi yapıştırın.',
    },
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    send: 'Bilgisayarıma gönder',
    connected: 'Bağlı uygulamalar',
    none: 'Henüz bağlı uygulama yok.',
    mine: 'Uygulamalarım',
    everyone: 'Tüm üyeler',
    lastUsed: 'Son kullanım {when}',
    neverUsed: 'Henüz kullanılmadı',
    ended: 'Bağlantı kesildi',
    unverified: 'Doğrulanmamış',
    unverifiedBody:
        'Messora bu uygulamayı tanımıyor. Kendiniz bağlamadıysanız bağlantısını kesin.',
    may: 'Kullanabildikleri',
    facts: {
        member: 'Üye',
        since: 'Bağlanma',
        used: 'Son kullanım',
        calls: 'Şimdiye kadarki istek',
        host: 'Adres',
    },
    disconnect: 'Bağlantıyı kes',
    confirmTitle: '{app} bağlantısı kesilsin mi?',
    confirmBody:
        'Uygulama erişimini hemen kaybeder. Ancak biri yeniden izin verirse tekrar bağlanabilir.',
    disconnected: 'Uygulamanın bağlantısı kesildi.',
    can: 'Uygulamalar neler yapabilir',
    canHint:
        'Uygulamayı bağlarken bunlardan hangilerini kullanacağını siz seçersiniz. Silme, üyeler ve roller, ödemeler, güvenlik ayarları ve veri dışa aktarma uygulamalara hiçbir zaman açık değildir.',
    readOnly: 'Yalnızca okuma',
    notInPlan: 'Planınızda yok',
    notForRole: 'Rolünüz için yok',
    keptTitle: 'Planınız artık bunu içermiyor',
    keptBody:
        'Aşağıdaki uygulamalar şu anda çalışamaz. Bağlantılarını yine de kesebilirsiniz.',
};

export default aiApps;
