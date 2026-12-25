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
        hint: {
            YELLOW: 'Di recente alcuni clienti hanno bloccato o segnalato questo numero. Invii meno messaggi e più mirati perché non scenda ancora.',
            RED: 'Di recente molti clienti hanno bloccato o segnalato questo numero. Meta può fermare la crescita del limite di messaggi o limitare il numero; sospenda il marketing per un po’.',
        },
    },
    limit: 'Limite di messaggi',
    limitValue: '{tier} clienti / 24 h',
    unlimited: 'Illimitato',
    unknown: 'Sconosciuto',
    limitAssumed:
        'Meta non ha ancora comunicato il limite di messaggi. Fino ad allora le campagne raggiungono al massimo {count} persone al giorno.',
    throughput: 'Velocità di invio',
    throughputValue: '{mps} msg/s',
    nameStatus: {
        PENDING_REVIEW: 'Nome visualizzato in verifica',
        DECLINED: 'Nome visualizzato rifiutato',
        EXPIRED: 'Nome visualizzato scaduto',
    },
    newNameStatus: {
        PENDING_REVIEW: 'Nuovo nome in verifica',
        DECLINED: 'Nuovo nome rifiutato',
    },
    nameProblem: {
        pending_review:
            'Meta sta ancora verificando il nome visualizzato del numero. Finché non è approvato, Meta rifiuta la maggior parte dei messaggi: attenda con questa campagna. Lo stato si trova in WhatsApp Manager, in Strumenti dell’account, Numeri di telefono.',
        declined:
            'Meta ha rifiutato il nome visualizzato del numero e non accetta i suoi messaggi. Modifichi il nome in WhatsApp Manager, in Strumenti dell’account, Numeri di telefono.',
        expired:
            'L’approvazione del nome visualizzato è scaduta e Meta non accetta i messaggi del numero. Invii di nuovo il nome in WhatsApp Manager, in Strumenti dell’account, Numeri di telefono.',
    },
    checked: 'Verificato {when}',
    account: {
        reconnectOnWeb:
            'Per ricollegarlo, apra il pannello web di Messora su un computer: Impostazioni › Canali.',
        disconnected: {
            partner_removed:
                'Il collegamento è stato rimosso nell’app WhatsApp Business o in Business Manager.',
            app_uninstalled:
                'L’app di Messora è stata rimossa dall’account WhatsApp Business.',
            offboarded:
                'WhatsApp ha interrotto il collegamento di questo numero. Può succedere se l’app WhatsApp Business non viene aperta per molto tempo o passa a un altro telefono.',
            token_lost: 'Meta non accetta più l’accesso dell’account.',
        },
        status: {
            active: 'Attivo',
            error: 'Errore',
            disabled: 'Disattivato',
            disconnected: 'Scollegato',
        },
        method: {
            own_app: 'App Meta propria',
            tech_provider: 'Tramite Messora',
        },
        synced: 'Sincronizzato {when}',
        never: 'Non ancora sincronizzato',
        tokenExpires: 'Il token di accesso scade {when}',
        tokenNever: 'Il token di accesso non scade',
    },
    meta: {
        says: 'Messaggio di Meta: {text}',
        code: 'Codice {code}',
    },
};
export default channels;
