# İYS

## Cosa fa

İYS (İleti Yönetim Sistemi) è il registro turco dei consensi ai messaggi elettronici commerciali. Questa estensione controlla i vostri messaggi di marketing verso numeri turchi presso İYS tramite l'integratore İYS con cui lavorate già, segnala a İYS le disiscrizioni da WhatsApp, controlla i modelli di marketing ed esporta le prove del consenso.

## Cosa viene controllato e quando

- Solo i **modelli di marketing** inviati a **numeri turchi (+90)**. I modelli di servizio e di autenticazione, le risposte nella finestra di assistenza clienti, i numeri di altri paesi e i contatti senza numero non vengono controllati.
- Prima dell'invio di una campagna e prima di accodare un singolo modello di marketing, Messora chiede al vostro integratore lo stato İYS di ogni numero (al massimo una volta al giorno per numero):
  - **RET** (rifiutato in İYS): il messaggio non viene inviato.
  - **Nessuna registrazione**: il messaggio viene inviato e conteggiato come avviso.
  - **ONAY**: il messaggio viene inviato. Un consenso İYS è solo un'indicazione, non un consenso WhatsApp.
  - **İYS non raggiungibile**: a quel numero non viene inviato nulla; una campagna si mette in pausa e può essere ripresa.

## Scegliere l'integratore

Dopo l'installazione aprite **Impostazioni › İYS** e scegliete il vostro integratore:

- **İleti Merkezi**: nel pannello İleti Merkezi attivate *Impostazioni › Sicurezza › Permessi di accesso › Consenti accesso API*, poi copiate chiave API e hash da *Impostazioni › Sicurezza › Accesso API*. Inseriteli con il vostro codice marchio İYS. Se lì limitate l'accesso API a indirizzi IP fissi, consentite anche quelli di Messora.
- **NetGSM**: inserite codice utente NetGSM, password e codice marchio İYS. Per ricevere da NetGSM le modifiche İYS, comunicate a NetGSM l'indirizzo webhook mostrato nella pagina delle impostazioni.
- **Accesso diretto a İYS** (avanzato): per i marchi con un proprio contratto API İYS. Inserite utente API İYS, password, codice İYS e codice marchio.

Poi premete **Verifica connessione**. I controlli iniziano solo dopo una verifica riuscita.

## Identità del mittente e modelli

Inserite la ragione sociale e il numero MERSİS (o, per una ditta individuale, nome e numero di identità). Messora cerca nei modelli di marketing la ragione sociale, il numero MERSİS, i contatti e una riga di disiscrizione, ed elenca ciò che manca. Sono avvisi; nulla viene bloccato.

## Segnalare le disiscrizioni a İYS

Quando un contatto turco si disiscrive su WhatsApp, Messora può segnalare il numero a İYS come rifiuto (MESAJ RET) entro tre giorni lavorativi:

- **Automatico**: segnalato subito.
- **Dopo approvazione**: un membro approva ogni segnalazione; Messora lo ricorda un giorno lavorativo prima della scadenza.
- **Disattivato**: nulla viene segnalato; ricevete comunque una notifica per ogni disiscrizione.

Le frasi di disiscrizione sono i vostri elenchi di parole chiave del consenso (Impostazioni › Consenso). La pagina delle impostazioni aggiunge con un clic le frasi turche suggerite (ad esempio «istemiyorum», «beni silin», «RET»).

## Il requisito della piattaforma

Messora può richiedere l'estensione İYS per i modelli di marketing verso numeri turchi. In quel caso, senza l'estensione, i modelli di marketing vanno solo ai contatti il cui consenso al marketing è registrato in Messora. Solo il team Messora può concedere eccezioni.

## Cosa Messora non fa

Messora non ottiene il consenso al posto vostro, non registra il consenso WhatsApp in İYS (İYS non ha un canale WhatsApp) e non rende da sola leciti i vostri invii. La responsabilità del consenso e del contenuto dei messaggi resta della vostra azienda.

## Rimuoverla

Rimuoverla non cancella alcun dato: impostazioni, credenziali cifrate, stati İYS e segnalazioni restano, e reinstallandola torna tutto. Eliminate le credenziali dalla pagina delle impostazioni se volete che spariscano.

## I vostri dati

Il Market mostra per intero la dichiarazione sulla privacy: cosa esce da Messora, dove va, cosa Messora conserva e per quanto tempo, e cosa non fa mai.
