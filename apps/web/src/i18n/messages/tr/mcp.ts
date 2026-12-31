import type { Messages } from '../en';

const mcp: Messages['mcp'] = {
    categories: {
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
            desc: 'Departmanlar, üyeler ve yönlendirme; konuşmaları aktarma ya da alma ve durumunu ayarlama (kendi yönlendirme sisteminiz ve şirket geneli ayarlar panelde kalır).',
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
    consent: {
        metaTitle: 'Uygulama bağla',
        title: '{client}, Messora çalışma alanınızda çalışmak istiyor',
        subtitle:
            'Bağlantıyı kesene kadar sizin adınıza, yalnızca rolünüzün yetkileriyle çalışır.',
        verified: 'Tanınan uygulama',
        unverified: 'Doğrulanmamış uygulama',
        unverifiedBody:
            'Messora bu uygulamayı tanımıyor. Yalnızca bağlantıyı kendiniz başlattıysanız ve uygulamaya güveniyorsanız devam edin.',
        claims: 'Bu uygulama kendini {brand} olarak tanıtıyor ama kodları {brand} yerine {host} adresine gidiyor. Emin değilseniz devam etmeyin.',
        claimsMetadata:
            'Bu uygulama kendini {brand} olarak tanıtıyor ama bilgileri {host} adresinden geliyor ve kodları {brand} yerine {redirect} adresine gidiyor. Emin değilseniz devam etmeyin.',
        metadataHost: 'Uygulama bilgilerinin kaynağı',
        workspace: 'Çalışma alanı',
        signedInAs: '{name} · {email} olarak giriş yapıldı',
        switch: 'Başka bir çalışma alanı kullan',
        accessTitle: 'Yapabilecekleri',
        accessHint:
            'Yalnızca rolünüzün izin verdikleri. Çalışma alanını silme, üye ve rol yönetimi, ödeme, API anahtarları, güvenlik ayarları ve veri dışa aktarma uygulamalara hiçbir zaman açık değildir.',
        tools: '{count} araç|{count} araç',
        readOnly: 'Yalnızca okuma',
        notInPlan: 'Planınızda yok',
        noneForRole: 'Rolünüze kapalı',
        redirect: 'Ardından {host} adresine dönersiniz.',
        existing:
            'Bu uygulamayı daha önce bağladınız: yeniden izin verirseniz erişimi güncellenir.',
        approve: 'Erişime izin ver',
        deny: 'Vazgeç',
        approving: 'Bağlanıyor…',
        planTitle: 'Planınızda MCP sunucusu yok',
        planBody:
            'Claude, ChatGPT veya Cursor gibi yapay zekâ uygulamalarını bağlamak için çalışma alanının planını yükseltin.',
        errorTitle: 'Bu bağlantı sürdürülemiyor',
        back: 'Uygulamaya dön',
        toPanel: 'Messora’ya git',
        support:
            'Destek oturumları uygulama bağlayamaz. Devam etmek için kendi hesabınızla giriş yapın.',
    },
    page: {
        endpointTitle: 'MCP adresi',
        endpointHint:
            'Bu adresi yapay zekâ uygulamanıza uzak MCP sunucusu (özel bağlayıcı) olarak ekleyin. Uygulama izin vermeniz için Messora’yı açar.',
        copy: 'Kopyala',
        copied: 'Adres kopyalandı',
        howTitle: 'Nasıl bağlanır',
        how: {
            claude: 'Ayarlar → Bağlayıcılar → Özel bağlayıcı ekle, adresi yapıştırın.',
            chatgpt:
                'Ayarlar → Uygulamalar ve Bağlayıcılar → Oluştur (geliştirici modu), adresi yapıştırın, kimlik doğrulama OAuth.',
            cursor: 'Ayarlar → Tools & MCP → Yeni MCP sunucusu, adresi url olarak girin.',
            vscode: 'Komut Paleti → “MCP: Add Server” → HTTP, adresi yapıştırın.',
        },
        packsTitle: 'Araç paketleri',
        packsHint: 'Bütün paketlerle size açık araç sayısı: {count}.',
        locked: 'Planda yok',
        notInstalled: 'Kurulu değil',
        paused: 'Duraklatıldı',
        requiresInactive: 'Gereken uzantı kapalı',
        mine: 'Uygulamalarım',
        workspace: 'Tüm üyeler',
        listTitle: 'Bağlı uygulamalar',
        columns: {
            app: 'Uygulama',
            member: 'Üye',
            access: 'Erişim',
            lastUsed: 'Son kullanım',
            calls: 'Çağrı',
            connected: 'Bağlandı',
            status: 'Durum',
        },
        active: 'Bağlı',
        revoked: 'Bağlantı kesildi',
        never: 'Hiç',
        disconnect: 'Bağlantıyı kes',
        confirmTitle: '{client} bağlantısı kesilsin mi?',
        confirmBody:
            'Uygulama erişimini hemen kaybeder. Yeniden bağlanması için birinin tekrar izin vermesi gerekir.',
        disconnected: 'Uygulamanın bağlantısı kesildi',
        emptyTitle: 'Henüz bağlı uygulama yok',
        emptyBody:
            'Messora ile oradan çalışmak için MCP adresini Claude, ChatGPT, Cursor veya başka bir yapay zekâ uygulamasına ekleyin.',
        unverified: 'Doğrulanmamış',
        all: 'Tüm paketler',
    },
    admin: {
        title: 'MCP bağlantıları',
        description:
            'MCP sunucusu üzerinden firmalara bağlanan yapay zekâ uygulamaları; istediğinizin bağlantısını kesin.',
        search: 'Uygulama, üye e-postası veya firma',
        active: 'Canlı bağlantı',
        tenants: 'Firma',
        calls: 'Araç çağrısı',
        status: { all: 'Tümü', active: 'Bağlı', revoked: 'Kesildi' },
        columns: {
            company: 'Firma',
            app: 'Uygulama',
            member: 'Üye',
            access: 'Erişim',
            lastUsed: 'Son kullanım',
            calls: 'Çağrı',
            connected: 'Bağlandı',
            status: 'Durum',
        },
        revoke: 'Bağlantıyı kes',
        confirmTitle: 'Bu uygulamanın bağlantısı kesilsin mi?',
        confirmBody:
            'Bağlantının bütün token’ları hemen sona erer; firmanın denetim kaydına yazılır.',
        revoked: 'Bağlantı kesildi',
        empty: 'Bağlantı yok',
    },
    gate: {
        title: 'Admin MCP',
        description:
            'Claude gibi bir yapay zekâ uygulamasını yönetim paneline bağlayın: hataları ayıklar, destek taleplerini yanıtlar ve rakamları okur; sizin adınıza.',
        endpointTitle: 'Admin MCP adresi',
        endpointHint:
            'Bu adresi yapay zekâ uygulamanıza uzak MCP sunucusu (özel bağlayıcı) olarak ekleyin. Uygulama onay için bu paneli açar; iki adımlı giriş şarttır.',
        warning:
            'Uygulamanın yazdığı destek yanıtları müşteriye hemen e-postayla gider. Okumalar dahil her araç çağrısı denetim kaydına yazılır.',
        toolsTitle: 'Araçlar',
        groups: {
            errors: 'Hatalar',
            mobile: 'Mobil uygulama',
            support: 'Destek',
            companies: 'Firmalar ve kullanıcılar',
            system: 'Sistem',
            google: 'Google ve edinim',
        },
        readOnly: 'Salt okunur',
        writes: 'Değişiklik yapar',
        connectionsTitle: 'Bağlantılar',
        columns: {
            app: 'Uygulama',
            admin: 'Yönetici',
            calls: 'Çağrı',
            lastUsed: 'Son kullanım',
            connected: 'Bağlandı',
            status: 'Durum',
        },
        mine: 'Siz',
        status: { active: 'Bağlı', revoked: 'Kesildi' },
        revoke: 'Bağlantıyı kes',
        confirmTitle: 'Bu uygulamanın bağlantısı kesilsin mi?',
        confirmBody:
            'Bağlantının bütün token’ları hemen sona erer; uygulamaya yeniden izin vermek gerekir.',
        revoked: 'Bağlantı kesildi',
        empty: 'Henüz bağlı uygulama yok',
        consent: {
            metaTitle: 'Yönetim paneline uygulama bağla',
            title: '{client}, Messora yönetim panelinde çalışmak istiyor',
            subtitle:
                'Bağlantıyı kesene kadar sizin adınıza, platform yöneticisi yetkisiyle çalışır. İki adımlı giriş şartı sürer.',
            accessTitle: 'Yapabilecekleri',
            accessHint:
                'Faturalama, ödemeler, planlar, yönetici hesapları ve ayarlar uygulamalara hiçbir zaman açılmaz.',
            reply: 'Yazdığı destek yanıtları müşteriye hemen gider.',
        },
    },
    via: '{client} üzerinden (MCP)',
};
export default mcp;
