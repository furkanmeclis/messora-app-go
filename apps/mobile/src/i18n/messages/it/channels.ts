import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Numeri di telefono',
    refresh: 'Aggiorna',
    readOnly:
        'Numeri e account WhatsApp si collegano e si modificano nel pannello web.',
    empty: 'Nessun numero WhatsApp ancora collegato.',
    other: 'Altri numeri',
    default: 'Predefinito',
    quality: {
        label: 'Qualità',
        GREEN: 'Alta',
        YELLOW: 'Media',
        RED: 'Bassa',
        UNKNOWN: 'Sconosciuta',
    },
    limit: 'Limite di messaggi',
    limitValue: '{tier} clienti / 24 h',
    unlimited: 'Illimitato',
    unknown: 'Sconosciuto',
    throughput: 'Velocità di invio',
    throughputValue: '{mps} msg/s',
    checked: 'Verificato {when}',
    account: {
        status: {
            active: 'Attivo',
            error: 'Errore',
            disabled: 'Disattivato',
        },
        method: {
            own_app: 'App Meta propria',
            tech_provider: 'Tramite Messora',
        },
        synced: 'Sincronizzato {when}',
        never: 'Non ancora sincronizzato',
        tokenExpires: 'Il token di accesso scade {when}',
        tokenNever: 'Il token di accesso non scade',
        waba: 'Account WhatsApp Business {id}',
    },
};
export default channels;
