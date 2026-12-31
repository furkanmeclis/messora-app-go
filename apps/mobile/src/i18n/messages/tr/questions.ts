import type { Messages } from '../en';

const questions: Messages['questions'] = {
    title: 'Yanıtlanamayan sorular',
    search: 'Soru ara',
    times: '{count} sohbette',
    answer: 'Yanıtı ekle',
    question: 'Soru',
    answerText: 'Yanıt',
    conversation: 'Sohbeti aç',
    writtenBy: '{name} yazdı.',
    empty: {
        open: 'Yanıtlanamayan soru yok',
        waiting: 'Onay bekleyen yanıt yok',
        closed: 'Kapatılmış soru yok',
    },
    hint: 'Müşterilerin sorduğu ve yapay zekânızın yanıtlayamadığı sorular. Yanıtı bir kez ekleyin, bundan sonra bilsin. Müşteriye mesaj gitmez. Telefon numaraları, e-posta adresleri ve bağlantılar silinir; sorular 180 gün saklanır.',
    show: {
        open: 'Açık',
        waiting: 'Onay bekleyen',
        closed: 'Gerek yok',
    },
    showLabel: 'Hangi sorular',
    waits: 'Onay bekliyor',
    refused: 'Yanıt reddedildi',
    review: 'İncele',
    close: 'Gerek yok',
    closed: 'Kapatıldı. Yeniden sorulsa da kapalı kalır.',
    reopen: 'Yeniden aç',
    reopened: 'Soru yeniden açıldı.',
    scope: 'Bu yanıt kimin için?',
    general: 'Soran herkes için',
    customer: 'Yalnız bu müşteri için',
    customerHint:
        'Bir müşteriye özel yanıt bilgi bankasına eklenmez. Ona sohbetten yazın.',
    check: 'Kontrol et',
    checkTitle: 'Eklenecek soru ve yanıt',
    checkHint:
        'Yapay zekânız bu soruyu soran her müşteriye bunu söyler. Müşteriye şimdi mesaj gitmez.',
    goesTo: 'Liste: {list}',
    needsApproval:
        'Yanıtınız, bilgi bankasını yöneten biri onaylayınca eklenir.',
    add: 'Bilgi bankasına ekle',
    send: 'Onaya gönder',
    added: 'Yanıt eklendi. Yapay zekânız artık biliyor.',
    sent: 'Yanıt onaya gönderildi.',
    unusedBy:
        'Şu AI profilleri bu listede arama yapmıyor: {profiles}. Yanıtı kullanmaları için listeyi onlara açın.',
    approve: 'Onayla ve ekle',
    reject: 'Reddet',
    reason: 'Neden (yazan kişi görür)',
    rejected: 'Yanıt reddedildi. Soru listede kaldı.',
    rejectedBecause: 'Önceki yanıt reddedildi: {reason}',
    withdraw: 'Yanıtımı geri çek',
    withdrawn: 'Yanıtınız geri çekildi.',
    warnings: {
        price: 'Bir fiyat görünüyor. Fiyat değişince yanıtı da değiştirmeniz gerekir.',
        date: 'Bir tarih görünüyor. Tarih geçince yanıt yanlış kalır.',
        personal:
            'Kişisel bilgi görünüyor (ad, telefon ya da e-posta). Bir müşteriye aitse çıkarın.',
    },
    nobody: 'Eski üye',
};
export default questions;
