import type { Messages } from '../en';

/** Questions between two members through Ora (docs/ASSISTANT.md). */
const colleagueQuestions: Messages['colleagueQuestions'] = {
    title: 'Meslektaşların soruları',
    count: '{count} meslektaş sorusu',
    asks: '{name} size bir şey soruyor',
    minimize: 'Küçült',
    answer: 'Yanıtınız',
    send: 'Gönder',
    sent: 'Yanıtınız {name} kişisine gitti.',
    dontKnow: 'Bilmiyorum',
    suggest: 'Başkasını öner',
    nobody: 'Önerilecek başka kimse yok.',
    private:
        'Soruyu ve yanıtınızı yalnızca siz ve {name} görür. Yalnızca {name} kişisinin bilebileceği şeyleri yazın.',
    about: '{name} hakkında',
    hidden: 'Görme yetkiniz olmayan bir müşteriyle ilgili.',
    mine: {
        waiting: '{name} kişisine soruldu. Yanıt burada görünecek.',
        answered: '{name} yanıtladı',
        unknown: '{name} bilmiyor',
        withdrawn: '{name} kişisine sorunuzu geri çektiniz',
        expired: '{name} kişisinden yanıt gelmedi',
    },
    withdraw: 'Soruyu geri çek',
    suggests: '{name}, {other} kişisine sormanızı öneriyor.',
    withoutCustomer: '{name} bu müşteriyi göremez: yalnızca sorunuz gider.',
    askOther: '{name} kişisine sor',
    setting: {
        title: 'Ora üzerinden gelen sorular',
        hint: 'Bir meslektaşınız Ora’dan size bir şey sormasını isteyebilir. Bunu yalnızca ikiniz görürsünüz.',
        label: 'Meslektaşlarım bana sorabilir',
        saved: 'Kaydedildi.',
    },
    asksYou: 'size soruyor',
    searchTeam: 'Ekipte ara',
    yours: 'Sorunuz',
    here: 'Yanıt burada görünecek.',
    withdrawShort: 'Geri çek',
    status: {
        waiting: 'Bekleniyor',
        answered: 'Yanıtladı',
        unknown: 'Bilmiyor',
        expired: 'Yanıt yok',
        withdrawn: 'Geri çekildi',
    },
};

export default colleagueQuestions;
