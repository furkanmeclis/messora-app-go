import type { Messages } from '../en';

const questions: Messages['questions'] = {
    title: 'Domande senza risposta',
    search: 'Cerca domande',
    times: 'in {count} conversazione|in {count} conversazioni',
    answer: 'Aggiungi la risposta',
    question: 'Domanda',
    answerText: 'Risposta',
    conversation: 'Apri la conversazione',
    writtenBy: 'Scritta da {name}.',
    empty: {
        open: 'Nessuna domanda senza risposta',
        waiting: 'Nessuna risposta in attesa di approvazione',
        closed: 'Nessuna domanda chiusa',
    },
    hint: 'Che cosa hanno chiesto i clienti senza che la tua IA sapesse rispondere. Aggiungi la risposta una volta e da allora la conoscerà. Ai clienti non viene inviato nulla. Numeri di telefono, indirizzi e-mail e link vengono rimossi; le domande restano per 180 giorni.',
    show: {
        open: 'Aperte',
        waiting: 'In attesa di approvazione',
        closed: 'Non necessarie',
    },
    showLabel: 'Quali domande',
    waits: 'In attesa di approvazione',
    refused: 'Risposta rifiutata',
    review: 'Esamina',
    close: 'Non necessaria',
    closed: 'Chiusa. Resta chiusa anche se viene chiesta di nuovo.',
    reopen: 'Riapri',
    reopened: 'La domanda è di nuovo aperta.',
    scope: 'Per chi è questa risposta?',
    general: 'Per chiunque lo chieda',
    customer: 'Solo per questo cliente',
    customerHint:
        'Una risposta per un solo cliente non entra nella base di conoscenza. Scrivigli nella conversazione.',
    check: 'Controlla',
    checkTitle: 'Che cosa verrà aggiunto',
    checkHint:
        'La tua IA lo dirà a ogni cliente che lo chiede. Ora non viene inviato nulla.',
    goesTo: 'Elenco: {list}',
    needsApproval:
        'La tua risposta verrà aggiunta quando la approverà chi gestisce la base di conoscenza.',
    add: 'Aggiungi alla base di conoscenza',
    send: 'Invia per approvazione',
    added: 'Risposta aggiunta. Ora la tua IA la conosce.',
    sent: 'La risposta è stata inviata per approvazione.',
    unusedBy:
        'Questi profili IA non cercano in questo elenco: {profiles}. Attivalo per loro perché usino la risposta.',
    approve: 'Approva e aggiungi',
    reject: 'Rifiuta',
    reason: 'Motivo (lo vede chi l’ha scritta)',
    rejected: 'Risposta rifiutata. La domanda resta nell’elenco.',
    rejectedBecause: 'L’ultima risposta è stata rifiutata: {reason}',
    withdraw: 'Ritira la mia risposta',
    withdrawn: 'La tua risposta è stata ritirata.',
    warnings: {
        price: 'Sembra esserci un prezzo. Se cambia, dovrai cambiare anche la risposta.',
        date: 'Sembra esserci una data. Quando sarà passata, la risposta sarà sbagliata.',
        personal:
            'Sembrano esserci dati personali (nome, telefono o e-mail). Toglili se sono di un cliente.',
    },
    nobody: 'Ex membro',
};
export default questions;
