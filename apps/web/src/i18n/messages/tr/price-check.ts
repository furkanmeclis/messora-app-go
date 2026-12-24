import type { Messages } from '../en';

/** The checks of the published prices (platform admin panel). */
const priceCheck: Messages['priceCheck'] = {
    title: 'Fiyat kontrolü',
    aiAbout:
        'Sağlayıcıların fiyat sayfaları günde bir kez okunur. Fiyatlar kendiliğinden değişmez; farkları siz uygularsınız.',
    metaAbout:
        'Yeni bir fiyat kartı çıktı mı diye Meta’nın fiyat sayfası günde bir kez okunur. Meta fiyatları otomatik okunacak biçimde sunmaz; kartı CSV olarak siz içe aktarırsınız.',
    check: 'Şimdi kontrol et',
    checking: 'Kontrol ediliyor…',
    lastCheck: 'Son kontrol:',
    lastRead: 'Son okuma:',
    lastUpdate: 'Fiyatların son güncellenmesi:',
    notYet: 'henüz yok',
    source: 'Resmi sayfa',
    off: 'Bu sunucuda günlük kontrol kapalı. “Şimdi kontrol et” düğmesini kullanın.',
    failed: 'Sayfa okunamadı',
    failedHint:
        'Fiyatlar olduğu gibi kalır. Resmi sayfaya elle bakın; kontrol her saat yeniden denenir.',
    state: {
        never: 'Henüz kontrol edilmedi',
        failed: 'Kontrol başarısız',
        open: 'Farklı fiyatlar',
        ok: 'Güncel',
    },
    metaState: {
        never: 'Henüz kontrol edilmedi',
        failed: 'Kontrol başarısız',
        open: 'Eksik kart var',
        ok: 'Güncel',
    },
    differences: '{count} fark',
    inForce: 'Yürürlükte, başlangıç',
    upcoming: 'Duyuruldu, başlangıç',
    imported: 'İçe aktarıldı',
    missing: 'İçe aktarılmadı',
    metaTodo: 'Kartı Meta’nın sayfasından indirip aşağıdan içe aktarın.',
    new: 'Fiyatı yok',
    heldBadge: 'İnceleme bekliyor',
    held: {
        big_change:
            'Bir fiyat iki katından fazla arttı ya da yarısının altına indi.',
        zero: 'Bir fiyat sıfır.',
        output_below_input: 'Çıkış, girişten ucuz.',
        cache_above_input: 'Önbellek okuma, girişten pahalı.',
        threshold_removed: 'Uzun isteklerin fiyatı kalkmış.',
        currency: 'Şimdiki fiyat ABD doları değil.',
    },
    rates: {
        input: 'Giriş',
        output: 'Çıkış',
        cached_input: 'Önbellek okuma',
        cache_write_5m: 'Önbellek yazma',
        cache_write_1h: 'Önbellek yazma (1 saat)',
    },
    over: '{count} token üstü istekler:',
    apply: 'Uygula',
    reviewApply: 'İncele ve uygula',
    applyAll: 'Hepsini uygula ({count})',
    applyTitle: 'Yeni fiyat uygulansın mı? ({count})',
    applyBody:
        'Bugünden itibaren geçerli olur. Kaydedilmiş maliyetler değişmez.',
    applyHeld:
        'Bu değişiklik olağan dışı. Önce resmi sayfayla karşılaştırın. Bugünden itibaren geçerli olur.',
    applied: '{count} fiyat uygulandı',
    showAll: 'Hepsini göster ({count})',
    showLess: 'Daha az göster',
    unlisted: 'Sayfada yok, elle kontrol edin:',
    notChecked:
        '1M token başına ABD doları. DeepSeek fiyatları kontrol edilmez.',
};

export default priceCheck;
