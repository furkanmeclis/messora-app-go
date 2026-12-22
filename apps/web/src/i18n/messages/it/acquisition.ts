import type { Messages } from '../en';

const acquisition: Messages['acquisition'] = {
    nav: 'Acquisizione',
    title: 'Acquisizione',
    description:
        'Da dove arrivano le nuove aziende: il primo contatto di marketing di ogni registrazione, la conferma dell’e-mail e la conversione a pagamento.',
    from: 'Dal',
    to: 'Al',
    export: 'Esporta CSV',
    truncated:
        'Sono mostrate solo le {count} registrazioni più recenti. Scelga un intervallo più breve.',
    cards: {
        signups: 'Registrazioni',
        verified: 'E-mail confermata',
        paying: 'Paganti',
        conversion: 'Conversione a pagamento',
        ofSignups: '{value} delle registrazioni',
    },
    bySource: 'Per fonte',
    byMedium: 'Per mezzo',
    byCampaign: 'Per campagna',
    bucket: {
        key: 'Nome',
        signups: 'Registrazioni',
        paying: 'Paganti',
        rate: 'Tasso',
    },
    columns: {
        date: 'Data',
        company: 'Azienda',
        source: 'Fonte',
        medium: 'Mezzo',
        campaign: 'Campagna',
        landing: 'Pagina di destinazione',
        lastTouch: 'Ultimo contatto',
        plan: 'Piano',
        status: 'Stato',
        verified: 'E-mail',
        paying: 'Pagante',
    },
    yes: 'Sì',
    no: 'No',
    verifiedYes: 'Confermata',
    verifiedNo: 'In attesa',
    admin: 'Aperta dall’amministratore',
    direct: 'Diretto',
    none: 'Nessuno',
    empty: 'Nessuna azienda è stata aperta in questo intervallo.',
    invalidRange:
        'La data di inizio non può essere successiva alla data di fine e il periodo può durare al massimo due anni. Viene mostrato il periodo predefinito.',
};
export default acquisition;
