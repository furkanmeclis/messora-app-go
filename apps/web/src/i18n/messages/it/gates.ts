import type { Messages } from '../en';

const gates: Messages['gates'] = {
    locked: 'Non incluso nel Suo piano',
    badge: 'Piano',
    includedIn: 'Incluso in',
    notSoldYet: 'Presto disponibile come pacchetto aggiuntivo.',
    upgrade: 'Passa a un piano superiore',
    market: {
        badge: 'Estensione del Market',
        install: 'Installi dal Market',
        get: 'La ottenga nel Market',
        resume: 'Riprenda nel Market',
        open: 'Apra nel Market',
        not_installed:
            'Questo modulo è un’estensione del Market. Il Suo piano può usarla: la installi dal Market.',
        not_entitled:
            'Questo modulo è un’estensione del Market che il Suo piano non include. Può ottenerla nel Market.',
        paused: 'L’estensione del Market di questo modulo è in pausa. La riprenda nel Market per usarla di nuovo.',
        requires_inactive:
            'L’estensione del Market di questo modulo ha bisogno di un’altra estensione che non è attiva. La controlli nel Market.',
    },
    learnMore: 'Scopri di più',
    close: 'Non ora',
    existing:
        'Il Suo piano non include più questo modulo. Ciò che ha configurato in precedenza resta visibile: può consultarlo ed eliminarlo, ma non modificarlo né ampliarlo.',
    public_api: {
        title: 'Accesso API',
        body: 'Colleghi il Suo negozio, il CRM o il Suo software a Messora tramite un’API REST.',
        b1: 'Invii messaggi e modelli e gestisca i contatti dai Suoi sistemi',
        b2: 'Chiavi API con ambiti e quote mensili',
        b3: 'Una documentazione interattiva all’indirizzo del Suo spazio di lavoro',
    },
    webhooks: {
        title: 'Webhook',
        body: 'Messora avvisa i Suoi sistemi nel momento in cui accade qualcosa: richieste HTTPS firmate al Suo indirizzo.',
        b1: 'Messaggi, conversazioni, campagne e contatti come eventi',
        b2: 'Richieste firmate, nuovi tentativi automatici e un registro delle consegne',
        b3: 'Consegne di prova e payload di esempio per ogni evento',
    },
    ai_agents: {
        title: 'Agenti IA',
        body: 'Gli agenti IA rispondono ai clienti 24 ore su 24 con le Sue conoscenze e passano la conversazione al team quando serve.',
        b1: 'Risposte dalla Sua knowledge base e dalle Sue regole',
        b2: 'Passaggio a una persona con un riepilogo',
        b3: 'Passaggi IA all’interno delle Sue automazioni',
    },
    byo_ai_keys: {
        title: 'Le Sue chiavi IA',
        body: 'Usi le Sue chiavi OpenAI, Anthropic o Gemini invece dei crediti IA di Messora.',
        b1: 'Fatturazione diretta con il Suo fornitore IA',
        b2: 'Scelga i modelli che preferisce',
        b3: 'Nessun limite di crediti IA per i Suoi agenti',
    },
    custom_smtp: {
        title: 'Il Suo server e-mail',
        body: 'Invii inviti e notifiche dal Suo dominio tramite il Suo server SMTP.',
        b1: 'E-mail dal Suo indirizzo e dominio',
        b2: 'Recapito e reputazione del Suo server',
        b3: 'Un invio di prova prima del passaggio',
    },
    custom_domain: {
        title: 'Il Suo indirizzo',
        body: 'Il Suo team accede dal Suo dominio o sottodominio.',
        b1: 'Il Suo brand nella barra degli indirizzi',
        b2: 'Un certificato configurato automaticamente',
        b3: 'API e documentazione API allo stesso indirizzo',
    },
    mcp_server: {
        title: 'Server MCP',
        body: 'Permetta a strumenti IA come Claude, ChatGPT o Cursor di lavorare con il Suo spazio di lavoro Messora.',
        b1: 'Un unico indirizzo sicuro per ogni strumento IA',
        b2: 'Esattamente i permessi del Suo ruolo',
        b3: 'Automazioni, modelli e messaggi dal Suo strumento IA',
    },
    ai_assistant: {
        title: 'Assistente IA',
        body: 'Un assistente nel pannello che prepara con Lei campagne, automazioni e report.',
        b1: 'Chieda in linguaggio naturale e il lavoro è fatto',
        b2: 'Lavora con i Suoi dati e i permessi del Suo ruolo',
        b3: 'Ogni passaggio critico richiede la Sua approvazione',
    },
};
export default gates;
