import type { Messages } from '../en';
const agents: Messages['agents'] = {
    title: 'Profils Ora',
    description:
        'Comment Ora se comporte sur chaque numéro WhatsApp : ses instructions, son modèle et le transfert.',
    empty: 'Aucun profil Ora pour l’instant',
    emptyHint:
        'Un profil associe Ora à un numéro. Créez-en un dans le panneau web.',
    select: 'Sélectionnez un agent pour voir ses paramètres.',
    status: { active: 'Actif', paused: 'En pause' },
    active: 'Actif',
    activeHint:
        'Les agents en pause ne répondent pas et ne suggèrent pas de réponses.',
    companyDefault: 'Par défaut de l’entreprise',
    systemAI: 'Ora',
    noNumber: 'Aucun numéro',
    number: 'Numéro WhatsApp',
    model: 'Modèle d’IA',
    autoReply: 'Répondre automatiquement',
    autoReplyOn: 'Répond seul aux clients',
    autoReplyOff: 'Suggère seulement des réponses à l’équipe',
    warnings: {
        disclosure_off:
            'Ora ne dit pas qu’elle est une IA. Les clients peuvent croire parler à une personne.',
        no_number: 'Pas encore associé à un numéro.',
    },
    instructions: 'Instructions',
    instructionsHint:
        'Qui est Ora, ce qu’elle sait de l’entreprise, son ton. Les règles de la plateforme (transfert, transparence, collecte de données) sont ajoutées automatiquement.',
    instructionsEmpty: 'Aucune instruction pour l’instant.',
    editInstructions: 'Modifier les instructions',
    tokens: '≈ {count} tokens',
    saved: 'Agent enregistré.',
    handoff: 'Transfert à une personne',
    onRequest: 'Quand le client demande une personne (toujours)',
    onLowConfidence: 'Quand la confiance est inférieure à {value}',
    onNoAnswer: 'Quand Ora ne peut pas répondre',
    onUnauthorized: 'Quand une action n’est pas autorisée',
    criticalIntents: 'Toujours pour : {intents}',
    takeover: {
        off: 'S’arrête quand une personne prend le relais',
        suggest: 'Continue de suggérer des réponses après une reprise',
    },
    dataCollection: 'Collecte d’informations',
    dataOff: 'Ne collecte aucune information',
    dataFields: '{count} champ|{count} champs',
    actions: 'Actions autorisées',
    actionsNone: 'Aucune action',
    actionKinds: {
        create_contact: 'Créer des contacts',
        update_contact_fields: 'Mettre à jour les champs du contact',
        add_tag: 'Ajouter des étiquettes',
        assign_conversation: 'Attribuer des conversations',
        add_internal_note: 'Ajouter des notes internes',
        automation: 'Lancer une automatisation',
    },
    disclosure: 'Indiquer qu’il s’agit d’une IA',
    disclosureModes: {
        always_first_message: 'Dans le premier message',
        on_question: 'Sur demande',
        off: 'Jamais',
    },
    webOnly:
        'Le modèle, le transfert, la collecte de données et les actions se modifient dans le panneau web.',
    conversation: {
        title: 'Ora dans cette conversation',
        modes: {
            off: 'Désactivée',
            suggest: 'Suggérer des réponses',
            auto_reply: 'Répondre automatiquement',
            awaiting_approval: 'Rédiger pour approbation',
        },
        hints: {
            off: 'Ora est désactivée dans cette conversation.',
            suggest: 'Ora rédige des réponses pour l’équipe.',
            auto_reply: 'Ora répond au client.',
            awaiting_approval:
                'Ora rédige des réponses qu’un membre de l’équipe approuve avant leur envoi.',
        },
        changed: 'Mode Ora modifié.',
        unavailable:
            'Ora ne peut pas intervenir ici : elle est désactivée, le numéro n’a pas de profil actif ou Ora est désactivée pour ce contact.',
    },
};
export default agents;
