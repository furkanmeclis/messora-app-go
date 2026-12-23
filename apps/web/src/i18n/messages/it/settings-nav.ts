import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Sezioni delle impostazioni',
    jump: 'Vai a una pagina delle impostazioni',
    groups: {
        workspace: 'Spazio di lavoro',
        channels: 'Canali',
        messaging: 'Messaggistica',
        ai: 'IA',
        developer: 'Sviluppatori',
        email: 'E-mail',
        security: 'Sicurezza',
        notifications: 'Notifiche',
    },
    items: {
        approvals: 'Approvazioni',
        iys: 'İYS',
        general: 'Generali',
        regional: 'Lingua e ora',
        team: 'Team e ruoli',
        plan: 'Piano e utilizzo',
        billing: 'Fatturazione',
        referrals: 'Referral',
        meta: 'Connessione WhatsApp',
        'phone-numbers': 'Numeri',
        'meta-rates': 'Prezzi Meta',
        consent: 'Consenso e disiscrizione',
        'campaign-protection': 'Protezione campagne',
        'quiet-hours': 'Ore di silenzio',
        'template-defaults': 'Impostazioni predefinite dei modelli',
        library: 'Libreria multimediale',
        'quick-replies': 'Risposte rapide',
        'ai-settings': 'Impostazioni IA',
        'ai-profiles': 'Profili IA',
        'ai-providers': 'Fornitori',
        'ai-models': 'Modelli',
        'ai-usage': 'Utilizzo',
        'api-keys': 'Chiavi API',
        webhooks: 'Webhook',
        mcp: 'App collegate (MCP)',
        'api-docs': 'Riferimento API',
        email: 'Server e-mail',
        security: 'Due fattori e sessioni',
        'audit-log': 'Registro di controllo',
        privacy: 'Dati e privacy',
        notifications: 'Notifiche predefinite',
    },
    pages: {
        approvals: {
            title: 'Approvazioni',
            description:
                'Richieste di modelli in attesa di un titolare o amministratore.',
        },
        iys: {
            title: 'İYS',
            description:
                'Il sistema turco di gestione dei messaggi: controlli del consenso e comunicazioni di opposizione per i numeri turchi (+90).',
        },
        mcp: {
            title: 'App collegate',
            description:
                'Client IA come Claude, ChatGPT e Cursor che lavorano in questo spazio di lavoro a Suo nome.',
        },
        general: {
            title: 'Generali',
            description: 'Nome e logo della Sua organizzazione.',
        },
        regional: {
            title: 'Lingua e ora',
            description:
                'Impostazioni predefinite per i nuovi membri: lingua, fuso orario, formati di data e ora.',
        },
        security: {
            title: 'Due fattori e sessioni',
            description:
                'Quali ruoli devono usare l’autenticazione a due fattori e quanto dura una sessione.',
        },
        plan: {
            title: 'Piano e utilizzo',
            description:
                'Cosa include il Suo piano e quanto ne è stato utilizzato.',
        },
        billing: {
            title: 'Fatturazione',
            description:
                'Abbonamento, pagamenti, fatture e portafoglio messaggi.',
        },
        meta: {
            title: 'Connessione WhatsApp',
            description:
                'Come Messora si collega a Meta per i Suoi numeri WhatsApp.',
        },
        'meta-rates': {
            title: 'Prezzi Meta',
            description:
                'Il listino prezzi per messaggio di Meta usato per le stime dei costi.',
        },
        consent: {
            title: 'Consenso e disiscrizione',
            description:
                'Parole di disiscrizione e riattivazione, conferme e gestione del consenso sconosciuto.',
        },
        'campaign-protection': {
            title: 'Protezione campagne',
            description:
                'Quando una campagna in corso si mette in pausa da sola per proteggere il Suo numero.',
        },
        'quiet-hours': {
            title: 'Ore di silenzio',
            description:
                'Ore in cui campagne e automazioni trattengono i messaggi fino al mattino.',
        },
        'template-defaults': {
            title: 'Impostazioni predefinite dei modelli',
            description:
                'Con cosa inizia un nuovo modello nell’editor dei modelli: lingua, categoria e piè di pagina.',
        },
        library: {
            title: 'Libreria multimediale',
            description:
                'Se i nuovi caricamenti vengono condivisi con tutto il team per impostazione predefinita.',
        },
        'quick-replies': {
            title: 'Risposte rapide',
            description:
                'Risposte salvate che tutto il team inserisce con "/" nella posta in arrivo.',
        },
        ai: {
            title: 'IA',
            description:
                'Come funziona l’IA nel Suo spazio di lavoro: impostazioni predefinite, fornitori, modelli e utilizzo.',
        },
        email: {
            title: 'E-mail',
            description:
                'Il mittente delle e-mail del Suo spazio di lavoro e il Suo server SMTP.',
        },
        referrals: {
            title: 'Referral',
            description:
                'Inviti aziende con il Suo link e guadagni premi quando pagano.',
        },
        privacy: {
            title: 'Dati e privacy',
            description:
                'Richieste di esportazione, anonimizzazione o eliminazione di tutti i dati della Sua azienda.',
        },
        notifications: {
            title: 'Notifiche predefinite',
            description:
                'Cosa ricevono per impostazione predefinita i membri di questo spazio di lavoro; ognuno può modificarlo nel proprio account.',
            body: 'Le notifiche sono impostate per persona: ogni membro le sceglie nel proprio account.',
            open: 'Apri le mie preferenze di notifica',
        },
    },
    unsavedTitle: 'Uscire senza salvare?',
    unsavedBody: 'Le modifiche in questa pagina non sono ancora state salvate.',
    leave: 'Esci',
    stay: 'Resta',
};
export default settingsNav;
