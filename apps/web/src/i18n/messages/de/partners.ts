import type { Messages } from '../en';

/** Notification providers (the Partner API): the platform admin's queue. */
const partners: Messages['partners'] = {
    admin: {
        nav: 'Anbieter',
        title: 'Anbieter',
        description:
            'Bewerbungen für das Anbieterprogramm von der Website: Prüfen Sie sie, eröffnen Sie den Workspace des Anbieters mit einem Tarif, der die Partner API enthält, oder lehnen Sie sie mit Begründung ab.',
        search: 'Unternehmen, Kontakt, E-Mail oder Referenz suchen',
        all: 'Alle',
        empty: 'Keine Bewerbungen.',
        emptyHint:
            'Bewerbungen, die über die Seite des Anbieterprogramms auf der Website gesendet werden, erscheinen hier.',
        columns: {
            company: 'Unternehmen',
            contact: 'Kontakt',
            volume: 'Nachrichten pro Monat',
            status: 'Status',
            received: 'Eingegangen',
            workspace: 'Workspace',
        },
        detail: {
            reference: 'Referenz',
            company: 'Unternehmen',
            contact: 'Kontakt',
            email: 'E-Mail',
            phone: 'Telefon',
            website: 'Website',
            volume: 'Nachrichten pro Monat',
            locale: 'Sprache',
            received: 'Eingegangen',
            sourcePage: 'Formularseite',
            ip: 'IP-Adresse',
            useCase: 'Anwendungsfall',
            consents: 'Erteilte Einwilligungen',
            attribution: 'Quelle',
            decision: 'Entscheidung',
            workspace: 'Workspace',
            workspaceMode: 'Eröffnet als',
            plan: 'Tarif',
            decidedBy: 'Entschieden von',
            decidedAt: 'Entschieden am',
            reason: 'Begründung',
            timeline: 'Verlauf',
            open: 'Bewerbung öffnen',
        },
        locales: { tr: 'Türkisch', en: 'Englisch' },
        modes: {
            new: 'Neuer Workspace',
            existing: 'Bestehender Workspace',
        },
        approve: {
            button: 'Genehmigen',
            title: 'Diese Bewerbung genehmigen?',
            description:
                'Der Anbieter erhält einen Workspace mit dem gewählten Tarif, und die bewerbende Person wird per E-Mail benachrichtigt.',
            plan: 'Tarif',
            planHint:
                'Nur aktive Tarife, die das Anbieterprogramm und die öffentliche API enthalten.',
            planPlaceholder: 'Tarif auswählen',
            noPlan: 'Kein Tarif enthält das Anbieterprogramm',
            noPlanHint:
                'Schalten Sie zuerst in einem Tarif die Funktionen „Anbieterprogramm (Partner API)“ und „Öffentliche API“ ein.',
            openPlans: 'Tarife öffnen',
            workspace: 'Workspace',
            name: 'Name des Workspace',
            nameHint:
                'Leer lassen, um den Unternehmensnamen zu verwenden. Die bewerbende Person wird als Inhaber eingeladen.',
            existing: 'Workspace der bewerbenden Person',
            existingPlaceholder: 'Workspace auswählen',
            noExisting:
                'Kein Konto mit dieser E-Mail-Adresse ist Inhaber eines aktiven Workspace.',
            existingHint:
                'Sein Tarif wird durch den gewählten ersetzt; sonst ändert sich nichts.',
            note: 'Interne Notiz (optional)',
            noteHint:
                'Wird im Verlauf gespeichert; nicht an die bewerbende Person gesendet.',
            done: 'Die Bewerbung wurde genehmigt.',
            doneDescription:
                'Der Workspace ist eröffnet. Sein Inhaber tritt über den Einladungslink unten bei.',
            invitation: 'Einladungslink für den Inhaber',
            invitationHint:
                'Wird nur einmal angezeigt. Die Einladung wurde auch per E-Mail an die bewerbende Person gesendet.',
            close: 'Fertig',
        },
        reject: {
            button: 'Ablehnen',
            title: 'Diese Bewerbung ablehnen?',
            description:
                'Die Begründung wird so, wie Sie sie schreiben, per E-Mail an die bewerbende Person gesendet: Verwenden Sie deren Sprache ({language}). Eine erneute Bewerbung ist später möglich.',
            reason: 'Begründung',
            done: 'Die Bewerbung wurde abgelehnt.',
        },
    },
    statuses: {
        pending: 'Wartend',
        approved: 'Genehmigt',
        rejected: 'Abgelehnt',
    },
    volumes: {
        lt_10k: 'Unter 10.000',
        '10k_50k': '10.000–50.000',
        '50k_250k': '50.000–250.000',
        '250k_1m': '250.000–1 Million',
        gt_1m: 'Über 1 Million',
    },
    mailStages: {
        received: 'E-Mail zum Bewerbungseingang',
        approved: 'Genehmigungs-E-Mail',
        rejected: 'Ablehnungs-E-Mail',
    },
    events: {
        received: 'Bewerbung eingegangen',
        approved: 'Genehmigt',
        rejected: 'Abgelehnt',
        workspace_created: 'Workspace eröffnet',
        owner_invited: 'Inhaber eingeladen',
        plan_assigned: 'Tarif zugewiesen',
        email_sent: 'E-Mail gesendet',
        email_failed: 'E-Mail konnte nicht gesendet werden',
    },
    actors: {
        applicant: 'Bewerber',
        admin: 'Plattform-Admin',
        system: 'System',
    },
};
export default partners;
