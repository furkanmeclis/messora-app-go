import type { Messages } from '../en';

const autoReplies: Messages['autoReplies'] = {
    notice: {
        title: 'Il riconoscimento può sbagliare',
        text: 'WhatsApp non dice che un messaggio è stato inviato automaticamente; Messora lo deduce da alcuni segnali. Un vero messaggio di un cliente può essere scambiato per automatico e uno automatico può sfuggire. Il team può correggere ogni etichetta nella chat con un clic.',
    },
    scope: {
        label: 'Impostazioni per',
        all: 'Tutti i numeri',
        own: 'impostazioni proprie',
        shared: 'Questo numero usa le impostazioni comuni. Se modifichi e salvi qualcosa qui, avrà impostazioni proprie.',
        overridden:
            'Questo numero ha impostazioni proprie; le modifiche a quelle comuni non lo riguardano.',
        reset: 'Usa le impostazioni comuni',
        resetConfirm:
            'Le impostazioni proprie di questo numero vengono eliminate e valgono quelle comuni.',
        resetDone: 'Il numero ora usa le impostazioni comuni',
    },
    title: 'Riconoscimento delle risposte automatiche',
    description:
        'Per i messaggi di benvenuto e di assenza che l’app WhatsApp Business dei clienti invia da sola.',
    saved: 'Impostazioni delle risposte automatiche salvate',
    mode: {
        label: 'Cosa fare',
        off: {
            title: 'Disattivato',
            hint: 'Nessun messaggio viene etichettato.',
        },
        onlyLabel: {
            title: 'Solo etichettare',
            hint: 'La chat mostra l’etichetta “Risposta automatica” e il cliente non risulta in attesa; non cambia altro.',
        },
        apply: {
            title: 'Etichettare e applicare gli effetti',
            hint: 'Si applicano anche gli effetti scelti sotto.',
        },
    },
    detection: {
        title: 'Segnali',
        hint: 'Le risposte a pulsanti ed elenchi, le reazioni, i media e le disiscrizioni non contano mai come automatici.',
    },
    signals: {
        timing: {
            title: 'Risposta immediata',
            hint: 'La risposta è arrivata questi secondi dopo la consegna del nostro messaggio.',
        },
        phrase: {
            title: 'Frase tipica',
            hint: 'Il messaggio contiene una frase dell’elenco qui sotto.',
        },
        repeated: {
            title: 'Di nuovo lo stesso testo',
            hint: 'La stessa persona ha già inviato lo stesso testo (almeno 20 caratteri).',
        },
        not_read: {
            title: 'Il nostro messaggio non era ancora letto',
            hint: 'La risposta è arrivata entro due minuti, prima che il nostro messaggio fosse letto. Appare così anche per chi ha disattivato le conferme di lettura.',
        },
        from: 'Da (s)',
        to: 'A (s)',
    },
    sensitivity: {
        title: 'Quanti segnali devono coincidere',
        hint: 'Un numero basso trova più messaggi automatici ma può etichettare anche clienti reali. Consigliato: 2.',
        one: 'Con un solo segnale è probabile che vengano etichettati messaggi reali di clienti.',
    },
    phrases: {
        title: 'Frasi',
        hint: 'Scrivi testo semplice. Maiuscole, accenti e punteggiatura non contano e l’ultima parola può continuare.',
        add: 'Nuova frase',
        addButton: 'Aggiungi',
        exists: 'Questa frase è già nell’elenco.',
        short: 'Scrivi almeno 3 lettere o cifre.',
        own: 'Le tue frasi',
        remove: 'Rimuovi «{phrase}»',
        removed: 'Rimosse: {count}',
        restore: 'Ripristina',
    },
    effects: {
        title: 'Effetti',
        hint: 'Il prossimo messaggio reale della persona conta sempre normalmente.',
        unread: {
            title: 'Non conta come non letto',
            hint: 'Non compare nemmeno tra chi attende una risposta.',
        },
        notifications: {
            title: 'Nessuna notifica',
            hint: 'Nessuno del team riceve una notifica.',
        },
        campaign: {
            title: 'Non è una risposta alla campagna',
            hint: 'I risultati della campagna li mostrano a parte.',
        },
        automation: {
            title: 'L’assistente Ora e le automazioni non rispondono',
            hint: 'Il messaggio non avvia alcuna automazione.',
        },
        tag: {
            title: 'Aggiungi un tag al contatto',
            hint: 'Scegli un tag o scrivine uno nuovo. Serve solo per informazione e filtri; non blocca alcun invio.',
            noAccess: 'Per vedere i tag serve l’accesso ai contatti.',
        },
    },
    ai: {
        title: 'Chiedi a Ora in caso di dubbio',
        enabled: 'Fai valutare a Ora i messaggi dubbi',
        notice: 'Ogni domanda consuma crediti Ora e gli ultimi messaggi della conversazione vanno al tuo fornitore di IA. Si chiede solo dei messaggi con alcuni segnali, ma non abbastanza. Se Ora è incerta, non risponde o manca il credito, il messaggio conta come reale.',
        limit: 'Limite mensile (messaggi)',
        used: '{count} messaggio valutato questo mese.|{count} messaggi valutati questo mese.',
        unavailable:
            'L’assistente Ora è disattivato nell’area di lavoro; finché lo è non si chiede nulla.',
        settings: 'Impostazioni Ora',
        shared: 'L’impostazione di Ora e il limite mensile sono comuni a tutti i numeri; modificali in «Tutti i numeri».',
    },
    preview: {
        title: 'Anteprima',
        hint: 'Quali messaggi degli ultimi 7 giorni verrebbero etichettati con le impostazioni di questa pagina. Funziona senza salvare e non cambia nulla.',
        run: 'Mostra anteprima',
        result: 'Verrebbero etichettati {marked} messaggi su {checked}.',
        undecided:
            '{count} messaggio ha solo alcuni segnali; se Ora è attiva, viene interpellata.|{count} messaggi hanno solo alcuni segnali; se Ora è attiva, viene interpellata.',
        truncated:
            'I messaggi sono molti, quindi sono stati esaminati solo i più recenti.',
        stale: 'Le impostazioni sono cambiate; ripeti l’anteprima per il risultato aggiornato.',
        hidden: 'Per vedere i testi serve l’accesso a tutte le conversazioni.',
        open: 'Apri conversazione',
    },
    recount: {
        title: 'Riconta le campagne passate',
        hint: 'Separa le risposte automatiche da quelle alle campagne degli ultimi 30 giorni. Cambiano solo le campagne con orari di consegna noti; nessuno riceve notifiche e nessuna automazione parte.',
        run: 'Riconta',
        confirm:
            'Il numero di risposte delle campagne può cambiare. Non si può annullare in blocco; puoi correggere i singoli messaggi nella chat.',
        needsEffect: 'Attiva prima «Non è una risposta alla campagna» e salva.',
        done: '{checked} risposte esaminate; {changed} erano automatiche e non contano più.',
        unreliable:
            'Lasciate invariate perché mancano gli orari di consegna: {names}',
        more: 'Ci sono altre risposte da esaminare; avvia di nuovo.',
    },
    chat: {
        label: 'Risposta automatica',
        why: 'Perché è etichettato',
        reasons: {
            timing: 'Arrivato {count} s dopo la consegna del tuo messaggio',
            timingPlain: 'Arrivato subito dopo la consegna del tuo messaggio',
            phrase: 'Contiene «{phrase}»',
            phrasePlain: 'Contiene una frase tipica',
            repeated: 'Questa persona ha già inviato lo stesso testo',
            not_read: 'Il tuo messaggio non era ancora stato letto',
            ai: 'L’assistente Ora lo ha ritenuto automatico',
            agent: 'Lo ha indicato un membro del team',
            same_text:
                'Il team ha già indicato lo stesso testo di questa persona',
        },
        guess: 'È un’ipotesi e può essere sbagliata.',
        settings: 'Impostazioni delle risposte automatiche',
        markReal: 'Messaggio reale',
        markAutomatic: 'Segna come risposta automatica',
        markedReal: 'Corretto in messaggio reale',
        markedAutomatic: 'Segnato come risposta automatica',
    },
    campaign:
        '{count} persona ha inviato una risposta automatica; non conta come risposta.|{count} persone hanno inviato una risposta automatica; non contano come risposte.',
};
export default autoReplies;
