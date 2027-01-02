import type { Messages } from '../en';

/** Questions between two members through Ora (docs/ASSISTANT.md). */
const colleagueQuestions: Messages['colleagueQuestions'] = {
    title: 'Fragen aus dem Team',
    count: '{count} Frage aus dem Team|{count} Fragen aus dem Team',
    asks: '{name} hat eine Frage an Sie',
    minimize: 'Verkleinern',
    answer: 'Ihre Antwort',
    send: 'Senden',
    sent: '{name} erhält Ihre Antwort.',
    dontKnow: 'Weiß ich nicht',
    suggest: 'Jemand anderen nennen',
    nobody: 'Es gibt sonst niemanden.',
    private:
        'Nur Sie und {name} sehen die Frage und Ihre Antwort. Schreiben Sie nur, was {name} wissen darf.',
    about: 'Zu {name}',
    hidden: 'Es geht um einen Kunden, den Sie nicht sehen dürfen.',
    mine: {
        waiting: '{name} wurde gefragt. Die Antwort erscheint hier.',
        answered: '{name} hat geantwortet',
        unknown: '{name} weiß es nicht',
        withdrawn: 'Sie haben Ihre Frage an {name} zurückgenommen',
        expired: 'Von {name} kam keine Antwort',
    },
    withdraw: 'Frage zurücknehmen',
    suggests: '{name} schlägt vor, {other} zu fragen.',
    withoutCustomer:
        '{name} darf diesen Kunden nicht sehen: Nur Ihre Frage geht raus.',
    askOther: '{name} fragen',
    setting: {
        title: 'Fragen über Ora',
        hint: 'Jemand aus dem Team kann Sie über Ora etwas fragen. Nur Sie beide sehen es.',
        label: 'Mein Team darf mich fragen',
        saved: 'Gespeichert.',
    },
    asksYou: 'fragt Sie',
    searchTeam: 'Im Team suchen',
    yours: 'Ihre Frage',
    here: 'Die Antwort erscheint hier.',
    withdrawShort: 'Zurückziehen',
    status: {
        waiting: 'Offen',
        answered: 'Beantwortet',
        unknown: 'Weiß es nicht',
        expired: 'Keine Antwort',
        withdrawn: 'Zurückgezogen',
    },
};

export default colleagueQuestions;
