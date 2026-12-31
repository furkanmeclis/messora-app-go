import type { Messages } from '../en';

const feedback: Messages['feedback'] = {
    menu: 'Funktion bewerten',
    panel: {
        title: 'Ihr Feedback',
        choose: 'Worüber möchten Sie uns berichten?',
        module: 'Ein Teil von Messora',
        pickModule: 'Funktion auswählen',
        general: 'Messora insgesamt',
        listing: 'Unter unseren Kunden erscheinen',
        back: 'Anderes Thema',
        failed: 'Das Formular konnte nicht geladen werden.',
        use: 'Wir verwenden Ihre Antworten nur, um das Produkt zu verbessern.',
        private: 'Die Administratoren Ihrer Firma sehen sie nicht.',
        lowest: 'Gar nicht gut',
        highest: 'Ausgezeichnet',
        scoreNeeded: 'Wählen Sie eine Bewertung.',
        optional: 'optional',
        screenshots: 'Screenshots',
        paste: 'Bild einfügen',
        customerData:
            'Achten Sie darauf, dass keine Kundendaten zu sehen sind.',
        send: 'Senden',
        thanks: 'Danke! Wir lesen jede Antwort.',
        another: 'Etwas anderes mitteilen',
        noPicture: 'In der Zwischenablage ist kein Bild.',
        remove: '{name} entfernen',
    },
    publish: {
        signedAs: 'Wie soll sie unterzeichnet sein?',
        display: {
            name_company: 'Name und Firma',
            company: 'Nur Firma',
            anonymous: 'Anonym',
        },
        anonymousAs: 'Eine Person, die Messora nutzt',
        preview: 'Genau das würde veröffentlicht:',
        hint: 'Freiwillig. Sie können es jederzeit unter Einstellungen → Feedback zurücknehmen. Screenshots werden nie veröffentlicht.',
    },
    listing: {
        intro: 'Wir möchten {company} auf unserer Website unter unseren Kunden zeigen.',
        logo: 'Unser Logo darf ebenfalls gezeigt werden',
        allow: 'Zustimmen',
    },
    invite: {
        title: 'Haben Sie eine Minute?',
        module: 'Erzählen Sie uns, wie {module} für Sie funktioniert.',
        periodic:
            'Ein paar kurze Fragen zu dem, was Sie zuletzt genutzt haben.',
        general: 'Erzählen Sie uns, wie Messora für Sie funktioniert.',
        listing: 'Möchte Ihre Firma unter unseren Kunden erscheinen?',
        answer: 'Antworten',
        later: 'Später',
    },
    frequency: {
        label: 'Wie oft dürfen wir fragen?',
        daily: 'Jeden Tag',
        weekly: 'Jede Woche',
        monthly: 'Jeden Monat',
        never: 'Nie',
        why: 'Warum? (optional)',
        skip: 'Überspringen',
        saved: 'Gespeichert',
        neverSaved:
            'Wir fragen nicht mehr. Über das Hilfemenü können Sie uns weiterhin schreiben.',
    },
    settings: {
        title: 'Feedback',
        description:
            'Ab und zu fragen wir, was für Sie funktioniert und was fehlt. Die Einstellung gilt für das Panel und die App.',
        usage: 'Um das Richtige zu fragen, zählen wir, wie oft Sie einen Bereich öffnen: eine Zahl pro Tag, keine Inhalte, nach 90 Tagen gelöscht.',
        permissions: 'Was wir veröffentlichen dürfen',
        listing: 'Unsere Kunden: {company}',
        published: 'Auf der Website',
        waiting: 'Noch nicht veröffentlicht',
        leaving: 'Zurückgenommen; wird von der Website entfernt',
        withdrawn: 'Zurückgenommen',
        withdraw: 'Zurücknehmen',
        withdrawTitle: 'Diese Erlaubnis zurücknehmen?',
        withdrawBody:
            'Wir veröffentlichen den Text nicht und entfernen ihn von der Website, falls er dort steht.',
        withdrawnToast: 'Erlaubnis zurückgenommen',
    },
    modules: {
        knowledge: 'Wissensdatenbank',
        departments: 'Abteilungen',
        apiKeys: 'API-Schlüssel',
        webhooks: 'Webhooks',
    },
};
export default feedback;
