import type { Messages } from '../en';

/** The checks of the published prices (platform admin panel). */
const priceCheck: Messages['priceCheck'] = {
    title: 'Controllo dei prezzi',
    aiAbout:
        'Le pagine dei prezzi dei fornitori vengono lette una volta al giorno. I prezzi non cambiano mai da soli: è Lei ad applicare le differenze.',
    metaAbout:
        'La pagina dei prezzi di Meta viene letta una volta al giorno per vedere se c’è un nuovo listino. Meta non offre prezzi leggibili automaticamente; il listino si importa come CSV.',
    check: 'Controlla ora',
    checking: 'Controllo in corso…',
    lastCheck: 'Ultimo controllo:',
    lastRead: 'Ultima lettura:',
    lastUpdate: 'Ultimo aggiornamento dei prezzi:',
    notYet: 'non ancora',
    source: 'Pagina ufficiale',
    off: 'Il controllo giornaliero è disattivato su questo server. Usi «Controlla ora».',
    failed: 'Impossibile leggere la pagina',
    failedHint:
        'I prezzi restano invariati. Verifichi la pagina ufficiale a mano; si riprova ogni ora.',
    state: {
        never: 'Non ancora controllato',
        failed: 'Controllo non riuscito',
        open: 'Prezzi diversi',
        ok: 'Aggiornato',
    },
    metaState: {
        never: 'Non ancora controllato',
        failed: 'Controllo non riuscito',
        open: 'Manca un listino',
        ok: 'Aggiornato',
    },
    differences: 'Differenze: {count}',
    inForce: 'In vigore dal',
    upcoming: 'Annunciato per il',
    imported: 'Importato',
    missing: 'Non importato',
    metaTodo:
        'Scarichi il listino dalla pagina di Meta e lo importi qui sotto.',
    new: 'Senza prezzo',
    heldBadge: 'In attesa di verifica',
    held: {
        big_change: 'Un prezzo è più che raddoppiato o dimezzato.',
        zero: 'Un prezzo è zero.',
        output_below_input: 'L’output costa meno dell’input.',
        cache_above_input: 'La lettura della cache costa più dell’input.',
        threshold_removed: 'Manca il prezzo delle richieste lunghe.',
        currency: 'Il prezzo attuale non è in dollari.',
    },
    rates: {
        input: 'Input',
        output: 'Output',
        cached_input: 'Lettura cache',
        cache_write_5m: 'Scrittura cache',
        cache_write_1h: 'Scrittura cache (1 ora)',
    },
    over: 'Richieste oltre {count} token:',
    apply: 'Applica',
    reviewApply: 'Verifica e applica',
    applyAll: 'Applica tutto ({count})',
    applyTitle: 'Applicare il nuovo prezzo? ({count})',
    applyBody: 'Vale da oggi. I costi già registrati non cambiano.',
    applyHeld:
        'Questa modifica è insolita. La confronti prima con la pagina ufficiale. Vale da oggi.',
    applied: 'Prezzi applicati: {count}',
    showAll: 'Mostra tutto ({count})',
    showLess: 'Mostra meno',
    unlisted: 'Non presenti nella pagina, da verificare a mano:',
    notChecked:
        'Dollari per 1M di token. I prezzi di DeepSeek non vengono controllati.',
};

export default priceCheck;
