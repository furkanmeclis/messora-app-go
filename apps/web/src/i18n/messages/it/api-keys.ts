import type { Messages } from '../en';

const apiKeys: Messages['apiKeys'] = {
    requiresExtension: 'Richiede l’estensione {extension}',
    title: 'Chiavi API',
    description:
        'Credenziali per le integrazioni. Le usi come Authorization: Bearer msk_live_….',
    empty: 'Ancora nessuna chiave API',
    emptyHint: 'Crei una chiave per collegare un altro sistema a Messora.',
    columns: {
        name: 'Nome',
        scopes: 'Ambiti',
        lastUsed: 'Ultimo utilizzo',
        expires: 'Scadenza',
    },
    base: {
        title: 'Il Suo indirizzo API',
        description:
            'Ogni spazio di lavoro ha un proprio indirizzo API. Le chiavi di questo spazio di lavoro funzionano solo qui; a qualsiasi altro indirizzo rispondono 401.',
        copy: 'Copia URL di base',
        copied: 'URL di base copiato',
        sample: 'Provi una chiave',
    },
    never: 'Mai',
    revoke: 'Revoca',
    revoked: 'Chiave API revocata.',
    revokedMany: '{count} chiave API revocata.|{count} chiavi API revocate.',
    revokeManyTitle:
        'Revocare {count} chiave API?|Revocare {count} chiavi API?',
    create: {
        button: 'Crea chiave',
        title: 'Crea una chiave API',
        description: 'Conceda solo gli ambiti necessari all’integrazione.',
        copyNow:
            'Copi la chiave ora. Per la Sua sicurezza non verrà mostrata di nuovo.',
        copyKey: 'Copia chiave',
        keyCopied: 'Chiave copiata',
        done: 'Fatto',
        name: 'Nome',
        namePlaceholder: 'Sincronizzazione CRM',
        expiresAfter: 'Scade dopo (giorni)',
        expiresHint: 'Lasci vuoto per una chiave senza scadenza.',
        scopes: 'Ambiti',
    },
    /** What each permission allows; the same keys as the API's catalogue. */
    permissions: {
        'iys.read':
            'Vedere impostazioni İYS, comunicazioni di opposizione e controlli dei modelli',
        'iys.manage':
            'Modificare le impostazioni İYS e approvare o annullare le comunicazioni İYS',
        'ai.manage':
            'Collegare fornitori IA, modificare prezzi, impostazioni e profili IA',
        'ai.read': 'Visualizzare fornitori IA, modelli, prezzi e profili',
        'api_keys.manage': 'Creare e revocare chiavi API',
        'audit.read': 'Visualizzare il registro di controllo',
        'automations.manage':
            'Creare, modificare, attivare e disattivare automazioni',
        'automations.read': 'Visualizzare le automazioni',
        'campaigns.create': 'Creare e modificare bozze di campagne',
        'campaigns.delete': 'Eliminare o archiviare campagne',
        'campaigns.pause': 'Mettere in pausa e annullare campagne',
        'campaigns.read': 'Visualizzare campagne e statistiche',
        'campaigns.start': 'Avviare e riprendere campagne',
        'channels.manage':
            'Collegare account WhatsApp e modificare le credenziali',
        'channels.read': 'Visualizzare account e numeri WhatsApp',
        'contacts.create': 'Creare contatti',
        'contacts.delete': 'Eliminare contatti',
        'contacts.export': 'Esportare contatti',
        'contacts.import': 'Importare contatti da file',
        'contacts.read': 'Visualizzare contatti, tag e gruppi',
        'contacts.update': 'Modificare contatti, tag, gruppi e note',
        'conversations.assign': 'Assegnare, chiudere e riaprire conversazioni',
        'conversations.read':
            'Visualizzare le conversazioni assegnate a sé o non assegnate',
        'conversations.read_all': 'Visualizzare tutte le conversazioni',
        'conversations.reply': 'Inviare messaggi nelle conversazioni',
        'extensions.manage':
            'Installare e rimuovere le estensioni del market nello spazio di lavoro',
        'library.manage':
            'Modificare, condividere ed eliminare tutti i file del team nella libreria',
        'library.read': 'Visualizzare e usare la libreria multimediale',
        'library.upload':
            'Caricare nella libreria multimediale e modificare i propri file',
        'messages.send': 'Inviare messaggi tramite l’API per sviluppatori',
        'partner.manage':
            'Creare e modificare sottoclienti, assegnare e regolare crediti e impostare la tariffa in crediti dei modelli',
        'partner.read':
            'Visualizzare i sottoclienti del fornitore, i loro crediti e la tariffa in crediti dei modelli',
        'partner.send':
            'Inviare notifiche per i sottoclienti e leggerne lo stato e i modelli (nient’altro della Partner API)',
        'privacy.manage':
            'Richiedere l’esportazione, l’anonimizzazione o l’eliminazione dei dati dell’azienda',
        'search.read':
            'Cercare nello spazio di lavoro (ogni tipo richiede anche il proprio permesso di lettura)',
        'segments.manage': 'Creare, modificare ed eliminare segmenti',
        'segments.read': 'Visualizzare i segmenti',
        'settings.read': 'Visualizzare le impostazioni dello spazio di lavoro',
        'settings.update': 'Modificare le impostazioni dello spazio di lavoro',
        'support.manage':
            'Rispondere, chiudere e valutare tutte le richieste di assistenza dello spazio di lavoro',
        'templates.manage': 'Creare, eliminare e sincronizzare modelli',
        'templates.read': 'Visualizzare i modelli di messaggio',
        'users.manage': 'Invitare utenti, cambiare ruoli e disattivare account',
        'webhooks.manage': 'Gestire i webhook in uscita',
    },
};
export default apiKeys;
