---
title: "Cos’è la WhatsApp Business API?"
seoTitle: "Cos’è la WhatsApp Business API? Guida completa"
description: "Cos’è la WhatsApp Business API, a chi serve, cosa permette di fare e quanto costa: Cloud API, requisiti, regole di messaggistica e domande frequenti."
updated: 2026-12-24
faq:
  - q: "La WhatsApp Business API è gratuita?"
    a: "No. Meta addebita i messaggi consegnati in base alla categoria e al paese del destinatario. Ogni numero ha 1.000 messaggi di servizio gratuiti al mese. A questo si aggiunge l’abbonamento della piattaforma che usa."
  - q: "Serve uno sviluppatore per usare la WhatsApp Business API?"
    a: "No, se usa una piattaforma: inbox, campagne e automazioni funzionano nel browser. Un’integrazione personalizzata con i suoi sistemi può richiedere un supporto tecnico."
  - q: "A quante persone posso scrivere?"
    a: "Un nuovo portfolio aziendale può avviare conversazioni con 250 persone diverse ogni 24 ore mobili. La verifica aziendale e un invio di alta qualità aumentano gradualmente il limite a 2.000, 10.000, 100.000 e illimitato. Le risposte ai clienti che le hanno scritto non vengono conteggiate."
  - q: "Posso mantenere il mio numero WhatsApp attuale?"
    a: "Sì, ma un numero funziona in un solo posto. Per collegarlo a Messora deve prima eliminare l’account di quel numero nell’app WhatsApp sul telefono. Da quel momento il numero non funziona più nell’app e WhatsApp cancella le chat e il loro backup; esporti prima quelle che le servono. Se vuole continuare a usare l’app, scelga un secondo numero: basta una linea fissa o una nuova SIM, purché possa ricevere un SMS o una chiamata. Usare lo stesso numero contemporaneamente nell’app e in Messora non è ancora possibile."
  - q: "L’invio massivo di messaggi con la WhatsApp Business API è legale?"
    a: "Può scrivere a chi ha dato il consenso, usando template approvati e offrendo un modo semplice per disiscriversi. Si applicano inoltre le norme sulla protezione dei dati e sul marketing del paese del destinatario: nell’UE, il GDPR e le norme nazionali. Verifichi i suoi processi con un consulente legale."
---

La WhatsApp Business API è l’interfaccia ufficiale di Meta per usare WhatsApp tramite software invece che con un’app sul telefono. Consente a più operatori di parlare con i clienti da un unico numero, di inviare campagne e notifiche con template approvati, di collegare WhatsApp a CRM e sistemi e-commerce e di usare chatbot e agenti AI.

Questa pagina riassume cos’è, a chi è adatta, come funziona, quanto costa e cosa serve per iniziare.

## Una definizione breve

Per le aziende WhatsApp ha tre volti:

- **WhatsApp**: l’app per i consumatori.
- **App WhatsApp Business**: un’app gratuita per il telefono pensata per le piccole imprese, con profilo aziendale, catalogo, risposte rapide ed etichette.
- **WhatsApp Business Platform (API)**: un’interfaccia software per un uso su scala più ampia. Non ha una schermata propria; si usa tramite una piattaforma o un software proprio.

«WhatsApp API ufficiale» indica la terza. Gli strumenti venduti come «WhatsApp API» che in realtà automatizzano WhatsApp Web non sono ufficiali e possono far bannare il suo numero.

## Cloud API, On-Premises API e app

| | Cloud API | On-Premises API | App WhatsApp Business |
|---|---|---|---|
| Dove funziona | Sui server di Meta | Sui server dell’azienda | Su un telefono |
| Stato | Attuale e consigliata | Dismessa da Meta | Attuale |
| Configurazione | Nessun server necessario | Richiedeva hosting e manutenzione | Installare l’app |
| Ideale per | Team, campagne, integrazioni | Non più un’opzione per nuove configurazioni | Piccole attività gestite da una persona |

