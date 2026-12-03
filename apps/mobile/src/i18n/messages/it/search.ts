import type { Messages } from '../en';

const search: Messages['search'] = {
    title: 'Cerca',
    label: 'Cerca nello spazio di lavoro',
    placeholder: 'Persone, conversazioni, messaggi…',
    clear: 'Cancella la ricerca',
    hintTitle: 'Trovi qualsiasi cosa',
    hintBody:
        'Cerchi contatti, conversazioni, messaggi, modelli, offerte e altro.',
    minChars: 'Digiti almeno {count} caratteri.',
    searching: 'Ricerca in corso…',
    recent: 'Ricerche recenti',
    clearRecent: 'Cancella',
    removeRecent: 'Rimuovi {query} dalle ricerche recenti',
    noResults: 'Nessun risultato per “{query}”',
    noResultsBody: 'Controlli l’ortografia o usi meno parole.',
    offlineTitle: 'La ricerca richiede una connessione',
    offlineBody: 'Offline. Le ricerche recenti restano qui per dopo.',
    quickActions: 'Azioni rapide',
    locked: 'Non incluso nel piano dello spazio di lavoro',
    results: '{count} risultato|{count} risultati',
    showing: '{shown} di {total}',
    openWeb: 'Si apre nel pannello web',
    actions: {
        message: 'Messaggio',
        profile: 'Profilo',
        web: 'Apri nel pannello web',
    },
    groups: {
        contacts: 'Contatti',
        conversations: 'Conversazioni',
        messages: 'Messaggi',
        campaigns: 'Campagne',
        templates: 'Modelli',
        automations: 'Automazioni',
        offers: 'Offerte',
        ai_profiles: 'Agenti IA',
        webhooks: 'Webhook',
        users: 'Team',
        library: 'Libreria multimediale',
    },
};
export default search;
