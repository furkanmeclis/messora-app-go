import type { Messages } from '../en';

const market: Messages['market'] = {
    title: 'Market',
    description:
        'Çalışma alanınız için hazır paketler ve entegrasyonlar. Kurulum hiç kimseye mesaj göndermez.',
    empty: 'Bu çalışma alanı için henüz bir eklenti yok.',
    installedEmpty: 'Henüz kurulu bir eklenti yok.',
    installedBadge: 'Kurulu',
    free: 'Ücretsiz',
    version: 'Sürüm {version}',
    installedOn: '{date} tarihinde kuruldu',
    kinds: {
        content: 'İçerik paketi',
        integration: 'Entegrasyon',
        addon: 'Eklenti',
        service: 'Hizmet',
    },
    detail: {
        guide: 'Kılavuz',
        adds: 'Neler ekler',
        addsHint:
            'Çalışma alanının dilinde oluşturulur. Aynı adla zaten var olan etiket, grup ve segmentler yeniden oluşturulmaz, onlar kullanılır.',
        privacy: 'Gizlilik beyanı',
        privacyVersion: 'Beyan sürümü {version}',
    },
    preview: {
        title: 'Önizleme',
        hint: 'Kurulumun oluşturacakları, görünecekleri haliyle. Önizleme hiçbir şey kurmaz ve kimseye bir şey göndermez; şablonlar Meta’ya gönderilmez.',
        tabs: {
            automations: 'Otomasyonlar',
            templates: 'Şablonlar',
            tags: 'Etiketler',
            segments: 'Segmentler',
        },
        disabled: 'Kapalı olarak oluşturulur.',
        draft: 'Taslak olarak oluşturulur, gönderilmez.',
    },
    items: {
        tag: 'Etiketler',
        group: 'Kişi grupları',
        segment: 'Segmentler',
        template_draft: 'WhatsApp şablon taslakları',
        automation: 'Otomasyonlar (kapalı)',
    },
    privacy: {
        role: 'Veriyi kim işler',
        flows: 'Messora dışına çıkan veriler',
        noFlows: 'Hiçbir veri Messora dışına çıkmaz.',
        stored: "Messora'nın sakladıkları",
        notDone: 'Asla yapmadıkları',
        responsibility: 'Sizin sorumluluğunuz',
        subprocessor: 'Bir üçüncü taraf Messora adına veri işler.',
        noSubprocessor: 'Hiçbir üçüncü taraf veri işlemez.',
        optional: 'isteğe bağlı',
    },
    install: {
        button: 'Kur',
        title: '{name} kurulsun',
        intro: "Aşağıdaki öğeler çalışma alanına eklenir. Hiç kimseye mesaj gönderilmez ve hiçbir şablon Meta'ya gönderilmez.",
        accept: 'Gizlilik beyanını (sürüm {version}) okudum ve bu çalışma alanı için kabul ediyorum.',
        confirm: 'Kur',
        done: '{name} kuruldu.',
        afterTitle: 'Kuruldu',
        afterTemplates:
            "WhatsApp şablonları taslak olarak eklendi: her birini açıp kontrol edin ve Meta'ya onaya kendiniz gönderin. Otomasyonlar siz açana kadar kapalı kalır.",
        openItem: 'Aç',
        missing: 'Silinmiş',
        reused: 'mevcut',
    },
    uninstall: {
        button: 'Kaldır',
        title: '{name} kaldırılsın mı?',
        description:
            'Eklentinin oluşturduğu ve o günden beri kimsenin değiştirmediği ya da kullanmadığı öğeler silinir. Diğer her şey çalışma alanında kalır ve kaldırmadan sonra listelenir.',
        confirm: 'Kaldır',
        done: '{name} kaldırıldı.',
        keptTitle: 'Çalışma alanında kalanlar',
        removedTitle: 'Silinenler',
        nothingRemoved: 'Hiçbir şey silinmedi.',
        reasons: {
            existed: 'kurulumdan önce de vardı',
            modified: 'kurulumdan sonra değiştirildi',
            has_contacts: 'bu etiketi taşıyan kişiler var',
            has_members: 'grupta kişiler var',
            in_use: 'bir kampanya kullanıyor',
            enabled: 'otomasyon açık',
            has_runs: 'otomasyon çalıştı',
        },
    },
    tabs: {
        catalogue: 'Katalog',
        installed: 'Kurulu',
    },
};
export default market;
