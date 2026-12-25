import type { Messages } from '../en';

/*
 * Card payments (PayTR), stored cards, automatic renewal, the
 * PayTR admin pages, the exchange rate page and contact tiers.
 */
const cards: Messages['cards'] = {
    pay: {
        button: 'Paga con carta',
        title: 'Paga con carta',
        description:
            'Il pagamento avviene sulla pagina sicura di PayTR, che include 3-D Secure. Messora non vede mai il numero della Sua carta.',
        amount: 'Importo (imposta inclusa)',
        store: 'Salva la mia carta per i rinnovi automatici',
        storeHint:
            'Viene conservato solo il token della carta di PayTR. Può eliminare la carta in qualsiasi momento.',
        continue: 'Procedi al pagamento',
        opening: 'Apertura della pagina di pagamento…',
        test: 'Modalità di test: non viene addebitato denaro reale.',
        frameTitle: 'Pagamento sicuro PayTR',
        disabled:
            'I pagamenti con carta non sono ancora disponibili; paghi con bonifico.',
    },
    result: {
        successTitle: 'Pagamento ricevuto',
        success:
            'Grazie. La proforma {number} è stata pagata; la ricevuta sta arrivando al Suo indirizzo e-mail.',
        pendingTitle: 'Conferma del pagamento in corso…',
        pending:
            'PayTR sta confermando il pagamento. Di solito bastano pochi secondi.',
        failedTitle: 'Il pagamento non è andato a buon fine',
        failed: 'Non è stato addebitato nulla. Può riprovare o pagare con bonifico.',
        reason: 'Motivo: {reason}',
        back: 'Torna alla fatturazione',
        notFound: 'Pagamento non trovato.',
        again: 'Torna alla fatturazione e riprova',
    },
    saved: {
        title: 'Carte salvate',
        description:
            'Carte memorizzate presso PayTR per i rinnovi automatici. Viene conservato solo un token; la carta predefinita paga i rinnovi.',
        none: 'Nessuna carta salvata. Paghi una proforma con carta e scelga “Salva la mia carta”.',
        expires: 'Scade il {month}/{year}',
        default: 'Predefinita',
        makeDefault: 'Imposta come predefinita',
        delete: 'Elimina',
        deleteTitle: 'Eliminare questa carta?',
        deleteBody:
            'La carta viene eliminata anche presso PayTR. Senza una carta, il rinnovo automatico si disattiva.',
        deleted: 'Carta eliminata.',
        defaultSet: 'Carta predefinita modificata.',
    },
    autoRenew: {
        label: 'Rinnovo automatico',
        hint: 'La carta predefinita paga il rinnovo {days} giorni prima della fine del periodo; gli addebiti non riusciti vengono ritentati. Può disattivarlo in qualsiasi momento; mentre è disattivato, la carta non viene addebitata.',
        on: 'Il rinnovo automatico è attivo.',
        off: 'Il rinnovo automatico è disattivato.',
        needsCard: 'Salvi prima una carta.',
    },
    tier: {
        label: 'Contatti',
        range: '{min}–{max} contatti',
        unlimited: '{min}+ contatti',
        extra: '+{price}',
        current: 'Fascia di contatti: {range}',
        pending: 'Dal prossimo rinnovo: {range}',
    },
    quota: {
        title: 'Contatti in questo periodo',
        hint: 'Conta ogni contatto creato nel periodo di fatturazione, anche quelli eliminati; il conteggio riparte con il periodo successivo.',
    },
    admin: {
        nav: {
            paytr: 'Pagamenti con carta (PayTR)',
            callbacks: 'Callback PayTR',
            cardPayments: 'Pagamenti con carta',
        },
        paytr: {
            title: 'Pagamenti con carta (PayTR)',
            description:
                'Impostazioni esercente PayTR. La chiave e il salt sono archiviati cifrati e non vengono più mostrati.',
            enabled: 'Pagamenti con carta attivi',
            merchantId: 'ID esercente',
            merchantKey: 'Chiave esercente',
            merchantSalt: 'Salt esercente',
            secretSet: 'Salvato: inserisca un nuovo valore per sostituirlo',
            secretMissing: 'Non impostato',
            testMode: 'Modalità di test',
            testModeHint:
                'La modalità di test di PayTR: i pagamenti sono simulati (la disattivi per i pagamenti reali).',
            callbackUrl:
                'URL di callback (pannello PayTR → Settings → Bildirim URL)',
            allowedIps: 'Indirizzi di callback consentiti',
            allowedIpsHint:
                'Un indirizzo IP o un intervallo CIDR per riga. Vuoto: qualsiasi indirizzo (l’hash viene sempre verificato).',
            autoRenewDays:
                'Addebita le carte salvate questo numero di giorni prima della fine del periodo',
            retryDays: 'Riprova dopo (giorni, separati da virgola)',
            saved: 'Impostazioni PayTR salvate.',
        },
        callbacks: {
            title: 'Callback PayTR',
            description:
                'Ogni notifica inviata da PayTR, con la verifica dell’hash e l’esito dell’elaborazione. Una notifica non riuscita può essere rielaborata.',
            received: 'Ricevuta',
            order: 'N. ordine',
            exactOrder: 'N. ordine esatto (completo)',
            company: 'Azienda',
            status: 'Stato PayTR',
            statuses: { success: 'Riuscito', failed: 'Non riuscito' },
            amount: 'Importo',
            hash: 'Hash',
            hashOk: 'valido',
            hashBad: 'non valido',
            ip: 'Mittente',
            outcome: 'Esito',
            outcomes: {
                processed: 'Elaborata',
                duplicate: 'Già applicata',
                rejected: 'Rifiutata',
                failed: 'Non riuscita',
                unknown_order: 'Ordine sconosciuto',
            },
            payload: 'Payload',
            reprocess: 'Rielabora',
            reprocessed: 'Rielaborata: {outcome}.',
            all: 'Tutti gli esiti',
            empty: 'Ancora nessuna notifica PayTR.',
            emptyHint:
                'Qui compare l’esito che PayTR comunica per ogni pagamento.',
        },
        payments: {
            title: 'Pagamenti con carta',
            description:
                'Pagamenti sulla pagina di PayTR e addebiti di rinnovo automatico di tutte le aziende.',
            kind: {
                checkout: 'Pagina di pagamento',
                recurring: 'Rinnovo automatico',
            },
            status: {
                pending: 'In attesa',
                paid: 'Pagato',
                failed: 'Non riuscito',
            },
            attempt: 'Tentativo {n}',
            empty: 'Ancora nessun pagamento con carta.',
            nextAttempt: 'Prossimo tentativo {date}',
            refunded: 'Rimborsati {amount}',
            refundedLabel: 'Rimborsato',
            proforma: 'Proforma',
            refund: 'Rimborsa',
            refundTitle: 'Rimborso tramite PayTR',
            refundBody:
                'Il denaro torna sulla carta. Ciò che il pagamento ha fornito (periodo, crediti) non viene annullato: lo corregga nella fatturazione dell’azienda.',
            refundAmount: 'Importo ({currency})',
            refundReason: 'Motivo',
            refunded_ok: 'Rimborso inviato a PayTR.',
            inquiry: 'Chiedi a PayTR',
            inquiryResult:
                'PayTR: {state} · incassati {collected} · rimborsati {refunded}',
            paidState: 'pagato',
            notPaidState: 'non pagato',
            all: 'Tutti i pagamenti',
            kindLabel: 'Tipo',
            failedReason: 'Motivo dell’errore',
            nextAttemptLabel: 'Prossimo tentativo',
        },
        fx: {
            title: 'Tasso di cambio',
            description:
                'Il cambio di acquisto USD → TRY della banca centrale. Le vendite non lo usano direttamente: i prezzi in TL vengono dal cambio dei prezzi in TL nelle impostazioni di fatturazione, che può precompilare. Con il tasso giornaliero attivo, il bollettino TCMB (today.xml) viene scaricato ogni ora.',
            current: 'Tasso attuale',
            updated: 'Aggiornato il {date}',
            lastBulletin: 'Ultimo bollettino TCMB: {date}',
            fetchError:
                'Ultimo recupero non riuscito: {error}. Resta in vigore l’ultimo tasso.',
            auto: 'Tasso TCMB giornaliero',
            rateType: 'Campo TCMB',
            forexSelling: 'Vendita divisa (döviz satış)',
            banknoteSelling: 'Vendita banconote (efektif satış)',
            fetch: 'Recupera ora',
            fetched: 'Bollettino TCMB recuperato.',
            manual: 'Imposta il tasso manualmente',
            manualHint:
                'Registrato subito. Con il tasso giornaliero attivo, il prossimo bollettino lo sostituisce.',
            apply: 'Applica',
            applied: 'Tasso applicato.',
            settingsSaved: 'Impostazioni del tasso di cambio salvate.',
            history: 'Cronologia',
            historyEmpty: 'Ancora nessun tasso.',
            day: 'Giorno',
            currency: 'Valuta',
            source: 'Fonte',
            rate: 'Tasso',
            sources: { tcmb: 'TCMB', manual: 'Manuale' },
            inEffect: 'applicato',
        },
        tiers: {
            title: 'Fasce di contatti',
            description:
                'Fasce in cui viene venduto questo piano. Il prezzo di una fascia si aggiunge a quello del piano; il suo limite superiore è il limite di contatti dell’azienda. Lasci l’elenco vuoto per non usare fasce.',
            key: 'Chiave',
            max: 'Fino a (contatti; 0 = nessun limite)',
            monthly: 'Mensile (USD)',
            yearly: 'Annuale (USD, vuoto = 10 mesi)',
            add: 'Aggiungi fascia',
            remove: 'Rimuovi',
            save: 'Salva fasce',
            saved: 'Fasce di contatti salvate.',
        },
    },
};

export default cards;
