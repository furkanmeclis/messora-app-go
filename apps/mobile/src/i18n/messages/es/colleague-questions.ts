import type { Messages } from '../en';

/** Questions between two members through Ora (docs/ASSISTANT.md). */
const colleagueQuestions: Messages['colleagueQuestions'] = {
    title: 'Preguntas de colegas',
    count: '{count} pregunta de colegas|{count} preguntas de colegas',
    asks: '{name} tiene una pregunta para usted',
    minimize: 'Minimizar',
    answer: 'Su respuesta',
    send: 'Enviar',
    sent: '{name} recibe su respuesta.',
    dontKnow: 'No lo sé',
    suggest: 'Proponer a otra persona',
    nobody: 'No hay nadie más.',
    private:
        'Solo usted y {name} ven la pregunta y su respuesta. Escriba solo lo que {name} puede saber.',
    about: 'Sobre {name}',
    hidden: 'Se refiere a un cliente que usted no puede ver.',
    mine: {
        waiting: 'Preguntó a {name}. La respuesta aparecerá aquí.',
        answered: '{name} respondió',
        unknown: '{name} no lo sabe',
        withdrawn: 'Retiró su pregunta a {name}',
        expired: 'No llegó respuesta de {name}',
    },
    withdraw: 'Retirar la pregunta',
    suggests: '{name} propone preguntar a {other}.',
    withoutCustomer:
        '{name} no puede ver a este cliente: solo se envía su pregunta.',
    askOther: 'Preguntar a {name}',
    setting: {
        title: 'Preguntas a través de Ora',
        hint: 'Un colega puede pedir a Ora que le pregunte algo. Solo lo ven ustedes dos.',
        label: 'Mis colegas pueden preguntarme',
        saved: 'Guardado.',
    },
    asksYou: 'le pregunta',
    searchTeam: 'Buscar en el equipo',
    yours: 'Su pregunta',
    here: 'La respuesta aparecerá aquí.',
    withdrawShort: 'Retirar',
    status: {
        waiting: 'En espera',
        answered: 'Respondida',
        unknown: 'No lo sabe',
        expired: 'Sin respuesta',
        withdrawn: 'Retirada',
    },
};

export default colleagueQuestions;
