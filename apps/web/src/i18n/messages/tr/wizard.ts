import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: '{organization} kurulumu',
    stepOf: 'Adım {current} / {total}',
    stepDone: 'tamamlandı',
    skip: 'Şimdilik geç',
    finish: 'Bitir',
    exit: 'Sonra bitir',
    steps: {
        industry: 'Sektör',
        email: 'E-posta',
        whatsapp: 'WhatsApp',
        team: 'Ekip',
    },
    industry: {
        title: 'Sektörünüz',
        bodyConnected:
            'Hazır mesaj şablonlarını Meta onayına gönderelim. Siz göndermeden hiçbiri müşteriye gitmez. Metinlerdeki ad, yer ve ürünler örnektir.',
        body: 'Seçiminize göre birkaç hazır mesaj şablonu ekleyelim. Hiçbiri siz göndermeden gitmez.',
    },
    whatsappMethod: {
        techProvider: 'Meta ile bağlan (önerilen)',
        techProviderHint:
            'Facebook ile giriş yapıp WhatsApp Business hesabınızı seçin ya da oluşturun: kopyalanacak anahtar yok.',
        ownApp: 'Kendi Meta uygulamam',
        ownAppHint:
            'Meta’da kendiniz kurduğunuz uygulama, sistem kullanıcısı ve anahtarla bağlanın.',
        inProgress: 'Meta ile bağlantı sürüyor: {name}.',
    },
    email: {
        title: 'Giden e-posta',
        body: 'Davet ve şifre sıfırlama e-postaları göndermek için bir SMTP sunucusu bağlayın.',
    },
    whatsapp: {
        bodyMeta:
            'Facebook ile giriş yapın, numaranızı seçin ve gelen kodu girin. Birkaç dakika sürer.',
        titleConnected: 'WhatsApp numaranız bağlandı',
        title: 'WhatsApp numaranızı bağlayın',
        body: "Meta'daki WhatsApp Business hesabınızı ekleyin. WABA ID ve kalıcı erişim token'ı gerekir.",
        connected: '{name} bağlandı.',
        openChannels: 'Hesap bağla',
        later: "Hesapları istediğiniz zaman Kanallar'dan bağlayabilirsiniz.",
        name: 'Hesap adı',
        namePlaceholder: 'Acme WhatsApp',
        wabaId: 'WhatsApp Business Hesap ID',
        appId: 'Uygulama ID',
        accessToken: "Kalıcı erişim token'ı",
        appSecret: 'Uygulama gizli anahtarı (app secret)',
        appSecretHint:
            "Uygulamanızın gönderdiği her webhook'un imzasını doğrular. Zorunludur.",
        connect: 'Bağla',
        connecting: 'Bağlanıyor…',
        guide: 'Bunları nerede bulurum?',
    },
    team: {
        title: 'Ekibinizi davet edin',
        body: 'Davet e-postayla gider. Şimdi kimseyi eklemeden de bitirebilirsiniz.',
        email: 'E-posta adresi',
        role: 'Rol',
        addAnother: 'Bir kişi daha ekle',
        invited: '{count} davet gönderildi',
        linkHint:
            'E-posta kapalı; her davet bağlantısını kopyalayıp kendiniz gönderin:',
        inviteAndFinish: 'Davet et ve bitir',
        copyLink: 'Bağlantıyı kopyala',
    },
};
export default wizard;
