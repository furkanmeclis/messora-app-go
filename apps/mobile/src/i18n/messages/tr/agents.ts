import type { Messages } from '../en';

const agents: Messages['agents'] = {
    title: 'AI ajanları',
    description:
        'Yapay zekânın her WhatsApp numarasında nasıl davrandığı: talimatları, modeli ve devri.',
    empty: 'Henüz AI ajanı yok',
    emptyHint:
        'Bir ajan yapay zekâyı bir numaraya bağlar. Web panelinden oluşturun.',
    select: 'Ayarlarını görmek için bir ajan seçin.',
    status: { active: 'Etkin', paused: 'Duraklatıldı' },
    active: 'Etkin',
    activeHint: 'Duraklatılan ajanlar yanıt vermez ve öneri yazmaz.',
    companyDefault: 'Firma varsayılanı',
    systemAI: 'Messora AI',
    noNumber: 'Numara yok',
    number: 'WhatsApp numarası',
    model: 'Model',
    autoReply: 'Otomatik yanıtla',
    autoReplyOn: 'Müşterilere kendisi yanıt verir',
    autoReplyOff: 'Yalnızca ekibe yanıt önerir',
    warnings: {
        disclosure_off:
            'Yapay zekâ, yapay zekâ olduğunu söylemiyor. Müşteriler bir insanla konuştuğunu sanabilir.',
        no_number: 'Henüz bir numaraya bağlı değil.',
    },
    instructions: 'Talimatlar',
    instructionsHint:
        'Yapay zekânın kim olduğu, işletme hakkında bildikleri, üslubu. Platform kuralları (devir, bilgilendirme, bilgi toplama) otomatik eklenir.',
    instructionsEmpty: 'Henüz talimat yok.',
    editInstructions: 'Talimatları düzenle',
    tokens: '≈ {count} token',
    saved: 'Ajan kaydedildi.',
    handoff: 'Temsilciye devir',
    onRequest: 'Müşteri bir temsilci istediğinde (her zaman)',
    onLowConfidence: 'Güven {value} altına düştüğünde',
    onNoAnswer: 'Yapay zekâ yanıt veremediğinde',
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
        title: 'Bu konuşmada yapay zekâ',
        modes: {
            off: 'Kapalı',
            suggest: 'Yanıt öner',
            auto_reply: 'Otomatik yanıtla',
            awaiting_approval: 'Onaya sunulacak yanıt yaz',
        },
        hints: {
            off: 'Bu konuşmada yapay zekâ yok.',
            suggest: 'Yapay zekâ ekip için yanıt taslağı yazar.',
            auto_reply: 'Yapay zekâ müşteriye yanıt verir.',
            awaiting_approval:
                'Yapay zekâ, bir ekip arkadaşı onaylayınca gönderilecek yanıtlar yazar.',
        },
        changed: 'AI modu değişti.',
        unavailable:
            'Yapay zekâ burada çalışamaz: kapalı, numaranın etkin bir ajanı yok ya da kişi için yapay zekâ kapalı.',
    },
};
export default agents;
