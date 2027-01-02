import type { Messages } from '../en';

const agents: Messages['agents'] = {
    title: 'Profili Ora',
    description:
        'Come si comporta l’assistente Ora su ogni numero WhatsApp: istruzioni, modello e passaggio a una persona.',
    empty: 'Ancora nessun profilo Ora',
    emptyHint:
        'Un profilo collega l’assistente Ora a un numero. Lo crei nel pannello web.',
    select: 'Selezioni un agente per vederne le impostazioni.',
    status: { active: 'Attivo', paused: 'In pausa' },
    active: 'Attivo',
    activeHint: 'Gli agenti in pausa non rispondono né suggeriscono risposte.',
    companyDefault: 'Predefinito dell’azienda',
    systemAI: 'Ora',
    noNumber: 'Nessun numero',
    number: 'Numero WhatsApp',
    model: 'Modello',
    autoReply: 'Rispondi automaticamente',
    autoReplyOn: 'Risponde ai clienti in autonomia',
    autoReplyOff: 'Suggerisce solo risposte al team',
    warnings: {
        disclosure_off:
            'L’assistente Ora non dichiara di essere un’IA. I clienti potrebbero credere di parlare con una persona.',
        no_number: 'Non ancora collegato a un numero.',
    },
    instructions: 'Istruzioni',
    instructionsHint:
        'Chi è Ora, cosa sa dell’attività, il suo tono. Le regole della piattaforma (passaggio, dichiarazione, raccolta dati) vengono aggiunte automaticamente.',
    instructionsEmpty: 'Ancora nessuna istruzione.',
    editInstructions: 'Modifica istruzioni',
    tokens: '≈ {count} token',
    saved: 'Agente salvato.',
    handoff: 'Passaggio a una persona',
    onRequest: 'Quando il cliente chiede una persona (sempre)',
    onLowConfidence: 'Quando l’affidabilità è sotto {value}',
    onNoAnswer: 'Quando Ora non sa rispondere',
    onUnauthorized: 'Quando un’azione non è consentita',
    criticalIntents: 'Sempre per: {intents}',
    takeover: {
        off: 'Si ferma quando subentra una persona',
        suggest: 'Continua a suggerire risposte dopo il subentro',
    },
    dataCollection: 'Raccolta di informazioni',
    dataOff: 'Non raccoglie informazioni',
    dataFields: '{count} campo|{count} campi',
    actions: 'Azioni consentite',
    actionsNone: 'Nessuna azione',
    actionKinds: {
        create_contact: 'Creare contatti',
        update_contact_fields: 'Aggiornare campi dei contatti',
        add_tag: 'Aggiungere tag',
        assign_conversation: 'Assegnare conversazioni',
        add_internal_note: 'Aggiungere note interne',
        automation: 'Eseguire un’automazione',
    },
    disclosure: 'Dichiarare di essere un’IA',
    disclosureModes: {
        always_first_message: 'Nel primo messaggio',
        on_question: 'Se richiesto',
        off: 'Mai',
    },
    webOnly:
        'Modello, passaggio, raccolta dati e azioni si modificano nel pannello web.',
    conversation: {
        title: 'Ora in questa conversazione',
        modes: {
            off: 'Disattivata',
            suggest: 'Suggerisci risposte',
            auto_reply: 'Rispondi automaticamente',
            awaiting_approval: 'Scrivi risposte da approvare',
        },
        hints: {
            off: 'L’assistente Ora è disattivato in questa conversazione.',
            suggest: 'L’assistente Ora prepara bozze di risposta per il team.',
            auto_reply: 'L’assistente Ora risponde al cliente.',
            awaiting_approval:
                'L’assistente Ora scrive risposte che un membro del team approva prima dell’invio.',
        },
        changed: 'Modalità Ora modificata.',
        unavailable:
            'L’assistente Ora non può operare qui: è disattivato, il numero non ha un profilo attivo o è disattivato per il contatto.',
    },
};
export default agents;
