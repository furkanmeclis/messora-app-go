import type { Messages } from '../en';

const workspace: Messages['workspace'] = {
    switcher: 'Spazi di lavoro',
    switchTo: 'Passa a {name}',
    current: 'Spazio di lavoro attuale',
    add: 'Aggiungi uno spazio di lavoro',
    addTitle: 'Connetti uno spazio di lavoro',
    addBody:
        'Inserisca l’indirizzo da cui la Sua azienda apre Messora, ad esempio yourcompany.messora.tech o un dominio proprio.',
    hostLabel: 'Indirizzo dello spazio di lavoro',
    hostPlaceholder: 'yourcompany.messora.tech',
    hostInvalid: 'Inserisca un indirizzo come yourcompany.messora.tech.',
    hostUnreachable:
        'Messora non ha risposto su {host}. Verifichi l’indirizzo.',
    checking: 'Verifica dell’indirizzo…',
    added: '{name} aggiunto',
    removeConfirm: 'Rimuovere {name} da questo dispositivo?',
    removed: '{name} rimosso',
    signInLater: 'L’accesso arriverà con il prossimo aggiornamento dell’app.',
};
export default workspace;
