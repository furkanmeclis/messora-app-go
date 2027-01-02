import type { Messages } from '../en';

/** Questions between two members through Ora (docs/ASSISTANT.md). */
const colleagueQuestions: Messages['colleagueQuestions'] = {
    title: 'Domande dei colleghi',
    count: '{count} domanda dei colleghi|{count} domande dei colleghi',
    asks: '{name} ha una domanda per Lei',
    minimize: 'Riduci',
    answer: 'La Sua risposta',
    send: 'Invia',
    sent: '{name} riceve la Sua risposta.',
    dontKnow: 'Non lo so',
    suggest: 'Proponi qualcun altro',
    nobody: 'Non c’è nessun altro.',
    private:
        'Solo Lei e {name} vedete la domanda e la risposta. Scriva solo ciò che {name} può sapere.',
    about: 'Riguardo a {name}',
    hidden: 'Riguarda un cliente che Lei non può vedere.',
    mine: {
        waiting: 'Ha chiesto a {name}. La risposta apparirà qui.',
        answered: '{name} ha risposto',
        unknown: '{name} non lo sa',
        withdrawn: 'Ha ritirato la domanda a {name}',
        expired: 'Nessuna risposta da {name}',
    },
    withdraw: 'Ritira la domanda',
    suggests: '{name} propone di chiedere a {other}.',
    withoutCustomer:
        '{name} non può vedere questo cliente: parte solo la Sua domanda.',
    askOther: 'Chiedi a {name}',
    setting: {
        title: 'Domande tramite Ora',
        hint: 'Un collega può farLe una domanda tramite Ora. La vedete solo voi due.',
        label: 'I colleghi possono farmi domande',
        saved: 'Salvato.',
    },
    asksYou: 'Le chiede',
    searchTeam: 'Cerca nel team',
    yours: 'La Sua domanda',
    here: 'La risposta apparirà qui.',
    withdrawShort: 'Ritira',
    status: {
        waiting: 'In attesa',
        answered: 'Risposto',
        unknown: 'Non lo sa',
        expired: 'Nessuna risposta',
        withdrawn: 'Ritirata',
    },
};

export default colleagueQuestions;
