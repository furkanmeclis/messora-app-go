import type { Messages } from '../en';

const insights: Messages['insights'] = {
    tabs: { insights: 'Analisi', definition: 'Definizione' },
    kpi: {
        contacts: 'Contatti',
        newThisMonth: '+{count} in 30 giorni',
        active: 'Attivi (30 giorni)',
        active7: '{count} questa settimana',
        delivery: 'Tasso di consegna',
        readRate: 'Tasso di lettura',
        replyRate: 'Tasso di risposta',
        ofSent: 'su {count} inviati',
        ofDelivered: 'su {count} consegnati',
        ofMessaged: '{count} di {total} contatti',
        marketing: 'Possono ricevere marketing',
        refused: '{count} hanno rifiutato il marketing',
    },
    activity: {
        title: 'Attività',
        description: 'Messaggi con questi contatti negli ultimi 30 giorni.',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        inbound: 'Ricevuti',
    },
    funnel: {
        title: 'Funnel dei messaggi',
        description: 'Gli ultimi 90 giorni, ogni messaggio a questi contatti.',
        sent: 'Inviati',
        delivered: 'Consegnati',
        read: 'Letti',
        replied: 'Hanno risposto (contatti)',
        failed: '{count} non riusciti',
        fromCampaigns: '{count} da campagne',
    },
    campaigns: {
        title: 'Campagne che li hanno raggiunti',
        description:
            'Ogni campagna che ha inviato messaggi ad almeno uno di questi contatti, misurata solo su questi contatti.',
        empty: 'Nessuna campagna ha ancora raggiunto questi contatti.',
        name: 'Campagna',
        reach: 'Raggiunti',
        reachOf: '{reached} di {total}',
        delivered: 'Consegnati',
        read: 'Letti',
        replied: 'Risposte',
        failed: 'Non riusciti',
        optOuts: 'Disiscritti dopo',
        started: 'Avviata',
        targeted: 'Mirata',
        targetedHint: 'Inviata a questo pubblico',
        indirect: 'Sovrapposizione',
        indirectHint:
            'Inviata a un altro pubblico che include alcuni di questi contatti',
        compare: 'Tasso di lettura per campagna',
    },
    engaged: {
        title: 'I più coinvolti',
        description: 'Chi ha scritto di più negli ultimi 30 giorni.',
        empty: 'Nessuno ha scritto negli ultimi 30 giorni.',
        messages: '1 messaggio|{count} messaggi',
    },
    group: {
        notFound: 'Gruppo non trovato',
        back: 'Torna ai gruppi',
        summary: '1 membro|{count} membri',
    },
    tag: {
        notFound: 'Tag non trovato',
        back: 'Torna ai tag',
        summary: '1 contatto con tag|{count} contatti con tag',
    },
    viewContacts: 'Visualizza contatti',
    noAccess: 'Per le analisi serve l’autorizzazione a leggere le campagne.',
};

export default insights;
