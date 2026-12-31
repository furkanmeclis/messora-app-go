import type { Messages } from '../en';

const questions: Messages['questions'] = {
    title: 'Questions sans réponse',
    search: 'Rechercher une question',
    times: 'dans {count} conversation|dans {count} conversations',
    answer: 'Ajouter la réponse',
    question: 'Question',
    answerText: 'Réponse',
    conversation: 'Ouvrir la conversation',
    writtenBy: 'Écrite par {name}.',
    empty: {
        open: 'Aucune question sans réponse',
        waiting: 'Aucune réponse en attente d’approbation',
        closed: 'Aucune question fermée',
    },
    hint: 'Ce que des clients ont demandé et que votre IA n’a pas su répondre. Ajoutez la réponse une fois, elle la connaîtra ensuite. Aucun message n’est envoyé aux clients. Les numéros de téléphone, adresses e-mail et liens sont retirés ; les questions sont conservées 180 jours.',
    show: {
        open: 'Ouvertes',
        waiting: 'En attente d’approbation',
        closed: 'Inutiles',
    },
    showLabel: 'Quelles questions',
    waits: 'En attente d’approbation',
    refused: 'Réponse refusée',
    review: 'Examiner',
    close: 'Inutile',
    closed: 'Fermée. Elle le reste si elle est posée à nouveau.',
    reopen: 'Rouvrir',
    reopened: 'La question est rouverte.',
    scope: 'Pour qui est cette réponse ?',
    general: 'Pour tous ceux qui demandent',
    customer: 'Pour ce client uniquement',
    customerHint:
        'Une réponse propre à un client n’entre pas dans la base de connaissances. Écrivez-lui dans la conversation.',
    check: 'Vérifier',
    checkTitle: 'Ce qui sera ajouté',
    checkHint:
        'Votre IA le dira à chaque client qui le demande. Rien n’est envoyé maintenant.',
    goesTo: 'Liste : {list}',
    needsApproval:
        'Votre réponse sera ajoutée dès qu’une personne qui gère la base de connaissances l’aura approuvée.',
    add: 'Ajouter à la base de connaissances',
    send: 'Envoyer pour approbation',
    added: 'La réponse a été ajoutée. Votre IA la connaît maintenant.',
    sent: 'La réponse a été envoyée pour approbation.',
    unusedBy:
        'Ces profils IA ne cherchent pas dans cette liste : {profiles}. Activez-la pour eux afin qu’ils utilisent la réponse.',
    approve: 'Approuver et ajouter',
    reject: 'Refuser',
    reason: 'Motif (visible par l’auteur)',
    rejected: 'La réponse a été refusée. La question reste dans la liste.',
    rejectedBecause: 'La dernière réponse a été refusée : {reason}',
    withdraw: 'Retirer ma réponse',
    withdrawn: 'Votre réponse a été retirée.',
    warnings: {
        price: 'Un prix semble y figurer. S’il change, vous devrez aussi changer la réponse.',
        date: 'Une date semble y figurer. Une fois passée, la réponse sera fausse.',
        personal:
            'Des données personnelles semblent y figurer (nom, téléphone ou e-mail). Retirez-les si ce sont celles d’un client.',
    },
    nobody: 'Ancien membre',
};
export default questions;
