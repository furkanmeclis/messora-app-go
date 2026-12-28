import type { Messages } from '../en';

const approvals: Messages['approvals'] = {
    title: 'Approvazioni',
    description:
        'I modelli di messaggio creati dai manager attendono qui l’approvazione di un titolare o amministratore. Nient’altro richiede approvazione.',
    pending: 'In attesa',
    decided: 'Decise',
    nonePending: 'Nessuna richiesta in attesa',
    noneDecided: 'Nessuna richiesta decisa',
    columns: {
        request: 'Richiesta',
        who: 'Richiesto da',
        when: 'Data',
        status: 'Stato',
    },
    decidedBy: 'Deciso da',
    decidedAt: 'Deciso il',
    reasonShort: 'Motivo',
    templateRequest: 'Richiesta di nuovo modello',
    templateEditRequest: 'Modifica a un modello',
    approve: 'Approva',
    reject: 'Rifiuta',
    reason: 'Motivo (mostrato al richiedente)',
    approved: 'Approvato: il modello è stato inviato a Meta.',
    rejected: 'Rifiutato.',
    awaiting:
        'Inviato per approvazione: deciderà un titolare o un amministratore.',
    requestedBy: '{name} ha chiesto {when}',
    statuses: {
        pending: 'In attesa',
        approved: 'Approvata',
        rejected: 'Rifiutata',
        cancelled: 'Annullata',
        failed: 'Non riuscita',
    },
    always: 'Consenti sempre',
    alwaysHint:
        'Queste persone e ruoli creano modelli senza attendere l’approvazione.',
    alwaysNone: 'Ancora nessuno: ogni richiesta attende una decisione.',
    addPerson: 'Aggiungi persona',
    addRole: 'Aggiungi ruolo',
    remove: 'Rimuovi',
    mine: 'Le mie richieste',
    templateDepartments: 'Reparti',
    templateDepartmentsHint:
        'In modalità Reparti i membri vedono solo i modelli aperti al loro reparto.',
    templateDepartmentsSaved: 'Reparti salvati.',
    replyDepartment: 'Le risposte vanno a',
    replyDepartmentNone: 'Instradamento normale',
    replyWindow: 'Per (ore)',
};
export default approvals;
