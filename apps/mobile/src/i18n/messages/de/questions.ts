import type { Messages } from '../en';

const questions: Messages['questions'] = {
    title: 'Unbeantwortete Fragen',
    search: 'Fragen suchen',
    times: 'in {count} Unterhaltung|in {count} Unterhaltungen',
    answer: 'Antwort hinzufügen',
    question: 'Frage',
    answerText: 'Antwort',
    conversation: 'Unterhaltung öffnen',
    writtenBy: 'Geschrieben von {name}.',
    empty: {
        open: 'Keine unbeantworteten Fragen',
        waiting: 'Keine Antwort wartet auf Freigabe',
        closed: 'Keine geschlossenen Fragen',
    },
    hint: 'Was Kunden gefragt haben und Ihre KI nicht beantworten konnte. Tragen Sie die Antwort einmal ein, dann kennt sie sie. An Kunden wird nichts gesendet. Telefonnummern, E-Mail-Adressen und Links werden entfernt; Fragen bleiben 180 Tage gespeichert.',
    show: {
        open: 'Offen',
        waiting: 'Wartet auf Freigabe',
        closed: 'Nicht nötig',
    },
    showLabel: 'Welche Fragen',
    waits: 'Wartet auf Freigabe',
    refused: 'Antwort abgelehnt',
    review: 'Prüfen',
    close: 'Nicht nötig',
    closed: 'Geschlossen. Sie bleibt es auch, wenn erneut gefragt wird.',
    reopen: 'Wieder öffnen',
    reopened: 'Die Frage ist wieder offen.',
    scope: 'Für wen gilt diese Antwort?',
    general: 'Für alle, die fragen',
    customer: 'Nur für diesen Kunden',
    customerHint:
        'Eine Antwort für einen einzelnen Kunden kommt nicht in die Wissensdatenbank. Schreiben Sie ihm in der Unterhaltung.',
    check: 'Prüfen',
    checkTitle: 'Das wird hinzugefügt',
    checkHint:
        'Ihre KI sagt das jedem Kunden, der fragt. Jetzt wird nichts an Kunden gesendet.',
    goesTo: 'Liste: {list}',
    needsApproval:
        'Ihre Antwort wird hinzugefügt, sobald jemand sie freigibt, der die Wissensdatenbank verwaltet.',
    add: 'Zur Wissensdatenbank hinzufügen',
    send: 'Zur Freigabe senden',
    added: 'Die Antwort wurde hinzugefügt. Ihre KI kennt sie jetzt.',
    sent: 'Die Antwort wurde zur Freigabe gesendet.',
    unusedBy:
        'Diese KI-Profile durchsuchen diese Liste nicht: {profiles}. Schalten Sie die Liste für sie ein, damit sie die Antwort nutzen.',
    approve: 'Freigeben und hinzufügen',
    reject: 'Ablehnen',
    reason: 'Grund (für die Person sichtbar, die sie geschrieben hat)',
    rejected: 'Die Antwort wurde abgelehnt. Die Frage bleibt auf der Liste.',
    rejectedBecause: 'Die letzte Antwort wurde abgelehnt: {reason}',
    withdraw: 'Meine Antwort zurückziehen',
    withdrawn: 'Ihre Antwort wurde zurückgezogen.',
    warnings: {
        price: 'Hier steht offenbar ein Preis. Ändert er sich, müssen Sie auch die Antwort ändern.',
        date: 'Hier steht offenbar ein Datum. Danach stimmt die Antwort nicht mehr.',
        personal:
            'Hier stehen offenbar persönliche Daten (Name, Telefonnummer oder E-Mail-Adresse). Entfernen Sie sie, wenn sie einem Kunden gehören.',
    },
    nobody: 'Früheres Mitglied',
};
export default questions;
