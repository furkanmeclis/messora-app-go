import type { Messages } from '../en';

const table: Messages['table'] = {
    search: 'Cerca…',
    noMatch: 'Nessun risultato per la ricerca.',
    selectAll: 'Seleziona tutto in questa pagina',
    selectRow: 'Seleziona riga',
    selected: '{count} selezionati',
    selectedAll: 'Tutti i {count} selezionati',
    selectAllMatching: 'Seleziona tutti i {count} risultati',
    pageSelected: 'Tutti i {count} elementi di questa pagina sono selezionati.',
    allSelected: 'Tutti i {count} elementi corrispondenti sono selezionati.',
    clearSelection: 'Annulla selezione',
    noRows: 'Nessun record',
    rows: '{from}–{to} di {total}',
    rowsMore: '{from}–{to} di {total}+',
    moreExist:
        'Seguono altre righe; vengono caricate man mano che si sfogliano le pagine.',
    loadedOnly: 'Solo nelle righe caricate',
    loadedOnlyHint:
        'Ricerca e ordinamento riguardano le righe caricate finora; il resto è in caricamento.',
    capped: 'Sono caricate le prime {count} righe. Per il resto usi i filtri o un’esportazione.',
    rowsPerPage: 'Righe per pagina',
    page: 'Pagina',
    of: 'di {count}',
    first: 'Prima pagina',
    previous: 'Pagina precedente',
    next: 'Pagina successiva',
    last: 'Ultima pagina',
    columns: 'Colonne',
    density: 'Densità',
    compact: 'Compatta',
    comfortable: 'Comoda',
    sortAsc: 'Ordine crescente',
    sortDesc: 'Ordine decrescente',
    actions: 'Azioni',
    refresh: 'Aggiorna',
    loading: 'Caricamento…',
    bulkDone: '{count} aggiornato|{count} aggiornati',
    bulkNothing:
        'Niente da modificare: gli elementi selezionati sono già conformi.',
    keyboard: 'Maiusc+clic per selezionare un intervallo · Esc annulla',
};
export default table;
