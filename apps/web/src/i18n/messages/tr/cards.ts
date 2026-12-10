import type { Messages } from '../en';

const cards: Messages['cards'] = {
    pay: {
        button: 'Kartla öde',
        title: 'Kartla öde',
        description:
            'Ödemeyi PayTR’nin güvenli sayfasında yaparsınız; 3-D Secure bu sayfada çalışır. Messora kart numaranızı hiçbir zaman görmez.',
        amount: 'Tutar (vergi dahil)',
        store: 'Kartımı otomatik yenilemeler için kaydet',
        storeHint:
            'Yalnızca PayTR’nin kart anahtarı saklanır. Kartı istediğiniz zaman silebilirsiniz.',
        continue: 'Ödemeye geç',
        opening: 'Ödeme sayfası açılıyor…',
        test: 'Test modu: gerçek bir çekim yapılmaz.',
        frameTitle: 'PayTR güvenli ödeme',
        disabled:
            'Kartla ödeme henüz kullanılamıyor; havale ile ödeyebilirsiniz.',
    },
    result: {
        successTitle: 'Ödemeniz alındı',
        success:
            'Teşekkürler. {number} numaralı proforma ödendi; makbuz e-postanıza gönderiliyor.',
        pendingTitle: 'Ödemeniz onaylanıyor…',
        pending: 'PayTR ödemeyi onaylıyor. Bu genellikle birkaç saniye sürer.',
        failedTitle: 'Ödeme gerçekleşmedi',
        failed: 'Kartınızdan çekim yapılmadı. Tekrar deneyebilir ya da havale ile ödeyebilirsiniz.',
        reason: 'Neden: {reason}',
        back: 'Faturalamaya dön',
        notFound: 'Bu ödeme bulunamadı.',
    },
    saved: {
        title: 'Kayıtlı kartlar',
        description:
            'Otomatik yenileme için PayTR’de saklanan kartlar. Yalnızca bir anahtar tutulur; yenilemeleri varsayılan kart öder.',
        none: 'Kayıtlı kart yok. Bir proformayı kartla öderken “Kartımı kaydet”i seçin.',
        expires: 'Son kullanma {month}/{year}',
        default: 'Varsayılan',
        makeDefault: 'Varsayılan yap',
        delete: 'Sil',
        deleteTitle: 'Bu kart silinsin mi?',
        deleteBody:
            'Kart PayTR’de de silinir. Kayıtlı kart kalmazsa otomatik yenileme kapanır.',
        deleted: 'Kart silindi.',
        defaultSet: 'Varsayılan kart değişti.',
    },
    autoRenew: {
        label: 'Otomatik yenileme',
        hint: 'Varsayılan kart, dönem bitmeden {days} gün önce yenilemeyi öder; başarısız çekimler yeniden denenir. Dilediğiniz zaman kapatabilirsiniz; kapalıyken kart çekilmez.',
        on: 'Otomatik yenileme açıldı.',
        off: 'Otomatik yenileme kapatıldı.',
        needsCard: 'Önce bir kart kaydedin.',
    },
    tier: {
        label: 'Kişi sayısı',
        range: '{min}–{max} kişi',
        unlimited: '{min}+ kişi',
        extra: '+{price}',
        current: 'Kişi aralığı: {range}',
        pending: 'Bir sonraki yenilemeden itibaren: {range}',
    },
    quota: {
        title: 'Bu dönemki kişiler',
        hint: 'Fatura dönemi içinde oluşturulan her kişi sayılır, silinenler de; sayım bir sonraki dönemle yeniden başlar.',
    },
    admin: {
        nav: {
            paytr: 'Kartla ödeme (PayTR)',
            callbacks: 'PayTR bildirimleri',
            cardPayments: 'Kart ödemeleri',
            fx: 'Döviz kuru',
        },
        paytr: {
            title: 'Kartla ödeme (PayTR)',
            description:
                'PayTR mağaza ayarları. Anahtar ve tuz şifreli saklanır, bir daha gösterilmez.',
            enabled: 'Kartla ödeme açık',
            merchantId: 'Mağaza no (merchant_id)',
            merchantKey: 'Mağaza anahtarı (merchant_key)',
            merchantSalt: 'Mağaza tuzu (merchant_salt)',
            secretSet: 'Kayıtlı — değiştirmek için yenisini girin',
            secretMissing: 'Girilmedi',
            testMode: 'Test modu',
            testModeHint:
                'PayTR test modu: ödemeler canlı değildir (canlı ödemeler için kapatın).',
            callbackUrl:
                'Bildirim URL’si (PayTR paneli → Ayarlar → Bildirim URL)',
            allowedIps: 'İzin verilen bildirim adresleri',
            allowedIpsHint:
                'Her satıra bir IP adresi ya da CIDR aralığı. Boş: her adres (hash her zaman kontrol edilir).',
            autoRenewDays: 'Kayıtlı kartları dönem bitmeden kaç gün önce çek',
            retryDays: 'Yeniden deneme (gün, virgülle)',
            saved: 'PayTR ayarları kaydedildi.',
        },
        callbacks: {
            title: 'PayTR bildirimleri',
            description:
                'PayTR’nin gönderdiği her bildirim; hash kontrolü ve işlem sonucu. Başarısız olan yeniden işlenebilir.',
            received: 'Geliş',
            order: 'Sipariş no',
            company: 'Firma',
            status: 'PayTR durumu',
            statuses: { success: 'Başarılı', failed: 'Başarısız' },
            amount: 'Tutar',
            hash: 'Hash',
            hashOk: 'geçerli',
            hashBad: 'geçersiz',
            ip: 'Gönderen',
            outcome: 'Sonuç',
            outcomes: {
                processed: 'İşlendi',
                duplicate: 'Daha önce uygulanmış',
                rejected: 'Reddedildi',
                failed: 'Başarısız',
                unknown_order: 'Bilinmeyen sipariş',
            },
            payload: 'İçerik',
            reprocess: 'Yeniden işle',
            reprocessed: 'Yeniden işlendi: {outcome}.',
            all: 'Tüm sonuçlar',
        },
        payments: {
            title: 'Kart ödemeleri',
            description:
                'Tüm firmaların PayTR sayfasında yaptığı ödemeler ve otomatik yenileme çekimleri.',
            kind: { checkout: 'Ödeme sayfası', recurring: 'Otomatik yenileme' },
            status: {
                pending: 'Bekliyor',
                paid: 'Ödendi',
                failed: 'Başarısız',
            },
            attempt: '{n}. deneme',
            nextAttempt: 'Sonraki deneme {date}',
            refunded: '{amount} iade edildi',
            proforma: 'Proforma',
            refund: 'İade et',
            refundTitle: 'PayTR üzerinden iade',
            refundBody:
                'Tutar karta geri döner. Ödemenin sağladıkları (dönem, kredi) geri alınmaz: firmanın faturalamasından düzeltin.',
            refundAmount: 'Tutar ({currency})',
            refundReason: 'Gerekçe',
            refunded_ok: 'İade PayTR’ye gönderildi.',
            inquiry: 'PayTR’ye sor',
            inquiryResult:
                'PayTR: {state} · tahsil edilen {collected} · iade {refunded}',
            paidState: 'ödendi',
            notPaidState: 'ödenmedi',
        },
        fx: {
            title: 'Döviz kuru',
            description:
                'Merkez Bankası’nın USD → TL döviz alış kuru. Satışlar bu kura doğrudan bağlı değildir: TL fiyatlar, Faturalama ayarlarındaki TL fiyat kurundan hesaplanır ve bu kur yalnızca onu doldurmak için kullanılabilir. Günlük kur açıkken TCMB bülteni (today.xml) saatte bir çekilir.',
            current: 'Güncel kur',
            updated: '{date} tarihinde güncellendi',
            lastBulletin: 'Son TCMB bülteni: {date}',
            fetchError: 'Son alım başarısız: {error} — son kur geçerli kalır.',
            auto: 'Günlük TCMB kuru',
            rateType: 'TCMB alanı',
            forexSelling: 'Döviz satış',
            banknoteSelling: 'Efektif satış',
            fetch: 'Şimdi al',
            fetched: 'TCMB bülteni alındı.',
            manual: 'Kuru elle gir',
            manualHint:
                'Hemen kaydedilir. Günlük kur açıkken bir sonraki bülten bunun yerini alır.',
            apply: 'Uygula',
            applied: 'Kur uygulandı.',
            settingsSaved: 'Döviz kuru ayarları kaydedildi.',
            history: 'Geçmiş',
            day: 'Gün',
            currency: 'Para birimi',
            source: 'Kaynak',
            rate: 'Kur',
            sources: { tcmb: 'TCMB', manual: 'Elle' },
            inEffect: 'uygulandı',
        },
        tiers: {
            title: 'Kişi aralıkları',
            description:
                'Planın satıldığı kişi aralıkları. Aralığın fiyatı planın fiyatına eklenir; üst sınırı firmanın kişi limitidir. Aralık istemiyorsanız listeyi boş bırakın.',
            key: 'Anahtar',
            max: 'En çok (kişi; 0 = sınırsız)',
            monthly: 'Aylık (USD)',
            yearly: 'Yıllık (USD, boş = 10 ay)',
            add: 'Aralık ekle',
            remove: 'Kaldır',
            save: 'Aralıkları kaydet',
            saved: 'Kişi aralıkları kaydedildi.',
        },
    },
};

export default cards;
