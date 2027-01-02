import type { Messages } from '../en';

const settingsNav: Messages['settingsNav'] = {
    label: 'Sezioni delle impostazioni',
    jump: 'Vai a una pagina delle impostazioni',
    groups: {
        company: 'Azienda',
        plan: 'Piano e pagamenti',
        whatsapp: 'WhatsApp',
        messaging: 'Messaggistica',
        ai: 'Ora',
        integrations: 'Integrazioni',
        records: 'Registri e dati',
    },
    items: {
        approvals: 'Approvazioni',
        iys: 'İYS',
        general: 'Impostazioni azienda',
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
        'auto-replies': 'Risposte automatiche',
        'template-defaults': 'Impostazioni predefinite dei modelli',
        'quick-replies': 'Risposte rapide',
        'ai-settings': 'Impostazioni Ora dell’azienda',
        'ai-usage': 'Utilizzo',
        'api-keys': 'Chiavi API',
        webhooks: 'Webhook',
        mcp: 'App collegate (MCP)',
        email: 'Server e-mail',
        'audit-log': 'Registro di controllo',
        'failed-jobs': 'Attività non riuscite',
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
            title: 'Impostazioni azienda',
            description:
                'Nome e logo dell’azienda, lingua e ora, regole di accesso.',
        },
        plan: {
            title: 'Piano e utilizzo',
            description:
                'Cosa include il Suo piano e quanto ne è stato utilizzato.',
        },
        billing: {
            title: 'Fatturazione',
            description: 'Abbonamento, proforma, pagamenti e fatture.',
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
                'Chi riceve i messaggi di marketing, come i clienti si disiscrivono e come tornano.',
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
        'auto-replies': {
            title: 'Risposte automatiche',
            description:
                'Come vengono riconosciuti i messaggi automatici di benvenuto e di assenza dei clienti e cosa ne succede.',
        },
        'template-defaults': {
            title: 'Impostazioni predefinite dei modelli',
            description:
                'Con cosa inizia un nuovo modello nell’editor dei modelli: lingua, categoria e piè di pagina.',
        },
        'quick-replies': {
            title: 'Risposte rapide',
            description:
                'Risposte salvate che tutto il team inserisce con "/" nella posta in arrivo.',
        },
        ai: {
            title: 'Ora',
            description:
                'Attivi Ora, ne stabilisca i limiti e segua i crediti usati.',
        },
        'ai-usage': {
            title: 'Utilizzo di Ora',
            description: 'Crediti Ora usati: per giorno, scopo e campagna.',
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
        'failed-jobs': {
            title: 'Attività non riuscite',
            description:
                'Attività in background non completate dopo vari tentativi. Le riprovi o le elimini.',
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
    leave: 'Esci senza salvare',
    stay: 'Resta sulla pagina',
};
export default settingsNav;
