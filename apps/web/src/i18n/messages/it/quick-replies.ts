import type { Messages } from '../en';

const quickReplies: Messages['quickReplies'] = {
    title: 'Risposte rapide',
    description:
        'Risposte che tutto il team inserisce con "/" nella posta in arrivo.',
    add: 'Nuova risposta rapida',
    empty: 'Nessuna risposta rapida',
    emptyHint:
        'Creane una: chiunque nel team può digitare "/" in una conversazione per usarla.',
    shortcut: 'Scorciatoia',
    shortcutHint:
        'Si digita dopo "/". Lettere, cifre, - e _; unica nello spazio di lavoro.',
    titleField: 'Titolo',
    body: 'Testo della risposta',
    updated: 'Ultima modifica',
    contactName: 'Nome del cliente',
    agentName: 'Nome di chi risponde',
    preview: 'Anteprima',
    sampleContact: 'Anna',
    attached: 'File allegato',
    attachment: 'Allegato',
    attachmentNone: 'Nessun file',
    edit: 'Modifica risposta rapida',
    create: 'Nuova risposta rapida',
    remove: 'Elimina',
    deleteTitle: 'Eliminare questa risposta rapida?',
    deleteBody: '"/{shortcut}" non sarà più proposta al team.',
    created: 'Risposta rapida creata.',
    saved: 'Risposta rapida salvata.',
    deleted: 'Risposta rapida eliminata.',
    readOnly:
        'Solo proprietari, amministratori e responsabili possono modificare le risposte rapide.',
    pickerLabel: 'Risposte rapide',
    manage: 'Modifica le risposte rapide',
    pickerNone: 'Nessuna risposta rapida inizia con "/{query}".',
    pickerManage: 'Gestisci le risposte rapide',
    truncated:
        'La risposta è stata accorciata a 1024 caratteri perché viene inviata con un file.',
    pickerHint: 'Invio per usare',
    unknownVariable:
        '{names} arriverebbe al cliente così com’è. Si possono usare solo {{contact.name}} e {{agent.name}}; li aggiunga con i pulsanti qui sopra.',
};

export default quickReplies;
