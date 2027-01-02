import type { Messages } from '../en';

const team: Messages['team'] = {
    title: 'Team',
    tabs: { members: 'Membri', invitations: 'Inviti', roles: 'Ruoli' },
    you: 'Lei',
    yourRole: 'Il Suo ruolo',
    membersHidden:
        'L’elenco dei membri è visibile a chi gestisce il team. Si rivolga a un admin se Le serve.',
    empty: 'Ancora nessun membro.',
    status: { active: 'Attivo', disabled: 'Disattivato' },
    twoFactor: 'Accesso in due passaggi',
    twoFactorOn: '2FA attiva',
    twoFactorOff: '2FA disattivata',
    lastSignIn: 'Ultimo accesso {when}',
    neverSignedIn: 'Mai effettuato l’accesso',
    activity: 'Attività',
    activityHint:
        'Messora mostra l’ultimo accesso di ogni membro; la presenza in tempo reale non viene tracciata.',
    email: 'E-mail',
    role: 'Ruolo',
    timezone: 'Fuso orario',
    memberSince: 'Membro dal {date}',
    roles: {
        owner: 'Proprietario',
        admin: 'Admin',
        manager: 'Manager',
        agent: 'Agente',
    },
    roleSummary: {
        owner: 'Tutto, compresi il tema e gli altri proprietari.',
        admin: 'Gestisce lo spazio di lavoro: utenti, canali, impostazioni e tutte le funzioni.',
        manager:
            'Gestisce la messaggistica: contatti, campagne, modelli e automazioni.',
        agent: 'Risponde ai clienti nella posta in arrivo.',
    },
    permissionCount: '{count} di {total} permessi',
    areas: {
        ai: 'Ora',
        api_keys: 'Chiavi API',
        audit: 'Registro di controllo',
        automations: 'Automazioni',
        campaigns: 'Campagne',
        channels: 'Account WhatsApp',
        contacts: 'Contatti',
        conversations: 'Conversazioni',
        extensions: 'Market',
        knowledge: 'Base di conoscenza',
        library: 'Libreria',
        messages: 'Messaggi',
        partner: 'API Partner',
        privacy: 'Privacy',
        search: 'Ricerca',
        segments: 'Segmenti',
        settings: 'Impostazioni',
        support: 'Assistenza',
        templates: 'Modelli',
        users: 'Team',
        webhooks: 'Webhook',
    },
    /** What each permission allows (contacts.read → contacts_read). */
    permissions: {
        knowledge_manage:
            'Aggiungere, aggiornare ed eliminare fonti della base di conoscenza Ora',
        knowledge_read: 'Vedere la base di conoscenza Ora',
        ai_manage:
            'Collegare fornitori di IA, modificare prezzi, impostazioni e profili Ora',
        ai_read: 'Vedere fornitori, modelli, prezzi e profili IA',
        api_keys_manage: 'Creare e revocare chiavi API',
        audit_read: 'Vedere il registro di controllo',
        automations_manage: 'Creare, modificare e attivare automazioni',
        automations_read: 'Vedere le automazioni',
        campaigns_create: 'Creare e modificare bozze di campagne',
        campaigns_delete: 'Eliminare o archiviare campagne',
        campaigns_pause: 'Mettere in pausa e annullare campagne',
        campaigns_read: 'Vedere campagne e statistiche',
        campaigns_start: 'Avviare e riprendere campagne',
        channels_manage: 'Collegare account WhatsApp e cambiare credenziali',
        channels_read: 'Vedere account e numeri WhatsApp',
        contacts_create: 'Creare contatti',
        contacts_delete: 'Eliminare contatti',
        contacts_export: 'Esportare contatti',
        contacts_import: 'Importare contatti da file',
        contacts_read: 'Vedere contatti, tag e gruppi',
        contacts_update: 'Modificare contatti, tag, gruppi e note',
        conversations_assign: 'Assegnare, chiudere e riaprire conversazioni',
        conversations_read:
            'Vedere le conversazioni assegnate a sé o non assegnate',
        conversations_read_all: 'Vedere tutte le conversazioni',
        conversations_reply: 'Inviare messaggi nelle conversazioni',
        extensions_manage:
            'Installare e rimuovere le estensioni del market nello spazio di lavoro',
        library_manage:
            'Modificare, condividere ed eliminare tutti i file del team nella libreria',
        library_read: 'Vedere e usare la libreria multimediale',
        library_upload:
            'Caricare nella libreria multimediale e modificare i propri file',
        messages_send: 'Inviare messaggi tramite l’API per sviluppatori',
        partner_manage:
            'Creare e modificare sottoclienti, concedere e regolare crediti e impostare la tariffa in crediti dei modelli',
        partner_read:
            'Vedere i sottoclienti del fornitore, i loro crediti e la tariffa in crediti dei modelli',
        partner_send:
            'Inviare notifiche per i sottoclienti e leggerne lo stato e i modelli (nient’altro dell’API Partner)',
        privacy_manage:
            'Richiedere esportazione, anonimizzazione o eliminazione dei dati dell’azienda',
        search_read:
            'Cercare nello spazio di lavoro (ogni tipo richiede anche il proprio permesso di lettura)',
        segments_manage: 'Creare, modificare ed eliminare segmenti',
        segments_read: 'Vedere i segmenti',
        settings_read: 'Vedere le impostazioni dello spazio di lavoro',
        settings_update: 'Modificare le impostazioni dello spazio di lavoro',
        support_manage:
            'Rispondere, chiudere e valutare tutte le richieste di assistenza dello spazio di lavoro',
        templates_manage: 'Creare, eliminare e sincronizzare modelli',
        templates_read: 'Vedere i modelli di messaggio',
        users_manage: 'Invitare utenti, cambiare ruoli e disattivare account',
        webhooks_manage: 'Gestire i webhook in uscita',
    },
    invite: {
        button: 'Invita',
        title: 'Invita un membro',
        body: 'Riceverà un link per creare il proprio account. Gli inviti scadono dopo 7 giorni.',
        email: 'E-mail',
        emailInvalid: 'Inserisca un indirizzo e-mail valido.',
        role: 'Ruolo',
        send: 'Invia invito',
        emailed:
            'Abbiamo inviato un invito via e-mail a {email}. Può anche condividere questo link:',
        noEmail:
            'L’e-mail non è configurata. Condivida questo link con {email}; viene mostrato una sola volta:',
        link: 'Link di invito',
        copyLink: 'Copia link',
        linkCopied: 'Link copiato',
    },
    invitation: {
        empty: 'Nessun invito in sospeso.',
        expires: 'Scade {when}',
        expired: 'Scaduto',
        revoke: 'Revoca',
        revokeConfirm: 'Revocare l’invito per {email}?',
        revoked: 'Invito revocato',
    },
};
export default team;
