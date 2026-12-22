import type { Messages } from '../en';

const settings: Messages['settings'] = {
    title: 'Paramètres',
    description: 'Configuration de l’ensemble de l’espace de travail.',
    tabs: {
        general: 'Général',
        email: 'E-mail',
        security: 'Sécurité',
        webhooks: 'Webhooks',
        metaRates: 'Grille tarifaire Meta',
    },
    metaRates: {
        managedByPlatform:
            'Messora tient à jour la grille tarifaire de Meta pour chaque espace de travail ; le coût des messages est calculé à partir de celle-ci.',
        title: 'Grille tarifaire Meta',
        description:
            'Meta publie ses prix par message uniquement sous forme de grille tarifaire, pas via une API. Importez-la ici pour que chaque message facturable soit valorisé dans la devise de votre compte ; les totaux journaliers de Meta sont récupérés séparément pour comparaison.',
        descriptionReadOnly:
            'Meta publie ses prix par message uniquement sous forme de grille tarifaire, pas via une API. Chaque message facturable est valorisé à partir de celle-ci dans la devise de votre compte ; les totaux journaliers de Meta sont récupérés séparément pour comparaison.',
        hint: 'Fichier CSV, 2 Mo au maximum. Les lignes remplacent les précédentes ayant la même devise, le même marché, la même catégorie, le même palier et la même date.',
        format: 'Format du fichier',
        formatHelp:
            'Colonnes : market, countries (codes ISO séparés par des espaces ou ;), category (marketing, utility, authentication, authentication-international, service), price, currency, effective_from (AAAA-MM-JJ), et en option tier_lower et tier_upper (numéro du message dans le mois) et source. Copiez les prix depuis la grille tarifaire publiée par Meta ; les valeurs ci-dessous sont des exemples.',
        imported: '{rates} tarifs importés pour {markets} pays.',
        importFailed: 'La grille tarifaire n’a pas été importée.',
        empty: 'Aucun tarif pour le moment. Tant qu’aucune grille tarifaire n’est importée, le coût des messages n’est pas calculé.',
        market: 'Marché',
        category: 'Catégorie',
        price: 'Prix par message',
        tier: 'Palier mensuel',
        validity: 'Validité',
        since: 'à partir du {from}',
        between: '{from} – {to}',
        importedAt: 'Importé le',
    },
    logo: {
        title: 'Logo',
        hint: 'PNG, JPEG, WebP ou SVG, 2 Mo au maximum. Affiché dans la barre latérale et sur la page de connexion.',
        uploaded: 'Logo mis à jour',
        removed: 'Logo supprimé',
        remove: 'Supprimer le logo',
    },
    region: {
        title: 'Région de l’entreprise',
        description:
            'Le pays où votre entreprise est enregistrée. Il détermine la devise et la taxe de vos factures ; la langue et le fuseau horaire de votre équipe restent indépendants.',
        country: 'Pays',
        billingTry:
            'Facturation : livres turques avec {tax}, par carte via PayTR ou par virement.',
        billingUsd: 'Facturation : dollars américains.',
        locked: 'Votre entreprise a des documents de facturation : la région ne peut plus être modifiée ici.',
        contactSupport: 'Contacter le support Messora',
        changeNote:
            'Les nouvelles factures pro forma utilisent la devise et la taxe de la nouvelle région.',
        saved: 'Région de l’entreprise enregistrée.',
    },
    general: {
        organization: 'Organisation',
        organizationName: 'Nom de l’organisation',
        organizationHint:
            'Affiché dans le panneau, dans les e-mails et sur la page de connexion.',
        readReceipts: 'Accusés de lecture et indicateur de saisie',
        readReceiptsHint:
            "Indique aux clients WhatsApp que leurs messages ont été lus (coches bleues) et qu'un agent écrit, dès que quelqu'un ouvre ou répond à la conversation.",
        regional: 'Langue et région',
        regionalHint:
            'Valeurs par défaut pour les nouveaux utilisateurs ; chacun peut choisir les siennes dans son profil.',
        defaultLocale: 'Langue par défaut',
        defaultTimezone: 'Fuseau horaire par défaut',
        dateFormat: 'Format de date',
        timeFormat: 'Format d’heure',
        timeFormats: {
            '24h': '24 heures (14:30)',
            '12h': '12 heures (2:30 PM)',
        },
        example: 'Exemple : {value}',
        saved: 'Paramètres enregistrés',
    },
    security: {
        twoFactor: 'Authentification à deux facteurs',
        twoFactorHint:
            'Les rôles sélectionnés ici doivent configurer une application d’authentification avant de pouvoir utiliser le panneau. Personne n’y est tenu par défaut.',
        requiredFor: 'Obligatoire pour',
        noneRequired: 'Obligatoire pour aucun rôle',
        sessions: 'Sessions',
        idleHours: 'Déconnexion après inactivité (heures)',
        lifetimeDays: 'Durée maximale de session (jours)',
        roles: {
            owner: 'Propriétaire',
            admin: 'Admin',
            manager: 'Manager',
            agent: 'Agent',
        },
    },
    email: {
        title: 'E-mail sortant',
        description:
            'Utilisé pour les invitations, la réinitialisation des mots de passe et les e-mails d’automatisation. Sans cela, les liens d’invitation sont affichés dans le panneau pour être copiés.',
        managedByEnv:
            'L’e-mail est configuré via les variables d’environnement SMTP_* sur le serveur. Supprimez SMTP_HOST pour le gérer ici.',
        enabled: 'L’e-mail est activé',
        disabled: 'L’e-mail est désactivé',
        host: 'Serveur SMTP',
        hostPlaceholder: 'smtp.example.com',
        port: 'Port',
        portHint:
            'Laissez vide pour utiliser le port par défaut du mode de sécurité.',
        security: 'Sécurité',
        tls: {
            starttls: 'STARTTLS (port 587)',
            tls: 'TLS (port 465)',
            none: 'Aucune (serveurs de test locaux uniquement)',
        },
        username: 'Nom d’utilisateur',
        password: 'Mot de passe',
        passwordKeep: 'Enregistré — laissez vide pour le conserver',
        from: 'Expéditeur',
        fromPlaceholder: 'Acme <no-reply@acme.com>',
        test: 'Envoyer un e-mail de test',
        testTo: 'Envoyer le test à',
        testSent: 'E-mail de test envoyé à {to}',
        turnOff: 'Désactiver l’e-mail',
        saved: 'Paramètres e-mail enregistrés',
    },
    quietHours: {
        title: 'Heures de silence',
        description:
            'Les messages de campagne et d’automatisation qui tombent dans la plage attendent sa fin.',
        enabled:
            'Retenir les messages de campagne et d’automatisation pendant les heures de silence',
        start: 'Début',
        end: 'Fin',
        overnight: 'Se termine le lendemain.',
        days: 'Jours',
        daysHint:
            'Les jours où une plage commence : 22:00–08:00 le vendredi se termine le samedi matin.',
        timeZone: 'Fuseau horaire',
        timeZoneHint:
            'Les heures de silence suivent le fuseau horaire de l’espace de travail.',
        changeTimeZone: 'Modifier dans Langue et heure',
        status: {
            off: 'Désactivées',
            active: 'Silence en cours jusqu’à {end}',
            next: 'Prochaine plage : {start} – {end}',
            none: 'Aucune plage dans la semaine à venir',
        },
        whatWaits: 'Ce qui est retenu',
        affected:
            'Une campagne en cours se met en pause et reprend d’elle-même à la fin de la plage. L’étape d’envoi d’une automatisation est reportée à la fin de la plage.',
        notAffected:
            'Non concernés : les réponses de la boîte de réception, les réponses de l’IA dans les conversations, les confirmations de consentement et les messages envoyés via l’API.',
        saved: 'Heures de silence enregistrées',
    },
};
export default settings;
