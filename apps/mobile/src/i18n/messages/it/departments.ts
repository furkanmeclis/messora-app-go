import type { Messages } from '../en';

const departments: Messages['departments'] = {
    picker: {
        label: 'Reparto',
        all: 'Tutti i miei reparti',
    },
    inbox: {
        take: 'Prendi',
        taken: 'La conversazione è tua.',
        routing: 'Instradamento…',
        readOnly: 'Sola lettura',
    },
    status: {
        teamHint:
            'Lo vedono i colleghi. Al ritorno è di nuovo disponibile; la pausa o «Occupato» scelto resta.',
        title: 'Il mio stato',
        available: 'Disponibile',
        busy: 'Occupato',
        break: 'In pausa',
        offline: 'Offline',
        breakFor: 'In pausa {minutes} min',
        backAt: 'Di ritorno alle {time}',
        saved: 'Stato aggiornato.',
    },
    transfer: {
        title: 'Trasferisci',
        action: 'Trasferisci a un reparto',
        department: 'Reparto',
        person: 'Persona',
        anyone: 'Chiunque del reparto',
        note: 'Nota per il reparto',
        submit: 'Trasferisci',
        done: 'Trasferita a {name}.',
        errors: {
            sameDepartment: 'La conversazione è già in questo reparto.',
            departmentArchived: 'Il reparto è archiviato.',
            departmentNotFound: 'Reparto non trovato.',
            assigneeNotMember: 'La persona non è membro di quel reparto.',
            notActive: 'L’estensione Reparti non è attiva.',
            conflict: 'Qualcun altro ha modificato la conversazione; riprova.',
            generic: 'Il trasferimento non è riuscito.',
        },
    },
};

export default departments;
