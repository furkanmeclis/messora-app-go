import type { Messages } from '../en';

const acquisition: Messages['acquisition'] = {
    nav: 'Edinim',
    title: 'Edinim',
    description:
        'Yeni firmalar nereden geliyor: her kaydın ilk pazarlama teması, e-posta onayı ve ücretli müşteriye dönüşüm.',
    from: 'Başlangıç',
    to: 'Bitiş',
    export: 'CSV indir',
    truncated:
        'Yalnızca en yeni {count} kayıt gösteriliyor. Daha kısa bir aralık seçin.',
    cards: {
        signups: 'Kayıt',
        verified: 'E-postasını onaylayan',
        paying: 'Ödeme yapan',
        conversion: 'Ücretliye dönüşüm',
        ofSignups: 'kayıtların {value} kadarı',
    },
    bySource: 'Kaynağa göre',
    byMedium: 'Kanala göre',
    byCampaign: 'Kampanyaya göre',
    bucket: {
        key: 'Ad',
        signups: 'Kayıt',
        paying: 'Ödeyen',
        rate: 'Oran',
    },
    columns: {
        date: 'Tarih',
        company: 'Firma',
        source: 'Kaynak',
        medium: 'Kanal',
        campaign: 'Kampanya',
        landing: 'Giriş sayfası',
        lastTouch: 'Son temas',
        plan: 'Plan',
        status: 'Durum',
        verified: 'E-posta',
        paying: 'Ödeme',
    },
    yes: 'Evet',
    no: 'Hayır',
    verifiedYes: 'Onaylı',
    verifiedNo: 'Bekliyor',
    admin: 'Yönetici açtı',
    direct: 'Doğrudan',
    none: 'Yok',
    empty: 'Bu aralıkta açılan firma yok.',
    invalidRange:
        'Başlangıç tarihi bitiş tarihinden sonra olamaz ve aralık en fazla iki yıl olabilir. Varsayılan aralık gösteriliyor.',
};

export default acquisition;
