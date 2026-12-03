import type { Messages } from '../en';

/** Notification providers (the Partner API): the platform admin's queue. */
const partners: Messages['partners'] = {
    admin: {
        nav: 'Fornitori',
        title: 'Fornitori',
        description:
            'Candidature al programma fornitori inviate dal sito web: le esamini, apra lo spazio di lavoro del fornitore con un piano che include la Partner API, oppure le rifiuti indicando un motivo.',
        search: 'Cerca azienda, referente, e-mail o riferimento',
        all: 'Tutte',
        empty: 'Nessuna candidatura.',
        emptyHint:
            'Qui compaiono le candidature inviate dalla pagina del programma fornitori sul sito web.',
        columns: {
            company: 'Azienda',
            contact: 'Referente',
            volume: 'Messaggi mensili',
            status: 'Stato',
            received: 'Ricevuta',
            workspace: 'Spazio di lavoro',
        },
        detail: {
            reference: 'Riferimento',
            company: 'Azienda',
            contact: 'Referente',
            email: 'E-mail',
            phone: 'Telefono',
            website: 'Sito web',
            volume: 'Messaggi mensili',
            locale: 'Lingua',
            received: 'Ricevuta',
            sourcePage: 'Pagina del modulo',
            ip: 'Indirizzo IP',
            useCase: 'Caso d’uso',
            consents: 'Consensi accettati',
            attribution: 'Origine',
            decision: 'Decisione',
            workspace: 'Spazio di lavoro',
            workspaceMode: 'Aperto come',
            plan: 'Piano',
            decidedBy: 'Deciso da',
            decidedAt: 'Deciso il',
            reason: 'Motivo',
            timeline: 'Cronologia',
            open: 'Apri candidatura',
        },
        locales: { tr: 'Turco', en: 'Inglese' },
        modes: {
            new: 'Nuovo spazio di lavoro',
            existing: 'Spazio di lavoro esistente',
        },
        approve: {
            button: 'Approva',
            title: 'Approvare questa candidatura?',
            description:
                'Il fornitore riceve uno spazio di lavoro con il piano scelto e il richiedente viene avvisato via e-mail.',
            plan: 'Piano',
            planHint:
                'Solo i piani attivi che includono il programma fornitori e l’API pubblica.',
            planPlaceholder: 'Scelga un piano',
            noPlan: 'Nessun piano include il programma fornitori',
            noPlanHint:
                'Attivi prima le funzionalità “Programma fornitori (Partner API)” e “API pubblica” in un piano.',
            openPlans: 'Apri i piani',
            workspace: 'Spazio di lavoro',
            name: 'Nome dello spazio di lavoro',
            nameHint:
                'Lasci vuoto per usare il nome dell’azienda. Il richiedente viene invitato come Proprietario.',
            existing: 'Spazio di lavoro di proprietà del richiedente',
            existingPlaceholder: 'Scelga uno spazio di lavoro',
            noExisting:
                'Nessun account con questo indirizzo e-mail possiede uno spazio di lavoro attivo.',
            existingHint:
                'Il suo piano viene sostituito con quello scelto; nient’altro cambia.',
            note: 'Nota interna (facoltativa)',
            noteHint:
                'Conservata nella cronologia; non viene inviata al richiedente.',
            done: 'La candidatura è stata approvata.',
            doneDescription:
                'Lo spazio di lavoro è aperto. Il Proprietario accede con il link di invito qui sotto.',
            invitation: 'Link di invito del Proprietario',
            invitationHint:
                'Mostrato una sola volta. L’invito è stato inviato anche via e-mail al richiedente.',
            close: 'Fatto',
        },
        reject: {
            button: 'Rifiuta',
            title: 'Rifiutare questa candidatura?',
            description:
                'Il motivo viene inviato via e-mail al richiedente così come lo scrive: usi la sua lingua ({language}). Potrà candidarsi di nuovo in seguito.',
            reason: 'Motivo',
            done: 'La candidatura è stata rifiutata.',
        },
    },
    statuses: {
        pending: 'In attesa',
        approved: 'Approvata',
        rejected: 'Rifiutata',
    },
    volumes: {
        lt_10k: 'Meno di 10.000',
        '10k_50k': '10.000–50.000',
        '50k_250k': '50.000–250.000',
        '250k_1m': '250.000–1 milione',
        gt_1m: 'Oltre 1 milione',
    },
    mailStages: {
        received: 'E-mail di candidatura ricevuta',
        approved: 'E-mail di approvazione',
        rejected: 'E-mail di rifiuto',
    },
    events: {
        received: 'Candidatura ricevuta',
        approved: 'Approvata',
        rejected: 'Rifiutata',
        workspace_created: 'Spazio di lavoro aperto',
        owner_invited: 'Proprietario invitato',
        plan_assigned: 'Piano assegnato',
        email_sent: 'E-mail inviata',
        email_failed: 'Impossibile inviare l’e-mail',
    },
    actors: {
        applicant: 'Richiedente',
        admin: 'Amministratore della piattaforma',
        system: 'Sistema',
    },
};
export default partners;
