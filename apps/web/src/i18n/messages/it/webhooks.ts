import type { Messages } from '../en';

const webhooks: Messages['webhooks'] = {
    pausedEvent: 'in pausa',
    title: 'Webhook',
    description:
        'Messora invia richieste HTTPS firmate a questi URL quando si verificano eventi. Verifichi l’intestazione Messora-Signature con la chiave segreta dell’endpoint.',
    secret: {
        notice: 'Copi ora la chiave segreta di firma. Per la Sua sicurezza non verrà più mostrata. La usi per verificare l’intestazione Messora-Signature di ogni richiesta.',
        label: 'Chiave segreta di firma',
        copy: 'Copia chiave segreta',
        copied: 'Chiave segreta copiata',
    },
    fields: {
        url: 'URL',
        urlPlaceholder: 'https://example.com/hooks/messora',
        urlHint: 'Solo HTTPS. Gli indirizzi su reti private vengono rifiutati.',
        description: 'Descrizione',
        descriptionPlaceholder: 'Sincronizzazione CRM',
        events: 'Eventi',
        active: 'Attivo',
    },
    add: {
        button: 'Aggiungi endpoint',
        title: 'Aggiungi un endpoint webhook',
        description: 'Scelga gli eventi che questo URL deve ricevere.',
        done: 'Fatto',
    },
    edit: {
        title: 'Modifica endpoint webhook',
        description:
            'Le modifiche si applicano agli eventi generati da ora in poi.',
    },
    columns: {
        endpoint: 'Endpoint',
        events: 'Eventi',
        status: 'Stato',
        secret: 'Chiave segreta',
    },
    active: 'Attivo',
    disabled: 'Disattivato',
    deliveries: 'Consegne',
    moreActions: 'Altre azioni',
    sendTest: 'Invia evento di prova',
    enable: 'Attiva',
    disable: 'Disattiva',
    rotateSecret: 'Ruota chiave segreta',
    confirmRotateTitle: 'Ruotare la chiave segreta di firma?',
    confirmRotateBody:
        'Viene emessa una nuova chiave segreta. Durante il periodo di sovrapposizione ogni consegna è firmata con entrambe le chiavi (due valori v1), così può aggiornare il ricevitore senza perdere eventi; al termine la vecchia chiave smette di funzionare, anche per i nuovi tentativi di eventi precedenti.',
    grace: 'Mantieni valida la vecchia chiave per',
    graceNone: 'Nessuna sovrapposizione (scade subito)',
    graceDay: '24 ore',
    grace3: '3 giorni',
    graceWeek: '7 giorni',
    previousUntil: 'Chiave precedente valida fino al {date}',
    failing:
        '{count} tentativo non riuscito di fila|{count} tentativi non riusciti di fila',
    disabledAt: 'Disattivato il {date}',
    reEnable: 'Riattiva',
    confirmDeleteTitle: 'Eliminare questo endpoint?',
    confirmDeleteBody:
        'Viene eliminato anche il suo registro delle consegne. Gli eventi non verranno più inviati a questo URL.',
    rotate: 'Ruota',
    newSecret: 'Nuova chiave segreta di firma',
    empty: 'Ancora nessun endpoint webhook',
    emptyHint:
        'Aggiunga un endpoint per inviare messaggi, modifiche alle conversazioni e risultati delle campagne a un altro sistema.',
    deliveryStatuses: {
        succeeded: 'riuscita',
        failed: 'non riuscita',
        retrying: 'nuovo tentativo',
        pending: 'in attesa',
        delivering: 'in consegna',
    },
    attempts: '{count} tentativo|{count} tentativi',
    nextTry: 'Prossimo tentativo {time}',
    eventColumn: 'Evento',
    attemptsColumn: 'Tentativi',
    responseColumn: 'Risposta',
    whenColumn: 'Quando',
    details: 'Dettagli',
    redeliver: 'Invia di nuovo',
    event: 'Evento {id}',
    log: {
        title: 'Registro delle consegne',
        status: 'Stato',
        allStatuses: 'Tutti gli stati',
        succeeded: 'Riuscite',
        failed: 'Non riuscite',
        retrying: 'Nuovo tentativo',
        pending: 'In attesa',
        refresh: 'Aggiorna',
        empty: 'Ancora nessuna consegna. Invii un evento di prova per provare l’endpoint.',
    },
    groups: {
        messages: 'Messaggi',
        conversations: 'Conversazioni',
        campaigns: 'Campagne',
        contacts: 'Contatti',
        templates: 'Modelli',
        partner: 'API partner',
        other: 'Altro',
    },
    events: {
        message_received: 'Un cliente ha inviato un messaggio.',
        message_auto_reply:
            'È stato deciso o corretto se il messaggio di un cliente è una risposta automatica.',
        message_status:
            'Un messaggio inviato ha cambiato stato: inviato, consegnato, letto o non riuscito.',
        conversation_assigned:
            'Una conversazione è stata assegnata a qualcuno o non è più assegnata.',
        conversation_closed: 'Una conversazione è stata chiusa.',
        conversation_reopened:
            'Una conversazione chiusa è stata riaperta (da una persona o da un nuovo messaggio del cliente).',
        campaign_scheduled:
            'Una campagna è stata programmata o il suo orario è cambiato.',
        campaign_unscheduled:
            'La programmazione di una campagna è stata rimossa; è di nuovo una bozza.',
        campaign_started: 'Una campagna ha iniziato l’invio (una volta).',
        campaign_completed:
            'Una campagna ha terminato l’invio a tutti i destinatari.',
        campaign_failed: 'Una campagna si è interrotta a causa di un errore.',
        campaign_cancelled: 'Una campagna è stata annullata prima del termine.',
        contact_created:
            'Un contatto è stato aggiunto nel pannello o tramite l’API.',
        contact_updated:
            'Un contatto è stato modificato nel pannello o tramite l’API.',
        contact_opted_out:
            'Un contatto ha disattivato i messaggi di marketing.',
        contact_opted_in:
            'Un contatto ha accettato di nuovo i messaggi di marketing.',
        template_status:
            'Meta ha approvato, rifiutato, messo in pausa o disattivato un modello di messaggio.',
        message_sent:
            'Meta ha inviato la notifica di un sottocliente (i relativi crediti vengono addebitati).',
        message_delivered:
            'Una notifica è stata consegnata al telefono del destinatario.',
        message_read: 'Il destinatario ha letto una notifica.',
        message_failed:
            'Una notifica non è riuscita (i relativi crediti vengono restituiti).',
        credit_low:
            'I crediti di un sottocliente sono scesi sotto la soglia (una volta per ogni superamento).',
        credit_expired: 'Alcuni crediti di un sottocliente sono scaduti.',
        recipient_opted_out:
            'Un destinatario si è disiscritto (con una parola di stop o tramite l’API).',
        reply_received:
            'Un destinatario ha risposto; la risposta indica il sottocliente a cui appartiene.',
        approval_requested:
            'Un membro ha chiesto l’approvazione dell’azienda (creare o modificare un modello).',
        approval_decided:
            'Una richiesta di approvazione è stata approvata, rifiutata, o approvata ma la sua azione è fallita.',
        department_created: 'È stato creato un reparto.',
        department_updated:
            'Sono cambiati i campi, i membri o l’indicatore predefinito di un reparto.',
        department_archived: 'Un reparto è stato archiviato.',
        conversation_routed:
            'Una conversazione è stata assegnata a un reparto dall’instradamento.',
        conversation_routing_requested:
            'L’instradamento chiede al tuo sistema il reparto di una nuova conversazione.',
        conversation_transferred:
            'Una conversazione è stata trasferita a un altro reparto.',
        ticket_created: 'È stato aperto un ticket.',
        ticket_updated:
            'L’oggetto, la priorità, il reparto o l’assegnatario di un ticket è cambiato.',
        ticket_status_changed: 'Lo stato di un ticket è cambiato.',
        sla_warning:
            'Un obiettivo di risposta o di risoluzione si avvicina (estensione SLA).',
        sla_breached:
            'Un obiettivo di risposta o di risoluzione è stato superato (estensione SLA).',
    },
    form: {
        unavailable:
            'Non inviato finché l’estensione {extension} non è attiva.',
        steps: {
            address: 'Indirizzo',
            events: 'Eventi',
            summary: 'Riepilogo',
        },
        stepOf: 'Passaggio {current} di {total}',
        next: 'Continua',
        back: 'Indietro',
        create: 'Aggiungi endpoint',
        save: 'Salva modifiche',
        urlErrors: {
            empty: 'Inserisca l’URL che riceve gli eventi.',
            invalid:
                'Inserisca un URL completo, ad esempio https://example.com/hooks/messora.',
            scheme: 'L’URL deve iniziare con https://.',
            credentials:
                'Rimuova nome utente e password dall’URL; verifichi invece le richieste con la firma.',
        },
        insecure:
            'Usi HTTPS. Gli indirizzi http:// funzionano solo nelle installazioni di sviluppo e vengono rifiutati in produzione.',
        privateNetwork:
            'Questo indirizzo si trova su una rete privata. Messora non effettua consegne lì, a meno che il Suo operatore non autorizzi la rete (WEBHOOK_ALLOWED_CIDRS).',
        urlHint:
            'Messora invia una richiesta POST firmata a questo URL per ogni evento.',
        descriptionHint: 'Solo per Lei: mostrata nell’elenco degli endpoint.',
        search: 'Cerca eventi',
        selectAll: 'Seleziona tutti',
        selectedCount: '{count} evento selezionato|{count} eventi selezionati',
        groupCount: '{selected}/{total}',
        noMatch: 'Nessun evento corrisponde a “{query}”.',
        noneSelected: 'Scelga almeno un evento.',
        example: 'Payload di esempio',
        hideExample: 'Nascondi esempio',
        examplePayloadOf: 'Payload di esempio di {type}',
        copy: 'Copia',
        copied: 'Copiato',
        summaryTitle: 'Controlli e confermi',
        summaryUrl: 'URL',
        summaryDescription: 'Descrizione',
        summaryNoDescription: 'Nessuna descrizione',
        summaryEvents: 'Eventi',
        activeHint:
            'Gli endpoint inattivi mantengono le impostazioni ma non ricevono eventi.',
        createdTitle: 'Endpoint aggiunto',
        createdBody:
            'Copi la chiave segreta di firma, poi invii un evento di prova per controllare il ricevitore.',
        editSecret:
            'La chiave segreta di firma non viene più mostrata. La ruoti per ottenerne una nuova.',
        rotate: 'Ruota chiave segreta…',
        unsaved: 'Ci sono modifiche non salvate.',
    },
    test: {
        title: 'Consegna di prova',
        intro: 'Invia un evento webhook.test solo a questo endpoint (anche se è inattivo) e mostra la risposta del Suo ricevitore.',
        send: 'Invia prova',
        sending: 'In attesa del ricevitore…',
        again: 'Invia di nuovo',
        ok: 'Il ricevitore ha risposto',
        failed: 'La consegna non è riuscita',
        retrying: 'La consegna non è riuscita e verrà ritentata',
        timeout:
            'Ancora nessuna risposta. La consegna è ancora in coda; controlli il registro delle consegne tra un momento.',
        status: 'Stato',
        latency: 'Latenza',
        body: 'Corpo della risposta',
        error: 'Errore',
        noBody: 'Corpo della risposta vuoto',
    },
    saved: 'Webhook salvato.',
    enabled: 'Webhook attivato.',
    disabledToast: 'Webhook disattivato.',
    deleted: 'Webhook eliminato.',
    testQueued:
        'Evento di prova in coda. Compare nel registro delle consegne tra un momento.',
    redeliveryQueued: 'Consegna di nuovo in coda.',
};
export default webhooks;
