import type { Messages } from '../en';

const agents: Messages['agents'] = {
    title: 'Agentes de IA',
    description:
        'Cómo se comporta la IA en cada número de WhatsApp: sus instrucciones, modelo y traspaso.',
    empty: 'Aún no hay agentes de IA',
    emptyHint: 'Un agente vincula la IA a un número. Cree uno en el panel web.',
    select: 'Seleccione un agente para ver su configuración.',
    status: { active: 'Activo', paused: 'En pausa' },
    active: 'Activo',
    activeHint: 'Los agentes en pausa no responden ni sugieren respuestas.',
    companyDefault: 'Predeterminado de la empresa',
    systemAI: 'Messora AI',
    noNumber: 'Sin número',
    number: 'Número de WhatsApp',
    model: 'Modelo',
    autoReply: 'Responder automáticamente',
    autoReplyOn: 'Responde a los clientes por sí solo',
    autoReplyOff: 'Solo sugiere respuestas al equipo',
    warnings: {
        disclosure_off:
            'La IA no indica que es una IA. Los clientes pueden creer que hablan con una persona.',
        no_number: 'Aún no está vinculado a un número.',
    },
    instructions: 'Instrucciones',
    instructionsHint:
        'Quién es la IA, qué sabe del negocio y su tono. Las reglas de la plataforma (traspaso, identificación como IA, recogida de datos) se añaden automáticamente.',
    instructionsEmpty: 'Aún no hay instrucciones.',
    editInstructions: 'Editar instrucciones',
    tokens: '≈ {count} tokens',
    saved: 'Agente guardado.',
    handoff: 'Traspaso a una persona',
    onRequest: 'Cuando el cliente pide hablar con una persona (siempre)',
    onLowConfidence: 'Cuando la confianza es inferior a {value}',
    onNoAnswer: 'Cuando la IA no puede responder',
    onUnauthorized: 'Cuando una acción no está permitida',
    criticalIntents: 'Siempre para: {intents}',
    takeover: {
        off: 'Se detiene cuando una persona toma el control',
        suggest: 'Sigue sugiriendo respuestas tras la toma de control',
    },
    dataCollection: 'Recogida de información',
    dataOff: 'No recoge información',
    dataFields: '{count} campo|{count} campos',
    actions: 'Acciones permitidas',
    actionsNone: 'Ninguna acción',
    actionKinds: {
        create_contact: 'Crear contactos',
        update_contact_fields: 'Actualizar campos de contacto',
        add_tag: 'Añadir etiquetas',
        assign_conversation: 'Asignar conversaciones',
        add_internal_note: 'Añadir notas internas',
        automation: 'Ejecutar una automatización',
    },
    disclosure: 'Indicar que es una IA',
    disclosureModes: {
        always_first_message: 'En el primer mensaje',
        on_question: 'Cuando se le pregunta',
        off: 'Nunca',
    },
    webOnly:
        'El modelo, el traspaso, la recogida de datos y las acciones se editan en el panel web.',
    conversation: {
        title: 'IA en esta conversación',
        modes: {
            off: 'Desactivada',
            suggest: 'Sugerir respuestas',
            auto_reply: 'Responder automáticamente',
            awaiting_approval: 'Redactar respuestas para aprobar',
        },
        hints: {
            off: 'Sin IA en esta conversación.',
            suggest: 'La IA redacta respuestas para el equipo.',
            auto_reply: 'La IA responde al cliente.',
            awaiting_approval:
                'La IA redacta respuestas que un miembro del equipo aprueba antes de enviarlas.',
        },
        changed: 'Modo de IA cambiado.',
        unavailable:
            'La IA no puede funcionar aquí: está desactivada, el número no tiene un agente activo o la IA está desactivada para el contacto.',
    },
};
export default agents;