Per un’azienda che inizia oggi, la WhatsApp Business API significa in pratica la **Cloud API**. Per un confronto dettagliato con l’app, consulti [WhatsApp Business app vs API](/en/blog/whatsapp-business-app-vs-api) (in inglese).

## A chi serve?

Conta più il modo in cui usa WhatsApp che la dimensione dell’azienda. Valuti l’API se:

- più persone rispondono allo stesso numero
- riceve decine o centinaia di messaggi al giorno e alcuni restano senza risposta
- vuole inviare campagne regolari ai clienti che hanno dato il consenso e misurarne i risultati
- vuole inviare automaticamente aggiornamenti su ordini, spedizioni, appuntamenti o pagamenti
- vuole collegare WhatsApp a un CRM, a una piattaforma e-commerce o al suo software
- vuole risposte automatiche o una prima risposta dell’AI fuori orario

| Settore | Uso tipico |
|---|---|
| [E-commerce](/it/solutions/ecommerce) | Aggiornamenti su ordini e spedizioni, promemoria carrello, resi |
| [Retail](/it/solutions/retail) | Campagne, domande sulla disponibilità, fidelizzazione |
| [Sanità e cliniche](/it/solutions/healthcare-and-clinics) | Prenotazione e promemoria degli appuntamenti, domande di accettazione |
| [Formazione](/it/solutions/education) | Iscrizioni, aggiornamenti ai genitori, promemoria delle lezioni |
| [Viaggi e hotel](/it/solutions/travel-and-hotels) | Conferme di prenotazione, informazioni sul check-in, richieste degli ospiti |
| [Immobiliare](/it/solutions/real-estate) | Domande sugli annunci, raccolta contatti, visite |
| [Servizi](/it/solutions/service-businesses) | Preventivi, appuntamenti, follow-up degli interventi |

## Cosa si può fare

- **Inbox del team**: ogni operatore lavora sullo stesso numero dal browser, con assegnazione, responsabilità e note interne. Lo storico resta anche se cambiano telefoni o persone.
- **Campagne**: invio di template approvati ai clienti che hanno dato il consenso, con targeting per segmento, tag o elenco caricato, e misurazione di consegne, letture, risposte e disiscrizioni.
- **Notifiche**: conferme d’ordine, aggiornamenti sulle spedizioni, promemoria, fatture e codici monouso inviati dai suoi sistemi.
- **Automazioni e chatbot**: flussi di benvenuto, gestione delle disiscrizioni, follow-up dei clienti senza risposta, costruiti con trigger e condizioni.
- **Agenti AI**: rispondono alle domande comuni, raccolgono dati e passano la conversazione a una persona in caso di dubbio o su richiesta.
- **Integrazioni**: collegamento di CRM, e-commerce e altri sistemi tramite API e webhook.

## Le regole fondamentali

**La finestra di assistenza clienti di 24 ore.** Quando un cliente scrive, si apre una finestra di 24 ore in cui può inviare messaggi in testo libero. Al di fuori di essa, o se il cliente non ha mai scritto, può avviare una conversazione solo con un **template approvato**.

**Template.** Formati di messaggio approvati in anticipo, in tre categorie: marketing, utilità e autenticazione. Secondo Meta la revisione può richiedere fino a 24 ore.

**Consenso (opt-in).** Meta richiede che le persone le abbiano fornito il proprio numero e abbiano accettato di ricevere messaggi dalla sua azienda. Si applicano inoltre le norme del paese del destinatario: nell’UE, per esempio, il GDPR e le norme nazionali sul marketing.

**Limiti di messaggistica.** Un nuovo portfolio può scrivere fuori dalla finestra a 250 persone diverse ogni 24 ore mobili. La verifica o un invio di alta qualità portano il limite a 2.000, poi utilizzo e qualità lo portano a 10.000, 100.000 e illimitato. Il limite vale per portfolio aziendale, non per numero.

**Valutazione della qualità.** Meta valuta numeri e template in base al feedback dei clienti. Una qualità bassa blocca l’aumento dei limiti, può mettere in pausa i template e, nei casi gravi, limitare l’account.

## I costi in sintesi

