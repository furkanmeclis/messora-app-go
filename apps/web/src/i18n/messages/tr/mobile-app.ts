import type { Messages } from '../en';

const mobileApp: Messages['mobileApp'] = {
    nav: {
        versions: 'Sürümler',
        sourceMaps: 'Kaynak haritaları',
    },
    platform: { ios: 'iOS', android: 'Android' },
    versions: {
        title: 'Uygulama sürümleri',
        description:
            'Mağazalardaki en yeni sürüm ve hâlâ kullanılabilecek en eski sürüm. Daha eski uygulamalar güncelleme ekranı gösterir.',
        latest: 'En yeni sürüm',
        latestHint: 'Uygulama bundan eskiyse güncellemeyi önerir.',
        minimum: 'En düşük sürüm',
        minimumHint:
            'Daha eski uygulamalar kullanılmadan önce güncellenmelidir. Boş: sınır yok.',
        storeUrl: 'Mağaza bağlantısı',
        messageTr: 'Güncelleme mesajı (Türkçe)',
        messageEn: 'Güncelleme mesajı (İngilizce)',
        messageHint: 'İsteğe bağlı. Boş: uygulamanın kendi metni.',
        badVersion: 'Sürümleri 1.0.1 biçiminde yazın.',
        aboveLatest:
            'En düşük sürüm en yeni sürümden daha yeni. Her kullanıcıdan mağazada henüz olmayan bir güncelleme istenir.',
        impact: '{total} etkin cihazdan {below} tanesi daha eski ve güncellemek zorunda kalacak.',
        impactUnknown: '{count} cihaz sürümünü henüz bildirmedi.',
        impactLoading: 'Güncellemesi gerekecek cihazlar sayılıyor…',
        noVersion: 'bilinmiyor',
        audited: 'Her değişiklik denetim kaydına yazılır.',
        updatedAt: 'Son değişiklik: {time}.',
        saved: 'Uygulama sürümleri kaydedildi',
    },
    errors: {
        title: 'Uygulama hataları',
        description:
            'Mobil uygulamanın bildirdiği hatalar ve çökmeler, gruplanmış olarak. Raporlar 90 gün saklanır; mesaj içeriği veya kişisel veri içermez.',
        empty: 'Bildirilmiş hata yok.',
        search: 'Hatalarda ara',
        version: 'Sürüm',
        allPlatforms: 'Tüm platformlar',
        allKinds: 'Tüm türler',
        back: 'Uygulama hataları',
        saved: 'Hata güncellendi',
        columns: {
            error: 'Hata',
            kind: 'Tür',
            platforms: 'Platform',
            versions: 'Sürümler',
            count: 'Rapor',
            installs: 'Kurulum',
            lastSeen: 'Son görülme',
            status: 'Durum',
        },
        kinds: {
            js_error: 'JavaScript hatası',
            js_fatal: 'Ölümcül JavaScript hatası',
            native_crash: 'Yerel çökme',
            anr: 'Yanıt vermiyor',
        },
        reasons: {
            background_exit: 'Arka planda kapanamadı (sistem sonlandırdı)',
        },
        detail: {
            firstSeen: 'İlk görülme',
            lastSeen: 'Son görülme',
            resolvedIn: 'Çözüldüğü sürüm',
            regressionHint:
                'Daha yeni bir sürüm bildirirse kendiliğinden yeniden açılır.',
            versions: 'Sürümler',
            version: 'Sürüm',
            reports: 'Son raporlar',
            occurredAt: 'Zaman',
            reportPeriodEnd: 'Rapor döneminin sonu',
            reportPeriodHint:
                'iOS çökmenin anını değil, rapor döneminin sonunu bildirir: çökme bundan önce oldu. Güncelleme de raporu gönderen güncellemedir.',
            update: 'Güncelleme',
            device: 'Cihaz',
            locale: 'Dil',
            screen: 'Ekran',
            signedIn: 'Oturum açık',
            stack: 'Yığın',
            symbolicated: 'Çözümlendi',
            notSymbolicated: 'Çözümlenmedi',
            showRaw: 'Gönderildiği gibi göster',
            showSymbolicated: 'Çözümlenmiş göster',
            showReadable: 'Okunur göster',
            crashedThreadEmpty:
                'iOS, çöken iş parçacığının yığınını boş gönderdi; bu rapor uygulamanın nerede kaldığını göstermiyor. Öteki iş parçacıkları yalnızca o sırada çalışıyordu.',
            crashedThreadMissing:
                'Rapor, çöken iş parçacığına gelmeden kesilmiş. Aşağıdaki iş parçacıkları yalnızca o sırada çalışıyordu.',
            breadcrumbs: 'Hatadan önceki adımlar',
            noBreadcrumbs: 'Kaydedilmiş adım yok.',
        },
    },
    sourceMaps: {
        title: 'Kaynak haritaları',
        description:
            'Derlemelerin JavaScript kaynak haritaları. Haritası olan bir sürümün hata yığınları uygulamanın kendi dosyalarını ve satırlarını gösterir.',
        token: 'Yükleme anahtarı',
        tokenSet: '{hint} ile biten bir anahtar var ({time} oluşturuldu).',
        tokenUnset:
            'Henüz anahtar yok. Derleme hattı (EAS) için bir tane oluşturun.',
        shownOnce:
            'Anahtarı şimdi kopyalayın: yalnızca bir kez gösterilir. Derleme sırlarına MESSORA_SOURCEMAP_TOKEN olarak kaydedin.',
        create: 'Anahtar oluştur',
        rotate: 'Yeni anahtar oluştur',
        rotateTitle: 'Yükleme anahtarı değiştirilsin mi?',
        rotateWarning:
            'Mevcut anahtar hemen çalışmaz olur. Onu kullanan derlemelere yenisi verilmelidir.',
        rotated: 'Yeni yükleme anahtarı oluşturuldu',
        howTo: 'Her derleme veya güncellemeden sonra haritasını yükleyin:',
        uploaded: 'Yüklenen haritalar',
        empty: 'Henüz kaynak haritası yüklenmedi.',
        build: 'Derleme',
        size: 'Boyut',
        uploadedAt: 'Yüklenme',
    },
    prompt: {
        title: 'Messora uygulamasını edinin',
        body: 'Konuşmalarınızı yanıtlayın ve kampanyalarınızı iPhone ile iPad’den takip edin.',
        cta: 'App Store',
        dismiss: 'Şimdi değil',
    },
    menu: 'Mobil uygulama',
};

export default mobileApp;
