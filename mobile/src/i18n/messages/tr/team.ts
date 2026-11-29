import type { Messages } from '../en';

const team: Messages['team'] = {
    title: 'Ekip',
    tabs: { members: 'Üyeler', invitations: 'Davetler', roles: 'Roller' },
    you: 'Siz',
    yourRole: 'Rolünüz',
    membersHidden:
        'Üye listesini ekibi yönetenler görebilir. Gerekirse bir yöneticiye danışın.',
    empty: 'Henüz üye yok.',
    status: { active: 'Etkin', disabled: 'Devre dışı' },
    twoFactorOn: '2FA açık',
    twoFactorOff: '2FA kapalı',
    lastSignIn: 'Son oturum {when}',
    neverSignedIn: 'Hiç oturum açmadı',
    activity: 'Etkinlik',
    activityHint:
        'Messora her üyenin en son ne zaman oturum açtığını gösterir; anlık çevrimiçi durumu izlenmez.',
    email: 'E-posta',
    role: 'Rol',
    timezone: 'Saat dilimi',
    memberSince: '{date} tarihinden beri üye',
    roles: {
        owner: 'Sahip',
        admin: 'Yönetici',
        manager: 'Müdür',
        agent: 'Temsilci',
    },
    roleSummary: {
        owner: 'Tema ve diğer sahipler dahil her şey.',
        admin: 'Çalışma alanını yönetir: kullanıcılar, kanallar, ayarlar ve tüm özellikler.',
        manager:
            'Mesajlaşmayı yönetir: kişiler, kampanyalar, şablonlar ve otomasyonlar.',
        agent: 'Gelen kutusunda müşterilere cevap verir.',
    },
    permissionCount: '{total} yetkiden {count}',
    invite: {
        button: 'Davet et',
        title: 'Üye davet edin',
        body: 'Hesabını oluşturması için bir bağlantı alır. Davetlerin süresi 7 günde dolar.',
        email: 'E-posta',
        emailInvalid: 'Geçerli bir e-posta adresi girin.',
        role: 'Rol',
        send: 'Daveti gönder',
        emailed:
            '{email} adresine davet e-postası gönderdik. Bu bağlantıyı da paylaşabilirsiniz:',
        noEmail:
            'E-posta ayarlı değil. Bu bağlantıyı {email} ile paylaşın; yalnızca bir kez gösterilir:',
        copyLink: 'Bağlantıyı kopyala',
        linkCopied: 'Bağlantı kopyalandı',
    },
    invitation: {
        empty: 'Bekleyen davet yok.',
        expires: 'Son geçerlilik {when}',
        expired: 'Süresi doldu',
        revoke: 'Geri al',
        revokeConfirm: '{email} davetini geri almak istiyor musunuz?',
        revoked: 'Davet geri alındı',
    },
};
export default team;
