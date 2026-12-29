import type { Messages } from '../en';

const webhooks: Messages['webhooks'] = {
    pausedEvent: 'en pause',
    title: 'Webhooks',
    description:
        'Messora envoie des requêtes HTTPS signées à ces URL lorsque des événements se produisent. Vérifiez l’en-tête Messora-Signature avec le secret du point de terminaison.',
    secret: {
        notice: 'Copiez le secret de signature maintenant. Pour votre sécurité, il ne sera plus affiché. Utilisez-le pour vérifier l’en-tête Messora-Signature de chaque requête.',
        label: 'Secret de signature',
        copy: 'Copier le secret',
        copied: 'Secret copié',
    },
    fields: {
        url: 'URL',
        urlPlaceholder: 'https://example.com/hooks/messora',
        urlHint:
            'HTTPS uniquement. Les adresses sur des réseaux privés sont refusées.',
        description: 'Description',
        descriptionPlaceholder: 'Synchronisation CRM',
        events: 'Événements',
        active: 'Actif',
    },
    add: {
        button: 'Ajouter un point de terminaison',
        title: 'Ajouter un point de terminaison webhook',
        description: 'Choisissez les événements que cette URL doit recevoir.',
        done: 'Terminé',
    },
    edit: {
        title: 'Modifier le point de terminaison webhook',
        description:
            'Les modifications s’appliquent aux événements émis à partir de maintenant.',
    },
    columns: {
        endpoint: 'Point de terminaison',
        events: 'Événements',
        status: 'Statut',
        secret: 'Secret',
    },
    active: 'Actif',
    disabled: 'Désactivé',
    deliveries: 'Envois',
    moreActions: 'Plus d’actions',
    sendTest: 'Envoyer un événement de test',
    enable: 'Activer',
    disable: 'Désactiver',
    rotateSecret: 'Renouveler le secret',
    confirmRotateTitle: 'Renouveler le secret de signature ?',
    confirmRotateBody:
        'Un nouveau secret est émis. Pendant la période de chevauchement, chaque envoi est signé avec les deux secrets (deux valeurs v1), ce qui vous permet de mettre à jour votre récepteur sans perdre d’événements ; ensuite, l’ancien secret cesse de fonctionner, y compris pour les nouvelles tentatives d’événements antérieurs.',
    grace: 'Garder l’ancien secret valide pendant',
    graceNone: 'Aucun chevauchement (arrêt immédiat)',
    graceDay: '24 heures',
    grace3: '3 jours',
    graceWeek: '7 jours',
    previousUntil: 'Secret précédent valide jusqu’au {date}',
    failing:
        '{count} tentative échouée d’affilée|{count} tentatives échouées d’affilée',
    disabledAt: 'Désactivé le {date}',
    reEnable: 'Réactiver',
    confirmDeleteTitle: 'Supprimer ce point de terminaison ?',
    confirmDeleteBody:
        'Son journal des envois est également supprimé. Les événements ne sont plus envoyés à cette URL.',
    rotate: 'Renouveler',
    newSecret: 'Nouveau secret de signature',
    empty: 'Aucun point de terminaison webhook pour le moment',
    emptyHint:
        'Ajoutez un point de terminaison pour transmettre les messages, les changements de conversation et les résultats de campagne à un autre système.',
    deliveryStatuses: {
        succeeded: 'réussi',
        failed: 'échoué',
        retrying: 'nouvelle tentative',
        pending: 'en attente',
        delivering: 'en cours d’envoi',
    },
    attempts: '{count} tentative|{count} tentatives',
    nextTry: 'Prochaine tentative {time}',
    eventColumn: 'Événement',
    attemptsColumn: 'Tentatives',
    responseColumn: 'Réponse',
    whenColumn: 'Date',
    details: 'Détails',
    redeliver: 'Renvoyer',
    event: 'Événement {id}',
    log: {
        title: 'Journal des envois',
        status: 'Statut',
        allStatuses: 'Tous les statuts',
        succeeded: 'Réussi',
        failed: 'Échoué',
        retrying: 'Nouvelle tentative',
        pending: 'En attente',
        refresh: 'Actualiser',
        empty: 'Aucun envoi pour le moment. Envoyez un événement de test pour essayer le point de terminaison.',
    },
    groups: {
        messages: 'Messages',
        conversations: 'Conversations',
        campaigns: 'Campagnes',
        contacts: 'Contacts',
        templates: 'Modèles',
        partner: 'API partenaire',
        other: 'Autre',
    },
    events: {
        message_received: 'Un client a envoyé un message.',
        message_auto_reply:
            'Il a été décidé ou corrigé si le message d’un client est une réponse automatique.',
        message_status:
            'Un message que vous avez envoyé a changé d’état : envoyé, distribué, lu ou échoué.',
        conversation_assigned:
            'Une conversation a été attribuée à quelqu’un ou désattribuée.',
        conversation_closed: 'Une conversation a été fermée.',
        conversation_reopened:
            'Une conversation fermée a été rouverte (par une personne ou un nouveau message du client).',
        campaign_scheduled:
            'Une campagne a été programmée ou son heure a changé.',
        campaign_unscheduled:
            'La programmation d’une campagne a été retirée ; elle redevient un brouillon.',
        campaign_started: 'Une campagne a commencé à envoyer (une seule fois).',
        campaign_completed:
            'Une campagne a terminé son envoi à tous les destinataires.',
        campaign_failed: 'Une campagne s’est arrêtée à cause d’une erreur.',
        campaign_cancelled: 'Une campagne a été annulée avant la fin.',
        contact_created:
            'Un contact a été ajouté dans le panneau ou via l’API.',
        contact_updated:
            'Un contact a été modifié dans le panneau ou via l’API.',
        contact_opted_out: 'Un contact a arrêté les messages marketing.',
        contact_opted_in:
            'Un contact a de nouveau accepté les messages marketing.',
        template_status:
            'Meta a approuvé, rejeté, mis en pause ou désactivé un modèle de message.',
        message_sent:
            'Meta a envoyé la notification d’un sous-client (ses crédits sont débités).',
        message_delivered:
            'Une notification a été distribuée sur le téléphone du destinataire.',
        message_read: 'Le destinataire a lu une notification.',
        message_failed:
            'Une notification a échoué (ses crédits sont restitués).',
        credit_low:
            'Les crédits d’un sous-client sont passés sous son seuil (une fois par franchissement).',
        credit_expired: 'Une partie des crédits d’un sous-client a expiré.',
        recipient_opted_out:
            'Un destinataire s’est désinscrit (mot d’arrêt ou API).',
        reply_received:
            'Un destinataire a répondu ; la réponse indique le sous-client auquel elle appartient.',
        approval_requested:
            'Un membre a demandé l’approbation de l’entreprise (créer ou modifier un modèle).',
        approval_decided:
            'Une demande d’approbation a été approuvée, refusée, ou approuvée mais son action a échoué.',
        department_created: 'Un département a été créé.',
        department_updated:
            'Les champs, les membres ou l’indicateur par défaut d’un département ont changé.',
        department_archived: 'Un département a été archivé.',
        conversation_routed:
            'Une conversation a été placée dans un département par le routage.',
        conversation_routing_requested:
            'Le routage demande à votre propre système le département d’une nouvelle conversation.',
        conversation_transferred:
            'Une conversation a été transférée à un autre département.',
        ticket_created: 'Un ticket a été ouvert.',
        ticket_updated:
            'L’objet, la priorité, le département ou le responsable d’un ticket a changé.',
        ticket_status_changed: 'Le statut d’un ticket a changé.',
        sla_warning:
            'Un objectif de réponse ou de résolution approche (extension SLA).',
        sla_breached:
            'Un objectif de réponse ou de résolution est dépassé (extension SLA).',
    },
    form: {
        unavailable:
            'Non envoyé tant que l’extension {extension} n’est pas active.',
        steps: {
            address: 'Adresse',
            events: 'Événements',
            summary: 'Récapitulatif',
        },
        stepOf: 'Étape {current} sur {total}',
        next: 'Continuer',
        back: 'Retour',
        create: 'Ajouter le point de terminaison',
        save: 'Enregistrer les modifications',
        urlErrors: {
            empty: 'Saisissez l’URL qui reçoit les événements.',
            invalid:
                'Saisissez une URL complète, comme https://example.com/hooks/messora.',
            scheme: 'L’URL doit commencer par https://.',
            credentials:
                'Retirez le nom d’utilisateur et le mot de passe de l’URL ; vérifiez plutôt les requêtes avec la signature.',
        },
        insecure:
            'Utilisez HTTPS. Les adresses http:// simples ne fonctionnent que sur les installations de développement et sont refusées en production.',
        privateNetwork:
            'Cette adresse se trouve sur un réseau privé. Messora n’y envoie rien sauf si votre opérateur autorise ce réseau (WEBHOOK_ALLOWED_CIDRS).',
        urlHint:
            'Messora envoie une requête POST signée à cette URL pour chaque événement.',
        descriptionHint:
            'Pour vous uniquement : affichée dans la liste des points de terminaison.',
        search: 'Rechercher des événements',
        selectAll: 'Tout sélectionner',
        selectedCount:
            '{count} événement sélectionné|{count} événements sélectionnés',
        groupCount: '{selected}/{total}',
        noMatch: 'Aucun événement ne correspond à « {query} ».',
        noneSelected: 'Choisissez au moins un événement.',
        example: 'Exemple de payload',
        hideExample: 'Masquer l’exemple',
        examplePayloadOf: 'Exemple de payload de {type}',
        copy: 'Copier',
        copied: 'Copié',
        summaryTitle: 'Vérifier et confirmer',
        summaryUrl: 'URL',
        summaryDescription: 'Description',
        summaryNoDescription: 'Aucune description',
        summaryEvents: 'Événements',
        activeHint:
            'Les points de terminaison inactifs conservent leurs paramètres mais ne reçoivent aucun événement.',
        createdTitle: 'Point de terminaison ajouté',
        createdBody:
            'Copiez le secret de signature, puis envoyez un événement de test pour vérifier votre récepteur.',
        editSecret:
            'Le secret de signature n’est plus affiché. Renouvelez-le pour en obtenir un nouveau.',
        rotate: 'Renouveler le secret…',
        unsaved: 'Vous avez des modifications non enregistrées.',
    },
    test: {
        title: 'Envoi de test',
        intro: 'Envoie un événement webhook.test uniquement à ce point de terminaison (même s’il est inactif) et affiche la réponse de votre récepteur.',
        send: 'Envoyer le test',
        sending: 'En attente de votre récepteur…',
        again: 'Renvoyer',
        ok: 'Votre récepteur a répondu',
        failed: 'L’envoi a échoué',
        retrying: 'L’envoi a échoué et sera retenté',
        timeout:
            'Pas encore de réponse. L’envoi est toujours en file d’attente ; consultez le journal des envois dans un instant.',
        status: 'Statut',
        latency: 'Latence',
        body: 'Corps de la réponse',
        error: 'Erreur',
        noBody: 'Corps de réponse vide',
    },
    saved: 'Webhook enregistré.',
    enabled: 'Webhook activé.',
    disabledToast: 'Webhook désactivé.',
    deleted: 'Webhook supprimé.',
    testQueued:
        'Événement de test en file d’attente. Il apparaîtra dans le journal des envois dans un instant.',
    redeliveryQueued: 'Envoi remis en file d’attente.',
};
export default webhooks;
