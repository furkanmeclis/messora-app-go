import type { Messages } from '../en';

/** Questions between two members through Ora (docs/ASSISTANT.md). */
const colleagueQuestions: Messages['colleagueQuestions'] = {
    title: 'Questions de collègues',
    count: '{count} question de collègues|{count} questions de collègues',
    asks: '{name} a une question pour vous',
    minimize: 'Réduire',
    answer: 'Votre réponse',
    send: 'Envoyer',
    sent: '{name} reçoit votre réponse.',
    dontKnow: 'Je ne sais pas',
    suggest: 'Proposer quelqu’un d’autre',
    nobody: 'Il n’y a personne d’autre.',
    private:
        'Seuls vous et {name} voyez la question et votre réponse. N’écrivez que ce que {name} peut savoir.',
    about: 'À propos de {name}',
    hidden: 'Elle concerne un client que vous ne pouvez pas voir.',
    mine: {
        waiting: 'Vous avez demandé à {name}. La réponse s’affichera ici.',
        answered: '{name} a répondu',
        unknown: '{name} ne sait pas',
        withdrawn: 'Vous avez retiré votre question à {name}',
        expired: 'Aucune réponse de {name}',
    },
    withdraw: 'Retirer la question',
    suggests: '{name} propose de demander à {other}.',
    withoutCustomer:
        '{name} ne peut pas voir ce client : seule votre question part.',
    askOther: 'Demander à {name}',
    setting: {
        title: 'Questions via Ora',
        hint: 'Un collègue peut vous poser une question via Ora. Vous seuls la voyez tous les deux.',
        label: 'Mes collègues peuvent me poser des questions',
        saved: 'Enregistré.',
    },
    asksYou: 'vous demande',
    searchTeam: 'Rechercher dans l’équipe',
    yours: 'Votre question',
    here: 'La réponse s’affichera ici.',
    withdrawShort: 'Retirer',
    status: {
        waiting: 'En attente',
        answered: 'Répondu',
        unknown: 'Ne sait pas',
        expired: 'Sans réponse',
        withdrawn: 'Retirée',
    },
};

export default colleagueQuestions;
