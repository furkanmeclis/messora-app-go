import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Canali',
    description: 'I Suoi account WhatsApp collegati e i numeri di telefono.',
    loading: 'Caricamento',
    accounts: {
        title: 'Account WhatsApp',
        description:
            'Gli account WhatsApp Business a cui appartengono i Suoi numeri.',
        label: 'Account WhatsApp',
        empty: 'Nessun account WhatsApp collegato',
        emptyManage:
            'Colleghi un account WhatsApp Business per inviare messaggi, modelli e campagne.',
        emptyAsk:
            'Chieda a un amministratore di collegare un account WhatsApp Business.',
        statuses: {
            active: 'Attivo',
            error: 'Errore',
            disabled: 'Disattivato',
            disconnected: 'Scollegato',
        },
        disconnected: {
            reconnect: 'Ricollega',
            reconnectHint:
                'Scelga lo stesso account WhatsApp Business e lo stesso numero nella finestra di Meta. Le risposte in attesa vengono inviate e le campagne in pausa riprendono da dove si erano fermate.',
            reconnectManaged: 'Ricollega',
            reconnectManagedHint:
                'Messora ha collegato questo numero per Lei; la finestra di Meta non si apre. Le risposte in attesa vengono inviate e le campagne in pausa riprendono da dove si erano fermate.',
            reconnectOwnHint:
                'Inserisca un nuovo token di accesso. Le risposte in attesa vengono inviate e le campagne in pausa riprendono da dove si erano fermate.',
            since: 'Dal {when} non viene inviato nulla. Le risposte della posta in arrivo attendono e le campagne sono in pausa.',
            reasons: {
                partner_removed:
                    'Il collegamento è stato rimosso nell’app WhatsApp Business o in Business Manager.',
                app_uninstalled:
                    'L’app di Messora è stata rimossa dall’account WhatsApp Business.',
                offboarded:
                    'WhatsApp ha interrotto il collegamento di questo numero. Può succedere se l’app WhatsApp Business non viene aperta per molto tempo o passa a un altro telefono.',
                token_lost: 'Meta non accetta più l’accesso dell’account.',
            },
        },
        noAppSecret: 'Nessun segreto dell’app',
        wabaId: 'ID WABA',
        appId: 'ID app',
        lastSynced: 'Ultima sincronizzazione',
        connected: 'Collegato',
        sync: 'Sincronizza',
        synced: 'Sincronizzati {numbers} numeri e {templates} modelli.',
        enable: 'Attiva',
        disable: 'Disattiva',
        lastErrorHint:
            'Finché la connessione non torna a funzionare, gli invii falliscono subito.',
        viewTemplates: 'Vedi modelli',
    },
    connect: {
        open: 'Collega account',
        title: 'Collega un account WhatsApp Business',
        description:
            'Usi un token permanente di un utente di sistema con le autorizzazioni whatsapp_business_messaging e whatsapp_business_management. Messora lo verifica con Meta prima di salvare.',
        name: 'Nome',
        namePlaceholder: 'Brand principale',
        wabaId: 'ID account WhatsApp Business',
        digitsOnly: 'Solo cifre',
        wabaIdHint: 'Solo cifre, da Meta Business Suite → Account WhatsApp.',
        accessToken: 'Token di accesso',
        accessTokenHint:
            'Memorizzato in forma crittografata; non viene più mostrato.',
        appId: 'ID app',
        appIdHint: 'La Sua app Meta: Impostazioni app → Di base.',
        appSecret: 'Segreto dell’app',
        appSecretHint:
            'Nella stessa pagina dell’ID app. Verifica la firma di ogni webhook inviato dalla Sua app; memorizzato in forma crittografata, non viene più mostrato.',
        submit: 'Collega',
        done: 'Account collegato. Numeri e modelli sono stati importati.',
    },
    edit: {
        open: 'Modifica / sostituisci token',
        title: 'Modifica {name}',
        description:
            'Lasci vuoto un segreto per mantenere quello attuale. Un nuovo token viene prima verificato con Meta.',
        nameHint: 'Questo nome appare solo in Messora.',
        name: 'Nome',
        accessToken: 'Nuovo token di accesso',
        accessTokenHint:
            'Prima verificato con Meta (validità, autorizzazioni, scadenza). Un token funzionante riattiva subito l’account.',
        appIdHint:
            'Con ID app e segreto, Messora può leggere la scadenza del token e trasformare i token utente di breve durata in token da 60 giorni.',
        appSecret: 'Nuovo segreto dell’app',
        secretConfigured: 'Un segreto dell’app è configurato.',
        noSecret:
            'Nessun segreto dell’app: i webhook vengono rifiutati finché non ne aggiunge uno.',
        disabled: 'Account disattivato.',
        enabled: 'Account attivato.',
        credentialsUpdated: 'Credenziali aggiornate.',
        updated: 'Account aggiornato.',
    },
    token: {
        permanent: 'Token permanente',
        until: 'Valido fino al {date}',
        expired: 'Token scaduto',
        unknown: 'Token non verificato',
        systemUser: 'Token utente di sistema',
        type: 'Token {type}',
        checkedAt: 'Verificato {date}',
        neverChecked: 'Mai verificato',
        check: 'Verifica connessione',
        checkOk: 'La connessione funziona.',
        checkFailed: 'Meta ha rifiutato il token; controlli l’account.',
        replace: 'Sostituisci token',
        code: 'Codice {code}',
        metaSays: 'Messaggio di Meta: {text}',
        problemHint:
            'Da questo account non si può inviare nulla finché la connessione non viene rinnovata. I messaggi in coda falliscono per questo motivo.',
    },
    guide: {
        title: 'Ottenga un token che non scade mai',
        why: 'I token copiati dalla dashboard dell’app o da Graph Explorer scadono in poche ore o giorni, e l’account smette di inviare. Un token utente di sistema non scade.',
        step1: 'Apra Impostazioni del business di Meta → Utenti → Utenti di sistema e aggiunga un utente di sistema con ruolo Admin.',
        step2: 'Assegni le risorse: il Suo account WhatsApp (Controllo completo) e la Sua app Meta.',
        step3: 'Clicchi su "Genera nuovo token", scelga la Sua app e imposti la scadenza del token su "Mai".',
        step4: 'Selezioni le autorizzazioni whatsapp_business_messaging e whatsapp_business_management.',
        step5: 'Copi il token e lo incolli qui. Messora lo verifica con Meta prima di salvare.',
        open: 'Apri Utenti di sistema nelle Impostazioni del business',
    },
    disconnect: {
        open: 'Scollega',
        title: 'Scollegare {name}?',
        blockedTitle: 'Questo account non può essere rimosso',
        description:
            'I suoi numeri e modelli vengono rimossi da Messora. Gli account con uno storico di messaggi non possono essere rimossi; li disattivi.',
        blockedDescription:
            '{reason} Le conversazioni e lo storico delle consegne fanno riferimento ai suoi numeri, quindi rimane; un account disattivato non invia nulla e può essere riattivato in seguito.',
        disableInstead: 'Disattiva',
        confirm: 'Scollega',
        done: 'Account scollegato.',
    },
    phoneApp: {
        title: 'Numeri usati anche sul telefono',
        description:
            'Questi numeri sono aperti anche nell’app WhatsApp Business del telefono. I messaggi scritti da entrambe le parti compaiono sul telefono e nella posta in arrivo.',
        limit: 'Vengono inviati al massimo {mps} messaggi al secondo. Questo limite è fissato da Meta.',
        contacts: 'Rubrica del telefono',
        history: 'Cronologia delle chat',
        counts: '{messages} messaggi e {contacts} nuovi contatti trasferiti.',
        contactStates: {
            pending: 'non ancora accettata da Meta, si riprova automaticamente',
            requested:
                'richiesta; i contatti che arrivano compaiono in Contatti',
            transferred_earlier:
                'già richiesta in precedenza, non viene richiesta di nuovo',
            requested_elsewhere:
                'richiesta tramite un’altra connessione, non arriva in Messora',
            failed: 'non trasferita, il tempo è scaduto',
        },
        historyStates: {
            pending: 'non ancora accettata da Meta, si riprova automaticamente',
            waiting: 'in attesa che Meta la invii dal telefono',
            nothing: 'dal telefono non è arrivato nulla',
            running: 'trasferimento in corso, {progress}%',
            done: 'trasferita',
            declined: 'non condivisa sul telefono',
            transferred_earlier:
                'già richiesta in precedenza, non viene richiesta di nuovo',
            requested_elsewhere:
                'richiesta tramite un’altra connessione, non arriva in Messora',
            failed: 'non trasferita, il tempo è scaduto',
        },
        historyHints: {
            running:
                'Meta consiglia di tenere aperta l’app sul telefono durante il trasferimento.',
            nothing:
                'Finora non sono arrivate chat precedenti. Se sul telefono non ce ne sono, Meta non invia nulla. Se arrivano più tardi, compaiono qui.',
            declined:
                'Se vuole condividerla, scolleghi nell’app del telefono e colleghi di nuovo il numero; la cronologia viene allora richiesta ancora una volta.',
            failed: 'Le chat precedenti non sono arrivate. I nuovi messaggi e ciò che scrive sul telefono continuano ad arrivare.',
        },
        help: {
            title: 'Cosa sapere se usa anche il telefono',
            devices:
                'Durante il collegamento Meta scollega i computer e i tablet collegati al telefono; poi li colleghi di nuovo dal telefono. WhatsApp per Windows e Wear OS non sono supportati.',
            open: 'Se l’app sul telefono non viene usata per circa 14 giorni, Meta può chiudere la connessione.',
            notSynced:
                'Le chat di gruppo e le chiamate vocali e video restano solo sul telefono.',
            turnedOff:
                'Nelle chat individuali vengono disattivati i messaggi effimeri, la visualizzazione singola e la posizione in tempo reale. Le liste broadcast non si possono usare; quelle esistenti si possono solo leggere.',
            media: 'Foto e file arrivano solo per gli ultimi 14 giorni prima del collegamento. Apra quelli più vecchi in WhatsApp sul telefono.',
            disconnect:
                'Per rimuovere la connessione, apra Impostazioni → Account → Business Platform nell’app del telefono e la scolleghi.',
            gap: 'La cronologia delle chat viene trasferita una sola volta. Se scollega il numero e lo ricollega, i messaggi inviati e ricevuti sul telefono nel frattempo non vengono importati in Messora; li trova in WhatsApp sul telefono.',
        },
    },
    capacity: {
        title: 'Capacità di invio per numero',
        description:
            'Numeri con campagne in invio o in attesa: la velocità attuale rispetto al massimo di Meta, la quota lasciata alle campagne e il limite di messaggi.',
        line: '{rate} di {ceiling} msg/s · alle campagne {capacity}',
        limit: 'Limite di messaggi {used}/{limit} in 24 h',
        noLimit: 'Nessun limite di messaggi',
    },
    numbers: {
        title: 'Numeri di telefono',
        description:
            'Il numero predefinito invia ogni volta che una richiesta o una campagna non indica un mittente.',
        empty: 'Ancora nessun numero. Vengono importati quando un account viene collegato o sincronizzato.',
        number: 'Numero',
        verifiedName: 'Nome verificato',
        account: 'Account',
        quality: 'Qualità',
        messagingLimit: 'Limite di messaggi',
        throughput: 'Velocità: {level}',
        throughputs: { STANDARD: 'standard', HIGH: 'alta' },
        perDay: '{count} persona in 24 ore|{count} persone in 24 ore',
        unlimited: 'Illimitato',
        limitAssumed:
            'Meta non ha ancora comunicato il limite di messaggi. Fino ad allora le campagne raggiungono al massimo {count} persone al giorno.',
        throughputMps: 'Velocità',
        coexistence: 'Anche sul telefono',
        capWarning:
            'Questo numero è usato anche nell’app WhatsApp Business, quindi Meta consente al massimo {mps} messaggi al secondo. Le campagne grandi richiedono più tempo.',
        perSecond: '{mps} msg/s',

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
        signalsChecked: 'Verificato con Meta {when}',
        default: 'Predefinito',
        setDefault: 'Imposta come predefinito',
        defaultChanged: 'Numero predefinito modificato.',
        notificationMode: 'Modalità notifiche',
        notificationOnly: 'Solo notifiche',
        notificationOffLabel: 'Posta in arrivo',
        notificationOn: 'La modalità notifiche è attiva.',
        notificationOff:
            'La modalità notifiche è disattivata; la posta in arrivo mostra di nuovo questo numero.',
        notificationConfirmTitle: 'Usare {number} solo per le notifiche?',
        notificationConfirmBody:
            'Le sue conversazioni escono dalla posta in arrivo e l’IA, le automazioni e le risposte automatiche smettono di rispondere su questo numero. Le risposte vengono comunque salvate e arrivano ai Suoi webhook (reply.received); una parola di stop come STOP o İPTAL disiscrive il destinatario.',
        notificationConfirm: 'Attiva',
        qualities: {
            unknown: 'Sconosciuta',
            high: 'Alta',
            medium: 'Media',
            low: 'Bassa',
        },
    },
    webhook: {
        title: 'Configurazione webhook',
        description:
            'Inserisca questi valori nella dashboard dell’app Meta in WhatsApp → Configurazione. L’URL di callback deve essere raggiungibile tramite HTTPS pubblico.',
        signatureOff: 'La verifica della firma è disattivata',
        signatureOffHint:
            'Nessun account ha un segreto dell’app, quindi ogni webhook di Meta viene rifiutato: nessun messaggio in arrivo e nessun aggiornamento di consegna. Aggiunga il segreto dell’app a un account (Modifica / sostituisci token).',
        callbackUrl: 'URL di callback',
        verifyToken: 'Token di verifica',
        copyCallbackUrl: 'Copia URL di callback',
        copyVerifyToken: 'Copia token di verifica',
        copied: '{label} copiato',
        copyFailed: 'La copia non è consentita qui; selezioni il testo.',
        fields: 'Si iscriva a questi campi',
    },
    meta: {
        tab: 'WhatsApp / Meta',
        title: 'Connessione WhatsApp / Meta',
        unavailable: {
            title: 'Al momento non è possibile creare nuove connessioni',
            body: 'I Suoi numeri collegati continuano a funzionare. Per collegarne uno nuovo scriva al nostro supporto.',
            support: 'Contatti il supporto',
        },
        description:
            'Colleghi l’app Meta della Sua azienda. Messora usa solo le Sue credenziali: i webhook di Meta arrivano al Suo indirizzo e vengono verificati con il Suo segreto dell’app.',
        method: {
            title: 'Metodo di connessione',
            ownApp: 'La Sua app Meta',
            ownAppHint:
                'Crei un’app Meta, aggiunga WhatsApp e inserisca qui ID app, segreto dell’app e un token utente di sistema. Controllo completo; disponibile ora.',
            techProvider: 'Messora Tech Provider',
            soon: 'Prossimamente',
            techProviderHint:
                'Si colleghi a Meta in pochi clic, senza creare un’app. Disponibile quando Meta approverà Messora come Tech Provider.',
            techProviderHintOn:
                'Si colleghi a Meta in pochi clic tramite l’app Meta di Messora, senza creare un’app.',
        },
        steps: {
            title: 'Colleghi la Sua app Meta',
            description: 'Segua i passaggi nell’ordine.',
            app: {
                title: 'Crei un’app Meta',
                body: 'In Meta for Developers → Le mie app → Crea app, scelga il tipo Business e aggiunga il prodotto WhatsApp. In Impostazioni app → Di base trova l’ID app e il segreto dell’app.',
                link: 'Apri Meta for Developers',
            },
            token: {
                title: 'Crei un token utente di sistema',
                body: 'In Impostazioni del business → Utenti di sistema aggiunga un utente di sistema admin, gli assegni la Sua app e il Suo account WhatsApp e generi un token che non scade mai con whatsapp_business_messaging e whatsapp_business_management.',
            },
            account: {
                title: 'Inserisca le credenziali',
                body: 'ID app, segreto dell’app, token utente di sistema e ID del Suo account WhatsApp Business. Messora li verifica con Meta prima di salvare; i segreti vengono memorizzati in forma crittografata e non vengono più mostrati.',
                connect: 'Collega account',
                another: 'Collega un altro account',
                manage: 'Sostituisca le credenziali e gestisca i numeri in Canali.',
            },
            webhook: {
                title: 'Imposti il webhook nella Sua app',
                body: 'Nella Sua app apra WhatsApp → Configurazione → Webhook → Modifica, incolli l’URL di callback e il token di verifica qui sotto e clicchi su "Verifica e salva". Poi si iscriva a questi campi:',
            },
            test: {
                title: 'Verifichi la connessione',
                body: 'Messora verifica il token, i numeri e l’iscrizione ai webhook della Sua app sull’account WhatsApp (e la crea se manca), poi mostra se i webhook arrivano.',
            },
        },
        hostUrl: 'Indirizzo alternativo',
        hostUrlHint:
            'Anche l’indirizzo del Suo spazio di lavoro accetta gli stessi webhook, per le configurazioni esistenti. Preferisca l’URL di callback sopra: non cambia con il Suo dominio.',
        rotate: {
            open: 'Nuovo indirizzo',
            title: 'Creare un nuovo indirizzo webhook?',
            description:
                'Lo usi se l’indirizzo è stato divulgato. Inserisca il nuovo URL di callback nella Sua app Meta; quello vecchio continua a funzionare per il periodo scelto.',
            grace: 'Il vecchio indirizzo continua a funzionare',
            graceNone: 'Si ferma subito',
            graceDay: 'per 24 ore',
            grace3: 'per 3 giorni',
            graceWeek: 'per 7 giorni',
            confirm: 'Crea nuovo indirizzo',
            done: 'Nuovo indirizzo webhook creato. Lo inserisca nella Sua app Meta.',
            previousUntil:
                'L’indirizzo precedente funziona ancora fino al {date}.',
        },
        verify: {
            open: 'Nuovo token di verifica',
            title: 'Sostituire il token di verifica?',
            description:
                'Meta lo richiede solo quando viene verificato l’URL di callback. Il vecchio token smette subito di funzionare; inserisca quello nuovo alla prossima verifica.',
            confirm: 'Sostituisci',
            done: 'Token di verifica sostituito.',
        },
        health: {
            title: 'Stato della connessione',
            description: 'Cosa vede Messora dei webhook inviati dalla Sua app.',
            lastWebhook: 'Ultimo webhook',
            never: 'Ancora nessuno',
            signatureFailures: 'Firme rifiutate',
            lastAt: 'ultimo {date}',
            mismatches: 'Eventi per account non collegati',
            noSecret:
                'Nessun account ha ancora un segreto dell’app, quindi ogni webhook di Meta viene rifiutato.',
            signatureHint:
                'Webhook recenti avevano una firma errata. Verifichi che il segreto dell’app appartenga all’app il cui webhook punta qui.',
            mismatchHint:
                'La Sua app ha inviato eventi per l’account WhatsApp {waba}, che non è collegato qui; sono stati scartati. Colleghi quell’account o annulli l’iscrizione nella Sua app.',
            tokens: 'Token di accesso',
        },
        test: {
            button: 'Verifica connessione',
            ok: 'La connessione funziona.',
            failed: 'Il test ha rilevato un problema.',
            none: 'Colleghi prima un account; il test viene eseguito per ogni account.',
            keys: {
                app_secret: 'Credenziali dell’app',
                token: 'Token di accesso',
                phone_numbers: 'Numeri di telefono',
                subscription: 'Iscrizione ai webhook',
                webhook_target: 'Indirizzo del webhook',
                webhook: 'Webhook ricevuti',
                inbound: 'Messaggi dei clienti',
            },
            codes: {
                app_secret_missing:
                    'Nessun segreto dell’app memorizzato, quindi i webhook di questo account vengono rifiutati. Lo aggiunga con Modifica / sostituisci token.',
                app_id_missing:
                    'Nessun ID app memorizzato; il token non può essere verificato con la Sua app e non è possibile creare modelli multimediali.',
                app_ok: 'ID app e segreto dell’app sono memorizzati.',
                token_invalid: 'Meta ha rifiutato il token: {detail}',
                token_unchecked:
                    'Meta non ha comunicato la scadenza del token. Verifichi che ID app e segreto dell’app appartengano alla stessa app, oppure usi un token utente di sistema.',
                token_other_app:
                    'Il token appartiene all’app {token_app}, non all’ID app {app_id}. Usi un token utente di sistema della stessa app.',
                token_expires:
                    'Il token scade il {expires_at}. Lo sostituisca con un token utente di sistema che non scade mai.',
                token_ok: 'Valido e senza scadenza.',
                numbers_error:
                    'Meta ha rifiutato di elencare i numeri: {detail}',
                numbers_none:
                    'L’account WhatsApp non ha ancora un numero; ne aggiunga uno in WhatsApp Manager.',
                numbers_ok: 'Numeri trovati: {count}.',
                subscription_error:
                    'Non è stato possibile leggere o creare l’iscrizione ai webhook: {detail}',
                subscribed_now:
                    'La Sua app non era iscritta ai webhook dell’account; Messora l’ha iscritta ora.',
                subscribed: 'La Sua app è iscritta ai webhook dell’account.',
                not_subscribed:
                    'La Sua app non è ancora iscritta ai webhook dell’account.',
                webhook_none:
                    'Non è ancora arrivato alcun webhook. Verifichi URL di callback, token di verifica e campi sottoscritti nella Sua app; il primo evento arriva con il prossimo messaggio o stato.',
                webhook_unknown:
                    'Non è stato possibile leggere lo stato dei webhook.',
                webhook_signature:
                    'I webhook arrivano, ma l’ultimo ({at}) aveva una firma errata. Verifichi il segreto dell’app.',
                webhook_ok: 'L’ultimo webhook è arrivato {at}.',
                target_ok:
                    'Meta invia i webhook dei messaggi dei numeri a Messora.',
                target_waba_elsewhere:
                    'L’account WhatsApp invia i webhook dei messaggi della tua app a {url} (un URL di callback alternativo), non a Messora. Rimuovi il reindirizzamento o puntalo all’URL di callback di Messora.',
                target_number_elsewhere:
                    'Meta invia i webhook dei messaggi di {number} a {url} (l’URL di callback alternativo del numero), non a Messora. Rimuovi il reindirizzamento o puntalo all’URL di callback di Messora.',
                target_app_elsewhere:
                    'L’URL di callback della tua app è {url}, non quello di Messora. Inserisci l’URL di callback di Messora nell’app (WhatsApp → Configurazione).',
                target_unchecked:
                    'Meta non ha indicato dove invia i webhook dei numeri ({detail}); controllo saltato.',
                target_unreported:
                    'Meta non ha indicato dove invia i webhook dei numeri; controllo saltato.',
                inbound_none:
                    'Meta segnala i tuoi messaggi da {number} come consegnati, ma non è mai arrivato un messaggio di un cliente (controllati {days} giorni). Se i clienti scrivono a questo numero, Meta potrebbe inoltrare i loro messaggi a un’altra azienda o app: apri le Impostazioni aziendali di Meta → Account → Account WhatsApp → l’account → il numero → «Conversation routing» e scegli la tua app Messora.',
                inbound_silent:
                    'Meta segnala i tuoi messaggi da {number} come consegnati, ma da {days} giorni non arriva un messaggio di un cliente (l’ultimo {at}). Se i clienti scrivono a questo numero, Meta potrebbe inoltrare i loro messaggi a un’altra azienda o app: apri le Impostazioni aziendali di Meta → Account → Account WhatsApp → l’account → il numero → «Conversation routing» e scegli la tua app Messora.',
                inbound_ok: 'I messaggi dei clienti arrivano; l’ultimo {at}.',
                inbound_quiet:
                    'Troppo pochi messaggi negli ultimi {days} giorni per capire se i messaggi dei clienti arrivano.',
                inbound_unknown:
                    'Non è stato possibile leggere i messaggi recenti dei numeri; controllo saltato.',
            },
        },
        explain: {
            where: 'Dove correggere',
            details: 'Dettagli',
            code: 'Codice Meta',
            raw: 'Testo originale di Meta',
            trace: 'ID di traccia (per l’assistenza)',
        },
        tp: {
            numberTitle:
                'Questo numero è già usato in WhatsApp su un telefono?',
            numberBody:
                'Prima di collegarlo deve eliminare l’account nell’app. Il numero lì non funziona più e WhatsApp cancella le chat e il loro backup. Esporti prima le chat che le servono oppure usi un secondo numero: va bene qualsiasi linea che riceva SMS o chiamate, anche fissa.',
            more: 'Costi, autorizzazioni e PIN',
            connectAnother: 'Collega un altro numero',
            askSupport: 'Scriva alla nostra assistenza',
            successNumber:
                'I messaggi inviati a {phone} arrivano ora nella Sua posta in arrivo.',
            paymentMethodLink: 'Apri WhatsApp Manager',
            title: 'Collega con Meta',
            description:
                'Colleghi il Suo numero WhatsApp nella finestra di Meta: acceda con Facebook, scelga azienda e numero e inserisca il codice ricevuto.',
            permissionsTitle: 'Cosa concede a Messora',
            scopes: {
                whatsapp_business_management:
                    'gestire l’account WhatsApp Business scelto: numeri, modelli, impostazioni e webhook',
                whatsapp_business_messaging:
                    'inviare e ricevere messaggi sui suoi numeri',
                business_management:
                    'leggere il portfolio business scelto nella finestra, limitatamente alle risorse condivise',
            },
            revoke: 'Può revocare l’accesso di Messora in qualsiasi momento: qui con Scollega, oppure in Impostazioni del business di Meta → Integrazioni.',
            billingTitle: 'Meta Le fattura i messaggi',
            billingHint:
                'I costi di conversazioni e messaggi WhatsApp sono addebitati da Meta al Suo account WhatsApp Business, non da Messora, anche quando si connette tramite Messora. Nella finestra di Meta o subito dopo, aggiunga il Suo metodo di pagamento in WhatsApp Manager (Aggiungi metodo di pagamento): senza, Meta non consegna i messaggi a pagamento come i modelli di marketing e di servizio.',
            pinTitle: 'PIN di verifica in due passaggi',
            pinHint:
                'Meta registra il numero con un PIN di 6 cifre. Se il numero ne ha già uno, lo inserisca.',
            pinAuto:
                'Lasci che Messora ne scelga uno (mostrato una sola volta)',
            pinOwn: 'Usa il mio PIN',
            pinLabel: 'PIN di 6 cifre',
            pinInvalid: 'Il PIN è di 6 cifre.',
            pinShown:
                'Il PIN del Suo numero. Servirà se un giorno sposterà il numero altrove e viene mostrato solo ora: lo annoti.',
            pinCopy: 'Copia PIN',
            pinCopied: 'PIN copiato',
            connect: 'Collega con Meta',
            sdkLoading: 'Caricamento della finestra di Meta…',
            sdkFailed:
                'Impossibile caricare la finestra di Meta. Verifichi che il browser non blocchi facebook.com e riprovi.',
            popupOpen: 'Completi i passaggi nella finestra di Meta…',
            cancelledByUser:
                'La finestra di Meta è stata chiusa e non è stato collegato nulla. Può riprovare in qualsiasi momento. Ha bisogno di aiuto?',
            noNumber: 'Nella finestra di Meta non è stato scelto alcun numero.',
            metaError: 'Meta ha segnalato un errore: {message}',
            coexistence:
                'I numeri che restano sull’app WhatsApp Business (coesistenza) non sono ancora supportati; scelga un numero per la Cloud API.',
            kindTitle: 'Come verrà usato il numero?',
            kindCloud: 'Solo in Messora',
            kindCloudHint:
                'Un numero nuovo o uno che toglie da WhatsApp sul telefono.',
            kindApp: 'Sul telefono e in Messora',
            kindAppHint:
                'Il numero resta nell’app WhatsApp Business del telefono.',
            app: {
                once: 'I contatti e le chat degli ultimi 6 mesi vengono trasferiti a Messora una sola volta. Tenga aperta l’app WhatsApp Business sul telefono fino alla fine del trasferimento.',
                speed: 'Questo numero invia al massimo 20 messaggi al secondo. Il limite è stabilito da Meta.',
                devices:
                    'I computer e i tablet collegati vengono disconnessi da WhatsApp; potrà ricollegarli dal telefono.',
                controller:
                    'La Sua azienda è titolare del trattamento dei contatti e delle chat. Messora li tratta per Suo conto, come responsabile del trattamento.',
                dpa: 'Accordo sul trattamento dei dati',
                confirm:
                    'Ho informato i miei clienti e ho una base giuridica per trasferire i miei contatti e la cronologia delle chat degli ultimi 6 mesi',
                confirmFirst:
                    'Il numero di questo account è usato anche sul telefono. Per ricollegarlo, scelga prima «Sul telefono e in Messora» qui sopra e spunti la conferma.',
                chooseFirst:
                    'Nella finestra di Meta è stato scelto un numero dell’app WhatsApp Business. Non è stato collegato nulla. Per collegarlo, scelga «Sul telefono e in Messora» qui sopra e riprovi.',
                region: 'Meta non consente ancora di collegare i numeri di questo Paese lasciandoli nell’app WhatsApp Business. Può usare il numero solo in Messora.',
                update: 'L’app WhatsApp Business sul telefono non è aggiornata. La aggiorni e riprovi.',
                disconnect:
                    'Questo numero resta nell’app WhatsApp Business del telefono. Il collegamento presso Meta si rimuove da lì: apra Impostazioni → Account → Business Platform e scolleghi.',
                elsewhereHint:
                    'Per trasferirlo, rimuova il vecchio collegamento nell’app del telefono (Impostazioni → Account → Business Platform), poi ricolleghi il numero qui.',
                reconnectOnly:
                    'Al momento non si può collegare un nuovo numero che resta sul telefono. Con questa scelta può solo ricollegare un numero già collegato così, dal suo account qui sotto.',
                leftConfirm:
                    'Questo numero non è più usato nell’app WhatsApp Business',
                cancelTitle: 'Annullare il collegamento?',
                cancelBody:
                    'I dati del telefono sono già stati richiesti per Messora, e Meta accetta questa richiesta una sola volta. Se annulla ora, i dati in arrivo possono andare persi e non potranno essere richiesti di nuovo per questo numero. Per completare il collegamento, non annulli: riprovi o colleghi di nuovo il numero.',
                syncTitle: 'Trasferimento dal telefono',
                contacts: 'Contatti',
                history: 'Cronologia delle chat',
                states: {
                    pending:
                        'non ancora accettato da Meta, nuovo tentativo automatico',
                    requested: 'richiesto, in arrivo dal telefono',
                    transferred_earlier:
                        'già richiesto, non viene richiesto di nuovo; potrebbe essere ancora in arrivo',
                    requested_elsewhere:
                        'secondo Meta è già stato richiesto tramite un altro collegamento; non arriverà in Messora',
                    failed: 'non trasferito, il tempo è scaduto',
                },
            },
            running: 'Collegamento in corso…',
            steps: {
                exchange: 'Verifica di quanto concesso da Meta',
                claim: 'Riserva dell’account per questo spazio di lavoro',
                subscribe: 'Ricezione dei webhook dell’account',
                register: 'Registrazione del numero',
                sync_contacts: 'Richiesta dei contatti al telefono',
                sync_history:
                    'Richiesta della cronologia delle chat al telefono',
                finish: 'Attivazione dell’account',
            },
            success: '{name} è collegato.',
            paymentMethod:
                'Per inviare modelli di messaggio, aggiunga il Suo metodo di pagamento in WhatsApp Manager; questi costi sono fatturati da Meta, non da Messora.',
            failed: 'Il collegamento si è fermato a "{step}".',
            retry: 'Riprova',
            retryWithMeta: 'Collega di nuovo con Meta',
            cancel: 'Abbandona',
            cancelled: 'Il collegamento incompleto è stato abbandonato.',
            unfinished: 'Collegamenti incompleti',
            accountsTitle: 'Account collegati tramite l’app Meta di Messora',
            disconnect: 'Scollega',
            disconnectTitle: 'Scollegare {name} da Messora?',
            disconnectBody:
                'L’app di Messora smette di ricevere gli eventi di questo account e da esso non viene più inviato nulla. Conversazioni e storico restano. Può ricollegarlo con Meta.',
            disconnected: 'Scollegato dall’app Meta di Messora.',
            errors: {
                code_required:
                    'Il codice della finestra di Meta è stato usato o è scaduto (dura cinque minuti). Colleghi di nuovo con Meta.',
                code_invalid:
                    'Meta non ha accettato il codice della sua finestra. Colleghi di nuovo con Meta.',
                token_check_failed:
                    'Meta non ha potuto confermare quanto concesso. Riprovi tra un momento.',
                token_invalid:
                    'Secondo Meta l’accesso concesso non è più valido. Colleghi di nuovo con Meta.',
                token_other_app: 'L’accesso appartiene a un’altra app Meta.',
                waba_not_granted:
                    'La finestra di Meta non ha condiviso questo account WhatsApp Business con Messora. Ricolleghi e lo selezioni.',
                phone_not_in_waba:
                    'Il numero non appartiene all’account WhatsApp Business scelto.',
                phone_ambiguous:
                    'L’account WhatsApp Business scelto ha più numeri e Meta non indica quale è stato scelto. Si ricolleghi con Meta e crei un nuovo account per questo numero, oppure ne scelga uno con un solo numero.',
                reconnect_other_number:
                    'Nella finestra di Meta è stato scelto un numero che non appartiene a questo account. Non è stato modificato nulla. Si ricolleghi e scelga il numero scollegato.',
                coexistence_required:
                    'Questo numero è usato nell’app WhatsApp Business di un telefono. Non è stato modificato nulla. Lo ricolleghi con «Sul telefono e in Messora» qui sopra.',
                coexistence_disabled:
                    'In questo spazio di lavoro non si possono ancora collegare nuovi numeri che restano sul telefono. Nella finestra di Meta scelga il numero già collegato in precedenza.',
                system_token_invalid:
                    'L’accesso di Messora a Meta al momento non funziona. Scriva al nostro team di assistenza.',
                system_token_no_access:
                    'Messora non ha accesso a questo account WhatsApp Business. Scriva al nostro team di assistenza.',
                takeover_unconfirmed:
                    'Il numero è nell’app WhatsApp Business su un telefono e non è stato toccato. Se deve uscire dall’app, scriva al nostro team di assistenza.',
                left_app_unconfirmed:
                    'Questo numero era collegato insieme all’app del telefono e Meta non indica se è ancora lì. Se non vi è più usato, lo confermi e riprovi.',
                number_check_failed:
                    'Meta non ha indicato se il numero è usato nell’app di un telefono, quindi non è stato toccato. Riprovi tra qualche minuto.',
                number_limit:
                    'Il Suo piano non consente altri numeri. Passi a un piano superiore o scolleghi un numero che non usa più.',
                waba_in_use:
                    'Questo account WhatsApp Business è collegato a un altro spazio di lavoro Messora.',
                waba_connected_own_app:
                    'Questo account WhatsApp Business è collegato con la Sua app Meta. Disattivi quell’account in Canali (lo storico viene conservato), poi riprovi.',
                subscribe_failed:
                    'L’app di Messora non è riuscita a iscriversi ai webhook dell’account. Riprovi.',
                register_failed:
                    'Meta non ha registrato il numero. Se ha già un PIN di verifica in due passaggi, inserisca quel PIN e riprovi.',
                finish_failed:
                    'Impossibile leggere l’account da Meta. Riprovi.',
                number_in_use:
                    'Questo numero appartiene a un altro account collegato.',
                internal:
                    'Messora non è riuscita a completare questo passaggio. Riprovi.',
            },
        },
    },
};
export default channels;