**1. Costi dei messaggi Meta.** Dal 1° luglio 2025 Meta addebita ogni messaggio consegnato in base alla categoria e al paese del destinatario. Che cosa significa per ogni categoria:

| Categoria | Che cosa addebita Meta |
|---|---|
| Marketing | Ogni messaggio consegnato; di solito la tariffa più alta |
| Utilità | Ogni messaggio consegnato, dal 1° ottobre 2026 anche con la finestra di 24 ore aperta; di solito molto più economico del marketing |
| Autenticazione | Ogni messaggio consegnato; di solito molto più economico del marketing |
| Servizio (risposte) | 1.000 gratuiti per numero al mese; a pagamento oltre questa soglia dal 1° ottobre 2026 |

Meta modifica le tariffe solo il 1° gennaio, il 1° aprile, il 1° luglio e il 1° ottobre. Consulti la [pagina dei prezzi di Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing) per le tariffe del suo paese e la nostra [guida ai prezzi di WhatsApp](/en/blog/whatsapp-pricing-2026-guide) (in inglese) per esempi di calcolo.

**2. Costi della piattaforma.** L’abbonamento al software tramite cui usa l’API: inbox, campagne, automazioni e AI.

## Cosa serve per iniziare

- **Un portfolio aziendale Meta** in Meta Business Suite
- **La verifica aziendale**: non è necessaria per iniziare, ma serve per limiti più alti, più numeri e più template
- **Un numero di telefono** di sua proprietà che possa ricevere un SMS o una chiamata vocale; se è sull’app WhatsApp, quell’account va eliminato
- **Un nome visualizzato** chiaramente riconducibile alla sua azienda
- **Un metodo di pagamento** sull’account WhatsApp per i costi Meta
- **Template approvati** per avviare le conversazioni

Istruzioni passo dopo passo: [How to apply for the WhatsApp Business API](/en/blog/what-is-whatsapp-business-api-how-to-apply) (in inglese).

## Modalità di collegamento

| Modalità | Come | Per chi |
|---|---|---|
| La sua app Meta | App, utente di sistema e token senza scadenza nella dashboard per sviluppatori di Meta | Team che vogliono il pieno controllo |
| Embedded Signup | Configurazione in un’unica finestra sul sito di un provider con l’accesso Facebook | Aziende che vogliono una configurazione rapida |
| Integrazione diretta | Il suo software comunica direttamente con l’API di Meta | Team di sviluppo che integrano WhatsApp nel proprio prodotto |

## Il ruolo di Messora

Messora è una piattaforma basata sulla WhatsApp Business Cloud API, pensata per piccole e medie imprese. All’infrastruttura di Meta aggiunge:

- [Inbox del team](/it/features/team-inbox): assegnazione, responsabilità, note interne, monitoraggio della finestra di 24 ore
- [Campagne](/it/features/campaigns): segmenti ed elenchi, gestione di consenso e disiscrizioni, costo Meta e previsione prima dell’invio
- [Editor di template](/it/features/template-builder): header multimediali, pulsanti, offerte a tempo limitato, caroselli, OTP e Flows
- [Automazioni](/it/features/automations): un editor visuale dei flussi con preset pronti
- [Agenti AI](/it/features/ai-agents): un profilo AI per numero, trasferimento a una persona, raccolta contatti
- [Analytics e report](/it/features/analytics-and-reports): risultati delle campagne, previsione vs risultati, esportazioni
- [API e webhook](/it/features/api-and-webhooks): chiavi API con permessi limitati e webhook firmati

Oggi collega la sua app Meta (App ID e token di utente di sistema) seguendo una procedura guidata; il collegamento con un clic tramite Embedded Signup arriverà a breve. I costi Meta sono separati dal prezzo del piano e vengono mostrati prima dell’invio. I dati sono ospitati su AWS in Europa, all’interno dell’UE; i dettagli sono nella pagina sulla [sicurezza](/it/security).

Confronti i piani nella [pagina prezzi](/it/pricing), inizi una prova di 14 giorni senza carta o [prenoti una demo](/it/demo).
