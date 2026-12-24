import type { Messages } from '../en';

/** The checks of the published prices (platform admin panel). */
const priceCheck: Messages['priceCheck'] = {
    title: 'Preisprüfung',
    aiAbout:
        'Die Preisseiten der Anbieter werden einmal täglich gelesen. Preise ändern sich nie von selbst: Sie übernehmen die Unterschiede.',
    metaAbout:
        'Metas Preisseite wird einmal täglich gelesen, um neue Preislisten zu erkennen. Meta bietet keine automatisch lesbaren Preise an; Sie importieren die Liste als CSV.',
    check: 'Jetzt prüfen',
    checking: 'Wird geprüft…',
    lastCheck: 'Letzte Prüfung:',
    lastRead: 'Zuletzt gelesen:',
    lastUpdate: 'Preise zuletzt aktualisiert:',
    notYet: 'noch nicht',
    source: 'Offizielle Seite',
    off: 'Die tägliche Prüfung ist auf diesem Server aus. Nutzen Sie „Jetzt prüfen“.',
    failed: 'Die Seite konnte nicht gelesen werden',
    failedHint:
        'Die Preise bleiben, wie sie sind. Prüfen Sie die offizielle Seite von Hand; die Prüfung wird stündlich wiederholt.',
    state: {
        never: 'Noch nicht geprüft',
        failed: 'Prüfung fehlgeschlagen',
        open: 'Abweichende Preise',
        ok: 'Aktuell',
    },
    metaState: {
        never: 'Noch nicht geprüft',
        failed: 'Prüfung fehlgeschlagen',
        open: 'Eine Preisliste fehlt',
        ok: 'Aktuell',
    },
    differences: 'Unterschiede: {count}',
    inForce: 'In Kraft seit',
    upcoming: 'Angekündigt ab',
    imported: 'Importiert',
    missing: 'Nicht importiert',
    metaTodo:
        'Laden Sie die Liste von Metas Seite herunter und importieren Sie sie unten.',
    new: 'Noch kein Preis',
    heldBadge: 'Zur Prüfung angehalten',
    held: {
        big_change: 'Ein Preis hat sich mehr als verdoppelt oder halbiert.',
        zero: 'Ein Preis ist null.',
        output_below_input: 'Die Ausgabe ist günstiger als die Eingabe.',
        cache_above_input: 'Cache-Lesen ist teurer als die Eingabe.',
        threshold_removed: 'Der Preis für lange Anfragen fehlt.',
        currency: 'Der aktuelle Preis ist nicht in US-Dollar.',
    },
    rates: {
        input: 'Eingabe',
        output: 'Ausgabe',
        cached_input: 'Cache lesen',
        cache_write_5m: 'Cache schreiben',
        cache_write_1h: 'Cache schreiben (1 Stunde)',
    },
    over: 'Anfragen über {count} Token:',
    apply: 'Übernehmen',
    reviewApply: 'Prüfen und übernehmen',
    applyAll: 'Alle übernehmen ({count})',
    applyTitle: 'Neuen Preis übernehmen? ({count})',
    applyBody: 'Er gilt ab heute. Bereits erfasste Kosten ändern sich nicht.',
    applyHeld:
        'Diese Änderung ist ungewöhnlich. Vergleichen Sie sie zuerst mit der offiziellen Seite. Sie gilt ab heute.',
    applied: 'Übernommene Preise: {count}',
    showAll: 'Alle anzeigen ({count})',
    showLess: 'Weniger anzeigen',
    unlisted: 'Nicht auf der Seite, bitte von Hand prüfen:',
    notChecked:
        'US-Dollar pro 1 Mio. Token. DeepSeek-Preise werden nicht geprüft.',
};

export default priceCheck;
