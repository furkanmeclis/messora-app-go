import type { Messages } from '../en';

const partners: Messages['partners'] = {
    admin: {
        nav: 'Sağlayıcılar',
        title: 'Sağlayıcılar',
        description:
            'Web sitesinden gelen sağlayıcı programı başvuruları: inceleyin, Partner API’yi içeren bir planla sağlayıcının çalışma alanını açın ya da gerekçesiyle reddedin.',
        search: 'Şirket, kişi, e-posta veya referans ara',
        all: 'Tümü',
        empty: 'Başvuru yok.',
        emptyHint:
            'Web sitesindeki sağlayıcı programı sayfasından gönderilen başvurular burada görünür.',
        columns: {
            company: 'Şirket',
            contact: 'İletişim',
            volume: 'Aylık mesaj',
            status: 'Durum',
            received: 'Alındı',
            workspace: 'Çalışma alanı',
        },
        detail: {
            reference: 'Referans',
            company: 'Şirket',
            contact: 'İletişim kişisi',
            email: 'E-posta',
            phone: 'Telefon',
            website: 'Web sitesi',
            volume: 'Aylık mesaj',
            locale: 'Dil',
            received: 'Alındı',
            sourcePage: 'Form sayfası',
            ip: 'IP adresi',
            useCase: 'Kullanım amacı',
            consents: 'Kabul edilen onaylar',
            attribution: 'Kaynak',
            decision: 'Karar',
            workspace: 'Çalışma alanı',
            workspaceMode: 'Açılış şekli',
            plan: 'Plan',
            decidedBy: 'Karar veren',
            decidedAt: 'Karar tarihi',
            reason: 'Gerekçe',
            timeline: 'Zaman çizelgesi',
            open: 'Başvuruyu aç',
        },
        locales: { tr: 'Türkçe', en: 'İngilizce' },
        modes: {
            new: 'Yeni çalışma alanı',
            existing: 'Mevcut çalışma alanı',
        },
        approve: {
            button: 'Onayla',
            title: 'Bu başvuru onaylansın mı?',
            description:
                'Sağlayıcıya seçilen planla bir çalışma alanı açılır ve başvurana e-posta gönderilir.',
            plan: 'Plan',
            planHint:
                'Yalnızca sağlayıcı programını ve herkese açık API’yi içeren etkin planlar listelenir.',
            planPlaceholder: 'Plan seçin',
            noPlan: 'Sağlayıcı programını içeren plan yok',
            noPlanHint:
                'Önce bir planda “Sağlayıcı programı (Partner API)” ve “Herkese açık API” özelliklerini açın.',
            openPlans: 'Planları aç',
            workspace: 'Çalışma alanı',
            name: 'Çalışma alanının adı',
            nameHint:
                'Boş bırakırsanız şirket adı kullanılır. Başvuran sahip olarak davet edilir.',
            existing: 'Başvuranın sahibi olduğu çalışma alanı',
            existingPlaceholder: 'Çalışma alanı seçin',
            noExisting:
                'Bu e-posta adresine sahip bir hesabın etkin bir çalışma alanı yok.',
            existingHint:
                'Planı seçilen planla değişir; başka hiçbir şey değişmez.',
            note: 'İç not (isteğe bağlı)',
            noteHint: 'Zaman çizelgesinde kalır; başvurana gönderilmez.',
            done: 'Başvuru onaylandı.',
            doneDescription:
                'Çalışma alanı açıldı. Sahibi aşağıdaki davet bağlantısıyla katılır.',
            invitation: 'Sahip davet bağlantısı',
            invitationHint:
                'Yalnızca bir kez gösterilir. Davet başvurana e-postayla da gönderildi.',
            close: 'Tamam',
        },
        reject: {
            button: 'Reddet',
            title: 'Bu başvuru reddedilsin mi?',
            description:
                'Gerekçe, yazdığınız gibi başvurana e-postayla gönderilir: onun dilinde yazın ({language}). Daha sonra yeniden başvurabilir.',
            reason: 'Gerekçe',
            done: 'Başvuru reddedildi.',
        },
    },
    statuses: {
        pending: 'Bekliyor',
        approved: 'Onaylandı',
        rejected: 'Reddedildi',
    },
    volumes: {
        lt_10k: '10.000’in altında',
        '10k_50k': '10.000–50.000',
        '50k_250k': '50.000–250.000',
        '250k_1m': '250.000–1 milyon',
        gt_1m: '1 milyonun üzerinde',
    },
    mailStages: {
        received: 'Başvuru alındı e-postası',
        approved: 'Onay e-postası',
        rejected: 'Red e-postası',
    },
    events: {
        received: 'Başvuru alındı',
        approved: 'Onaylandı',
        rejected: 'Reddedildi',
        workspace_created: 'Çalışma alanı açıldı',
        owner_invited: 'Sahip davet edildi',
        plan_assigned: 'Plan atandı',
        email_sent: 'E-posta gönderildi',
        email_failed: 'E-posta gönderilemedi',
    },
    actors: {
        applicant: 'Başvuran',
        admin: 'Platform yöneticisi',
        system: 'Sistem',
    },
};
export default partners;
