import type { Messages } from '../en';

const webhooks: Messages['webhooks'] = {
    pausedEvent: 'duraklatıldı',
    title: "Webhook'lar",
    description:
        'Messora, olaylar gerçekleştiğinde bu adreslere imzalı HTTPS istekleri gönderir. Messora-Signature başlığını uç noktanın gizli anahtarıyla doğrulayın.',
    secret: {
        notice: 'İmzalama anahtarını şimdi kopyalayın. Güvenliğiniz için bir daha gösterilmeyecek. Her isteğin Messora-Signature başlığını doğrulamak için bu anahtarı kullanın.',
        label: 'İmzalama anahtarı',
        copy: 'Anahtarı kopyala',
        copied: 'Anahtar kopyalandı',
    },
    fields: {
        url: 'URL',
        urlPlaceholder: 'https://ornek.com/hooks/messora',
        urlHint: 'Yalnızca HTTPS. Özel ağlardaki adresler kabul edilmez.',
        description: 'Açıklama',
        descriptionPlaceholder: 'CRM senkronizasyonu',
        events: 'Olaylar',
        active: 'Etkin',
    },
    add: {
        button: 'Uç nokta ekle',
        title: 'Webhook uç noktası ekleyin',
        description: 'Bu adrese gönderilecek olayları seçin.',
        done: 'Tamam',
    },
    edit: {
        title: 'Webhook uç noktasını düzenle',
        description: 'Değişiklikler bundan sonra oluşan olaylara uygulanır.',
    },
    columns: {
        endpoint: 'Uç nokta',
        events: 'Olaylar',
        status: 'Durum',
        secret: 'Gizli anahtar',
    },
    active: 'Etkin',
    disabled: 'Devre dışı',
    deliveries: 'Gönderimler',
    moreActions: 'Diğer işlemler',
    sendTest: 'Test olayı gönder',
    enable: 'Etkinleştir',
    disable: 'Devre dışı bırak',
    rotateSecret: 'Anahtarı yenile',
    confirmRotateTitle: 'İmzalama anahtarı yenilensin mi?',
    confirmRotateBody:
        'Yeni bir anahtar oluşturulur. Geçiş süresince her gönderim iki anahtarla da imzalanır (iki v1 değeri); alıcı sisteminizi olay kaybetmeden güncelleyebilirsiniz. Süre bitince eski anahtar, önceki olayların yeniden denemeleri dahil geçersiz olur.',
    grace: 'Eski anahtar geçerli kalsın',
    graceNone: 'Geçiş yok (hemen biter)',
    graceDay: '24 saat',
    grace3: '3 gün',
    graceWeek: '7 gün',
    previousUntil: 'Önceki anahtar {date} tarihine kadar geçerli',
    failing: 'Art arda {count} başarısız deneme',
    disabledAt: '{date} tarihinde kapatıldı',
    reEnable: 'Yeniden etkinleştir',
    confirmDeleteTitle: 'Bu uç nokta silinsin mi?',
    confirmDeleteBody:
        'Gönderim kaydı da silinir. Bu adrese artık olay gönderilmez.',
    rotate: 'Yenile',
    newSecret: 'Yeni imzalama anahtarı',
    empty: 'Henüz webhook uç noktası yok',
    emptyHint:
        'Mesajları, konuşma değişikliklerini ve kampanya sonuçlarını başka bir sisteme iletmek için bir uç nokta ekleyin.',
    deliveryStatuses: {
        succeeded: 'başarılı',
        failed: 'başarısız',
        retrying: 'yeniden deneniyor',
        pending: 'bekliyor',
        delivering: 'gönderiliyor',
    },
    attempts: '{count} deneme|{count} deneme',
    nextTry: 'Sonraki deneme: {time}',
    eventColumn: 'Olay',
    attemptsColumn: 'Deneme',
    responseColumn: 'Yanıt',
    whenColumn: 'Zaman',
    details: 'Ayrıntılar',
    redeliver: 'Yeniden gönder',
    event: 'Olay {id}',
    log: {
        title: 'Gönderim kaydı',
        status: 'Durum',
        allStatuses: 'Tüm durumlar',
        succeeded: 'Başarılı',
        failed: 'Başarısız',
        retrying: 'Yeniden deneniyor',
        pending: 'Bekliyor',
        refresh: 'Yenile',
        empty: 'Henüz gönderim yok. Uç noktayı denemek için bir test olayı gönderin.',
    },
    groups: {
        messages: 'Mesajlar',
        conversations: 'Konuşmalar',
        campaigns: 'Kampanyalar',
        contacts: 'Kişiler',
        templates: 'Şablonlar',
        partner: 'Partner API',
        other: 'Diğer',
    },
    events: {
        message_received: 'Bir müşteri mesaj gönderdi.',
        message_auto_reply:
            'Bir müşteri mesajının otomatik yanıt olup olmadığı kararlaştırıldı ya da düzeltildi.',
        message_status:
            'Gönderdiğiniz bir mesajın durumu değişti: gönderildi, iletildi, okundu ya da başarısız.',
        conversation_assigned:
            'Bir konuşma birine atandı ya da ataması kaldırıldı.',
        conversation_closed: 'Bir konuşma kapatıldı.',
        conversation_reopened:
            'Kapalı bir konuşma yeniden açıldı (bir kişi ya da müşterinin yeni mesajıyla).',
        campaign_scheduled: 'Bir kampanya zamanlandı ya da zamanı değişti.',
        campaign_unscheduled:
            'Bir kampanyanın zamanlaması kaldırıldı; yeniden taslak.',
        campaign_started: 'Bir kampanya göndermeye başladı (bir kez).',
        campaign_completed: 'Bir kampanya tüm alıcılara gönderimi bitirdi.',
        campaign_failed: 'Bir kampanya bir hata nedeniyle durdu.',
        campaign_cancelled: 'Bir kampanya bitmeden iptal edildi.',
        contact_created: 'Panelden ya da API ile bir kişi eklendi.',
        contact_updated: 'Panelden ya da API ile bir kişi değiştirildi.',
        contact_opted_out: 'Bir kişi pazarlama mesajlarını durdurdu.',
        contact_opted_in: 'Bir kişi pazarlama mesajlarına yeniden izin verdi.',
        template_status:
            'Meta bir mesaj şablonunu onayladı, reddetti, duraklattı ya da devre dışı bıraktı.',
        message_sent:
            'Meta bir alt müşterinin bildirimini gönderdi (kredisi düşülür).',
        message_delivered: 'Bir bildirim alıcının telefonuna iletildi.',
        message_read: 'Alıcı bir bildirimi okudu.',
        message_failed: 'Bir bildirim başarısız oldu (kredisi iade edilir).',
        credit_low:
            'Bir alt müşterinin kredisi eşiğin altına düştü (her düşüşte bir kez).',
        credit_expired:
            'Bir alt müşterinin kredilerinin bir kısmının süresi doldu.',
        recipient_opted_out:
            'Bir alıcı iznini iptal etti (durdurma kelimesi ya da API).',
        reply_received:
            'Bir alıcı cevap verdi; cevap ait olduğu alt müşteriyi taşır.',
        approval_requested:
            'Bir üye şirket onayı istedi (şablon oluşturma ya da düzenleme).',
        approval_decided:
            'Bir onay isteği onaylandı, reddedildi ya da onaylandı ama işlemi başarısız oldu.',
        department_created: 'Bir departman oluşturuldu.',
        department_updated:
            'Bir departmanın alanları, üyeleri ya da varsayılan işareti değişti.',
        department_archived: 'Bir departman arşivlendi.',
        conversation_routed:
            'Bir konuşma yönlendirmeyle bir departmana yerleştirildi.',
        conversation_routing_requested:
            'Yönlendirme, yeni bir konuşmanın departmanını kendi sisteminize soruyor.',
        conversation_transferred: 'Bir konuşma başka bir departmana aktarıldı.',
        ticket_created: 'Bir talep açıldı.',
        ticket_updated:
            'Bir talebin konusu, önceliği, departmanı ya da atananı değişti.',
        ticket_status_changed: 'Bir talebin durumu değişti.',
        sla_warning: 'Bir yanıt ya da çözüm hedefi yaklaşıyor (SLA eklentisi).',
        sla_breached: 'Bir yanıt ya da çözüm hedefi aşıldı (SLA eklentisi).',
    },
    form: {
        unavailable: '{extension} eklentisi etkin değilken gönderilmez.',
        steps: {
            address: 'Adres',
            events: 'Olaylar',
            summary: 'Özet',
        },
        stepOf: 'Adım {current}/{total}',
        next: 'Devam',
        back: 'Geri',
        create: 'Uç nokta ekle',
        save: 'Değişiklikleri kaydet',
        urlErrors: {
            empty: 'Olayları alacak adresi girin.',
            invalid:
                'Tam bir adres girin, örneğin https://ornek.com/hooks/messora.',
            scheme: 'Adres https:// ile başlamalı.',
            credentials:
                'Adresteki kullanıcı adını ve şifreyi kaldırın; istekleri imzayla doğrulayın.',
        },
        insecure:
            'HTTPS kullanın. Düz http:// adresleri yalnızca geliştirme kurulumlarında çalışır, üretimde kabul edilmez.',
        privateNetwork:
            'Bu adres özel bir ağda. Sistem yöneticiniz ağa izin vermedikçe (WEBHOOK_ALLOWED_CIDRS) Messora buraya gönderim yapmaz.',
        urlHint:
            'Messora her olay için bu adrese imzalı bir POST isteği gönderir.',
        descriptionHint: 'Yalnızca sizin için: uç nokta listesinde görünür.',
        search: 'Olay ara',
        selectAll: 'Tümünü seç',
        selectedCount: '{count} olay seçili|{count} olay seçili',
        groupCount: '{selected}/{total}',
        noMatch: '“{query}” ile eşleşen olay yok.',
        noneSelected: 'En az bir olay seçin.',
        example: 'Örnek veri',
        hideExample: 'Örneği gizle',
        examplePayloadOf: '{type} örnek verisi',
        copy: 'Kopyala',
        copied: 'Kopyalandı',
        summaryTitle: 'Kontrol edip onaylayın',
        summaryUrl: 'Adres',
        summaryDescription: 'Açıklama',
        summaryNoDescription: 'Açıklama yok',
        summaryEvents: 'Olaylar',
        activeHint:
            'Etkin olmayan uç noktalar ayarlarını korur ama olay almaz.',
        createdTitle: 'Uç nokta eklendi',
        createdBody:
            'İmzalama anahtarını kopyalayın, ardından alıcınızı denemek için bir test olayı gönderin.',
        editSecret:
            'İmzalama anahtarı bir daha gösterilmez. Yenisini almak için anahtarı yenileyin.',
        rotate: 'Anahtarı yenile…',
        unsaved: 'Kaydedilmemiş değişiklikleriniz var.',
    },
    test: {
        title: 'Test gönderimi',
        intro: 'Yalnızca bu uç noktaya (etkin değilse de) bir webhook.test olayı gönderir ve alıcınızın yanıtını gösterir.',
        send: 'Test gönder',
        sending: 'Alıcınızın yanıtı bekleniyor…',
        again: 'Yeniden gönder',
        ok: 'Alıcınız yanıt verdi',
        failed: 'Gönderim başarısız',
        retrying: 'Gönderim başarısız, yeniden denenecek',
        timeout:
            'Henüz yanıt yok. Gönderim kuyrukta; birazdan gönderim kaydına bakın.',
        status: 'Durum',
        latency: 'Gecikme',
        body: 'Yanıt gövdesi',
        error: 'Hata',
        noBody: 'Yanıt gövdesi boş',
    },
    saved: 'Webhook kaydedildi.',
    enabled: 'Webhook etkinleştirildi.',
    disabledToast: 'Webhook devre dışı bırakıldı.',
    deleted: 'Webhook silindi.',
    testQueued:
        'Test olayı kuyruğa alındı. Birazdan gönderim kaydında görünecek.',
    redeliveryQueued: 'Gönderim yeniden kuyruğa alındı.',
};
export default webhooks;
