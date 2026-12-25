import type { Messages } from '../en';

const quickReplies: Messages['quickReplies'] = {
    title: 'Respuestas rápidas',
    description:
        'Respuestas que todo el equipo inserta con "/" en la bandeja de entrada.',
    add: 'Nueva respuesta rápida',
    empty: 'Aún no hay respuestas rápidas',
    emptyHint:
        'Crea una y cualquier persona del equipo podrá escribir "/" en una conversación para usarla.',
    shortcut: 'Atajo',
    shortcutHint:
        'Se escribe después de "/". Letras, dígitos, - y _; único en el espacio de trabajo.',
    titleField: 'Título',
    body: 'Texto de la respuesta',
    updated: 'Último cambio',
    contactName: 'Nombre del cliente',
    agentName: 'Nombre de quien responde',
    preview: 'Vista previa',
    sampleContact: 'Ana',
    attached: 'Archivo adjunto',
    attachment: 'Adjunto',
    attachmentNone: 'Sin archivo',
    edit: 'Editar respuesta rápida',
    create: 'Nueva respuesta rápida',
    remove: 'Eliminar',
    deleteTitle: '¿Eliminar esta respuesta rápida?',
    deleteBody: '"/{shortcut}" dejará de ofrecerse al equipo.',
    created: 'Respuesta rápida creada.',
    saved: 'Respuesta rápida guardada.',
    deleted: 'Respuesta rápida eliminada.',
    readOnly:
        'Solo propietarios, administradores y gerentes pueden cambiar las respuestas rápidas.',
    pickerLabel: 'Respuestas rápidas',
    manage: 'Editar las respuestas rápidas',
    pickerNone: 'Ninguna respuesta rápida empieza por "/{query}".',
    pickerManage: 'Gestionar respuestas rápidas',
    truncated:
        'La respuesta se acortó a 1024 caracteres porque se envía con un archivo.',
    pickerHint: 'Intro para usar',
    unknownVariable:
        '{names} llegaría al cliente tal cual. Solo se pueden usar {{contact.name}} y {{agent.name}}; añádalos con los botones de arriba.',
};

export default quickReplies;
