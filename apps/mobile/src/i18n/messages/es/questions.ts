import type { Messages } from '../en';

const questions: Messages['questions'] = {
    title: 'Preguntas sin respuesta',
    search: 'Buscar preguntas',
    times: 'en {count} conversación|en {count} conversaciones',
    answer: 'Añadir la respuesta',
    question: 'Pregunta',
    answerText: 'Respuesta',
    conversation: 'Abrir la conversación',
    writtenBy: 'Escrita por {name}.',
    empty: {
        open: 'No hay preguntas sin respuesta',
        waiting: 'No hay respuestas pendientes de aprobación',
        closed: 'No hay preguntas cerradas',
    },
    hint: 'Lo que preguntaron los clientes y tu IA no supo responder. Añade la respuesta una vez y la sabrá desde entonces. No se envía ningún mensaje a los clientes. Se quitan teléfonos, correos y enlaces; las preguntas se guardan 180 días.',
    show: {
        open: 'Abiertas',
        waiting: 'Pendientes de aprobación',
        closed: 'No hacen falta',
    },
    showLabel: 'Qué preguntas',
    waits: 'Pendiente de aprobación',
    refused: 'Respuesta rechazada',
    review: 'Revisar',
    close: 'No hace falta',
    closed: 'Cerrada. Seguirá así aunque se vuelva a preguntar.',
    reopen: 'Volver a abrir',
    reopened: 'La pregunta vuelve a estar abierta.',
    scope: '¿Para quién es esta respuesta?',
    general: 'Para todos los que pregunten',
    customer: 'Solo para este cliente',
    customerHint:
        'Una respuesta para un solo cliente no se añade a la base de conocimiento. Escríbele en la conversación.',
    check: 'Comprobar',
    checkTitle: 'Lo que se añadirá',
    checkHint:
        'Tu IA se lo dirá a cada cliente que pregunte. Ahora no se envía nada.',
    goesTo: 'Lista: {list}',
    needsApproval:
        'Tu respuesta se añadirá cuando la apruebe alguien que gestiona la base de conocimiento.',
    add: 'Añadir a la base de conocimiento',
    send: 'Enviar para aprobación',
    added: 'Respuesta añadida. Tu IA ya la sabe.',
    sent: 'La respuesta se envió para aprobación.',
    unusedBy:
        'Estos perfiles de IA no buscan en esta lista: {profiles}. Actívala para que usen la respuesta.',
    approve: 'Aprobar y añadir',
    reject: 'Rechazar',
    reason: 'Motivo (lo ve quien la escribió)',
    rejected: 'Respuesta rechazada. La pregunta sigue en la lista.',
    rejectedBecause: 'La última respuesta fue rechazada: {reason}',
    withdraw: 'Retirar mi respuesta',
    withdrawn: 'Tu respuesta se retiró.',
    warnings: {
        price: 'Parece que hay un precio. Si cambia, tendrás que cambiar también la respuesta.',
        date: 'Parece que hay una fecha. Cuando pase, la respuesta será incorrecta.',
        personal:
            'Parece que hay datos personales (nombre, teléfono o correo). Quítalos si son de un cliente.',
    },
    nobody: 'Antiguo miembro',
};
export default questions;
