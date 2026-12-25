import type { Messages } from '../en';

const quickReplies: Messages['quickReplies'] = {
    title: 'Hazır yanıtlar',
    description: 'Ekibin gelen kutusunda "/" yazarak kullandığı yanıtlar.',
    add: 'Yeni hazır yanıt',
    empty: 'Henüz hazır yanıt yok',
    emptyHint:
        'Bir tane oluşturun; ekipteki herkes bir konuşmada "/" yazarak kullanabilir.',
    shortcut: 'Kısayol',
    shortcutHint:
        '"/" sonrasında yazılır. Harf, rakam, - ve _; çalışma alanında benzersiz olmalı.',
    titleField: 'Başlık',
    body: 'Yanıt metni',
    updated: 'Son değişiklik',
    contactName: 'Müşteri adı',
    agentName: 'Yanıtlayanın adı',
    preview: 'Önizleme',
    sampleContact: 'Ayşe',
    attached: 'Ekli dosya',
    attachment: 'Ek',
    attachmentNone: 'Dosya yok',
    edit: 'Hazır yanıtı düzenle',
    create: 'Yeni hazır yanıt',
    remove: 'Sil',
    deleteTitle: 'Bu hazır yanıt silinsin mi?',
    deleteBody: '"/{shortcut}" artık ekibe önerilmeyecek.',
    created: 'Hazır yanıt oluşturuldu.',
    saved: 'Hazır yanıt kaydedildi.',
    deleted: 'Hazır yanıt silindi.',
    readOnly:
        'Hazır yanıtları yalnızca sahipler, yöneticiler ve müdürler değiştirebilir.',
    pickerLabel: 'Hazır yanıtlar',
    manage: 'Hazır yanıtları düzenle',
    pickerNone: '"/{query}" ile başlayan hazır yanıt yok.',
    pickerManage: 'Hazır yanıtları yönet',
    truncated: 'Yanıt dosyayla gönderildiği için 1024 karaktere kısaltıldı.',
    pickerHint: 'Kullanmak için Enter',
    unknownVariable:
        '{names} müşteriye olduğu gibi gider. Yalnızca {{contact.name}} ve {{agent.name}} kullanılabilir; yukarıdaki düğmelerle ekleyin.',
};

export default quickReplies;
