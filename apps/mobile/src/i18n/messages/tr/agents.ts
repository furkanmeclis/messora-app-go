import type { Messages } from '../en';

const agents: Messages['agents'] = {
    title: 'Ora profilleri',
    description:
        'Ora’nın her WhatsApp numarasında nasıl davrandığı: talimatları, modeli ve devri.',
    empty: 'Henüz Ora profili yok',
    emptyHint:
        'Bir profil Ora’yı bir numaraya bağlar. Web panelinden oluşturun.',
    select: 'Ayarlarını görmek için bir ajan seçin.',
    status: { active: 'Etkin', paused: 'Duraklatıldı' },
    active: 'Etkin',
    activeHint: 'Duraklatılan ajanlar yanıt vermez ve öneri yazmaz.',
    companyDefault: 'Firma varsayılanı',
    systemAI: 'Ora',
    noNumber: 'Numara yok',
    number: 'WhatsApp numarası',
    model: 'Model',
    autoReply: 'Otomatik yanıtla',
    autoReplyOn: 'Müşterilere kendisi yanıt verir',
    autoReplyOff: 'Yalnızca ekibe yanıt önerir',
    warnings: {
        disclosure_off:
            'Ora, yapay zekâ olduğunu söylemiyor. Müşteriler bir insanla konuştuğunu sanabilir.',
        no_number: 'Henüz bir numaraya bağlı değil.',
    },
    instructions: 'Talimatlar',
    instructionsHint:
        'Ora’nın kim olduğu, işletme hakkında bildikleri, üslubu. Platform kuralları (devir, bilgilendirme, bilgi toplama) otomatik eklenir.',
    instructionsEmpty: 'Henüz talimat yok.',
    editInstructions: 'Talimatları düzenle',
    tokens: '≈ {count} token',
    saved: 'Ajan kaydedildi.',
    handoff: 'Temsilciye devir',
    onRequest: 'Müşteri bir temsilci istediğinde (her zaman)',
    onLowConfidence: 'Güven {value} altına düştüğünde',
    onNoAnswer: 'Ora yanıt veremediğinde',
    onUnauthorized: 'İzin verilmeyen bir işlem gerektiğinde',
    criticalIntents: 'Her zaman şunlarda: {intents}',
    takeover: {
        off: 'Bir temsilci devraldığında durur',
        suggest: 'Devraldıktan sonra yanıt önermeye devam eder',
    },
    dataCollection: 'Bilgi toplama',
    dataOff: 'Bilgi toplamaz',
    dataFields: '{count} alan|{count} alan',
    actions: 'İzin verilen işlemler',
    actionsNone: 'İşlem yok',
    actionKinds: {
        create_contact: 'Kişi oluşturma',
        update_contact_fields: 'Kişi alanlarını güncelleme',
        add_tag: 'Etiket ekleme',
        assign_conversation: 'Konuşma atama',
        add_internal_note: 'İç not ekleme',
        automation: 'Otomasyon çalıştırma',
    },
    disclosure: 'Yapay zekâ olduğunu söyleme',
    disclosureModes: {
        always_first_message: 'İlk mesajda',
        on_question: 'Sorulduğunda',
        off: 'Hiçbir zaman',
    },
    webOnly:
        'Model, devir, bilgi toplama ve işlemler web panelinden düzenlenir.',
    conversation: {
        title: 'Bu konuşmada Ora',
        modes: {
            off: 'Kapalı',
            suggest: 'Yanıt öner',
            auto_reply: 'Otomatik yanıtla',
            awaiting_approval: 'Onaya sunulacak yanıt yaz',
        },
        hints: {
            off: 'Ora bu konuşmada kapalı.',
            suggest: 'Ora ekip için yanıt taslağı yazar.',
            auto_reply: 'Ora müşteriye yanıt verir.',
            awaiting_approval:
                'Ora, bir ekip arkadaşı onaylayınca gönderilecek yanıtlar yazar.',
        },
        changed: 'Ora modu değişti.',
        unavailable:
            'Ora burada çalışamaz: kapalı, numaranın etkin bir profili yok ya da kişi için Ora kapalı.',
    },
};
export default agents;
