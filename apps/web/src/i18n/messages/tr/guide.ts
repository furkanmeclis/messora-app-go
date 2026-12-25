import type { Messages } from '../en';

const guide: Messages['guide'] = {
    sectors: {
        ecommerce: 'E-ticaret',
        retail: 'Perakende',
        health: 'Sağlık ve klinikler',
        education: 'Eğitim',
        travel: 'Turizm ve otel',
        realestate: 'Emlak',
        services: 'Hizmet işletmeleri',
        other: 'Diğer',
    },
    sectorHints: {
        services: 'Kuaför, güzellik, tamir…',
    },
    choose: 'Sektörünüz',
    chooseHint:
        'Sektörünüze göre şablon, otomasyon ve ipucu önerelim. Sonradan değiştirebilirsiniz.',
    title: 'Sektörünüz için öneriler',
    description:
        'Hazır başlangıç noktaları: örnek şablon mesajları, sektörünüze göre ayarlanmış otomasyonlar ve kısa ipuçları.',
    templates: 'Örnek şablon mesajları',
    templatesHint:
        'Taslak olarak kaydedilir: şablon oluşturucuda gözden geçirip Meta onayına gönderin.',
    automations: 'Önerilen otomasyonlar',
    automationsHint:
        "Pazar'da hazır otomasyonlar: birini açıp gizlilik beyanını onaylayarak kurun. Kapalı kurulur; kontrol edip hazır olduğunuzda açın.",
    tips: 'Kısa ipuçları',
    selectAll: 'Tümünü seç',
    selected: '{count} seçili',
    categories: {
        MARKETING: 'Pazarlama',
        UTILITY: 'Hizmet',
    },
    requiresAi: 'Yapay zekâ gerekir',
    create: 'Bunları oluştur',
    creating: 'Oluşturuluyor…',
    submitted:
        '{count} şablon Meta onayına gönderildi. Onay genellikle birkaç dakika sürer.',
    created: '{templates} şablon taslağı oluşturuldu.',
    partial: 'Bazı öğeler oluşturulamadı: {errors}',
    needsWhatsApp:
        'Önce WhatsApp’ı bağlayın: seçiminiz kaydedilir, numara bağlandığında oluşturabilirsiniz.',
    queued: 'Kaydedildi. WhatsApp’ı bağladıktan sonra oluşturabilirsiniz.',
    saveSelection: 'Seçimi kaydet',
    connectWhatsApp: 'WhatsApp’ı bağla',
    learnMore: 'Bu sektör hakkında daha fazla bilgi',
    openTemplates: 'Şablon taslaklarını aç',
    noPermission: 'Rolünüz şablon oluşturamıyor.',
    pickSector: 'Sektörü değiştir',
    none: 'Bu sektör için henüz öneri yok.',
    drafts: {
        title: 'Şablon taslakları',
        hint: 'Henüz Meta’ya gönderilmedi. Oluşturucuda açın, kontrol edin ve onaya gönderin.',
        open: 'Oluşturucuda aç',
        remove: 'Taslağı sil',
        removed: 'Taslak silindi.',
        noAccount: 'Taslakları göndermek için bir WhatsApp hesabı bağlayın.',
    },
};
export default guide;
