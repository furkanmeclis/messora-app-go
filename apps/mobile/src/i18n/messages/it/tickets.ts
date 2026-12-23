import type { Messages } from '../en';

const tickets: Messages['tickets'] = {
    title: 'Ticket',
    empty: 'Nessun ticket',
    emptyBody: 'Qui compaiono i ticket dei tuoi reparti.',
    number: '#{number}',
    unassigned: 'Non assegnato',
    statuses: {
        open: 'Aperto',
        waiting_customer: 'In attesa del cliente',
        waiting_internal: 'In attesa interna',
        resolved: 'Risolto',
        closed: 'Chiuso',
    },
    priorities: {
        low: 'Bassa',
        normal: 'Normale',
        high: 'Alta',
        urgent: 'Urgente',
    },
    changeStatus: 'Cambia stato',
    statusChanged: 'Stato cambiato.',
    write: 'Scrivi al cliente',
    writePlaceholder: 'Messaggio',
    send: 'Invia',
    sent: 'Inviato al cliente.',
    windowClosed: 'La finestra di 24 ore è chiusa: invia un modello approvato.',
    chooseTemplate: 'Scegli un modello',
    openConversation: 'Apri la conversazione',
    notes: 'Note',
    addNote: 'Aggiungi una nota',
    noteAdded: 'Nota aggiunta.',
    sla: {
        due: 'Scade {time}',
        breached: 'SLA violato',
        paused: 'SLA in pausa',
        met: 'SLA rispettato',
    },
    window: {
        open: 'Finestra aperta',
        closed: 'Finestra chiusa',
    },
    approvals: {
        title: 'Le mie richieste di modelli',
        pending: 'In attesa di approvazione',
        approved: 'Approvata',
        rejected: 'Rifiutata',
        cancelled: 'Annullata',
        failed: 'Non riuscita',
        reason: 'Motivo: {reason}',
        decideOnWeb: 'Le richieste si decidono nel pannello web.',
    },
};

export default tickets;
