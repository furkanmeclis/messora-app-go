import type { Messages } from '../en';

/** Reviews of the team's answers (docs/ANSWER_REVIEWS.md). */
const answerReviews: Messages['answerReviews'] = {
    title: 'Evaluación de respuestas',
    description:
        'Sugerencias sobre respuestas concretas a clientes, cada una con su motivo. Sin puntuación y sin comparar personas.',
    off: 'En este espacio de trabajo no se evalúan las respuestas.',
    offKept:
        'Ya no se evalúan las respuestas. Sus evaluaciones anteriores siguen aquí hasta que se eliminen.',
    view: {
        label: 'Vista',
        mine: 'Mis evaluaciones',
        topics: 'Temas',
        objections: 'Objeciones',
        settings: 'Ajustes',
    },
    mine: {
        empty: 'Todavía no hay evaluaciones',
        emptyHint:
            'Una evaluación aparece aquí un tiempo después de que responda a un cliente. Usted la lee antes que nadie.',
        new: 'Nueva',
        copy: 'Descargar mis datos',
        more: 'Mostrar más',
        private: 'Al principio solo las ve usted.',
    },
    topic: {
        price: 'Precio',
        product: 'Producto',
        stock: 'Existencias',
        delivery: 'Entrega',
        order: 'Pedido',
        return: 'Devolución',
        payment: 'Pago',
        appointment: 'Cita',
        hours: 'Horario',
        support: 'Soporte',
        other: 'Otro',
    },
    helped: {
        label: 'Pregunta del cliente',
        yes: 'Respondida',
        partly: 'Respondida en parte',
        no: 'Sin responder',
        unknown: 'Desconocido',
    },
    tone: {
        label: 'Tono',
        fits: 'Adecuado',
        adjust: 'Puede ser más claro',
        unknown: 'Desconocido',
    },
    facts: {
        label: 'Base de conocimientos',
        agrees: 'Coincide',
        contradicts: 'Se contradice',
        unknown: 'Desconocido',
        none: 'No hay ninguna fuente con la que compararla, por eso no se dice nada al respecto.',
        sources: 'Fuente: {titles}',
    },
    answer: 'Su respuesta',
    theirAnswer: 'La respuesta',
    suggestion: 'La sugerencia de Ora',
    open: 'Abrir la conversación',
    hidden: 'Ya no puede ver esta conversación.',
    objection: {
        action: 'No estoy de acuerdo',
        title: '¿Por qué no está de acuerdo?',
        hint: 'Una persona lee su motivo y esta evaluación, y decide. Si le da la razón, la evaluación se elimina.',
        reason: 'Su motivo',
        send: 'Enviar',
        sent: 'Enviado. Decide una persona.',
        waiting: 'No está de acuerdo. Decide una persona.',
        yours: 'Su motivo: {text}',
        kept: 'La evaluación se mantiene: {note}',
    },
    topics: {
        empty: 'Todavía no hay temas',
        emptyHint:
            'Un tema aparece cuando al menos tres conversaciones de los últimos 30 días tienen lo mismo en común y sus autores han leído las evaluaciones.',
        off: 'Los temas están desactivados. Un propietario o administrador puede activarlos en los ajustes.',
        incomplete: 'Una parte de la pregunta queda abierta',
        contradicts: 'Hay respuestas que contradicen la base de conocimientos',
        wording: 'La redacción puede ser más clara',
        count: '{count} conversación|{count} conversaciones',
        look: 'Mire estas conversaciones:',
        privacy:
            'Aquí se trata de temas. No se indica quién escribió las respuestas.',
    },
    objections: {
        empty: 'No hay objeciones pendientes',
        emptyHint:
            'Cuando un miembro no está de acuerdo con una evaluación, usted decide aquí.',
        reason: 'Motivo del desacuerdo',
        accept: 'Dar la razón y eliminar la evaluación',
        refuse: 'Mantener la evaluación',
        why: '¿Por qué se mantiene la evaluación?',
        note: 'Su motivo',
        noteHint: 'El miembro lo lee.',
        accepted: 'La evaluación se ha eliminado.',
        refused: 'La evaluación se mantiene. El miembro leerá su motivo.',
        pill: 'En desacuerdo',
    },
    settings: {
        enabled: 'Evaluar las respuestas del equipo',
        enabledHint:
            'Desactivado de forma predeterminada. Al activarlo se informa a todo el equipo. Las respuestas anteriores nunca se evalúan.',
        managers: 'Mostrar temas a los responsables',
        managersHint:
            'Un segundo paso. Los responsables ven temas, no personas, y solo de evaluaciones que sus autores han leído. Vale para las respuestas a partir de ahora.',
        legal: 'Evaluar el trabajo de empleados puede conllevar obligaciones legales propias, como informarles o consultar a sus representantes. El texto de abajo es un borrador.',
        unavailable:
            'Messora aún no ha habilitado la evaluación de respuestas.',
        region: 'En su región, Messora debe permitirlo primero para su empresa. Escriba a soporte.',
        credits:
            'Las evaluaciones consumen créditos de Ora: como máximo 10 respuestas por persona y 200 por empresa al día.',
        confirmOn: '¿Activar e informar al equipo?',
        confirmManagers:
            '¿Mostrar temas a los responsables e informar al equipo?',
        confirm: 'Activar',
        on: 'Activado. Se ha informado al equipo.',
        saved: 'Guardado.',
        legalTitle: 'Pida asesoramiento jurídico antes de activarlo',
    },
    about: {
        title: 'Qué se evalúa, para qué y durante cuánto tiempo',
        purpose: 'Mejorar las respuestas a los clientes.',
        scope: 'Respuestas de texto, una a una, que los miembros escriben a clientes después de la activación. Ora (IA) mira si la pregunta quedó respondida, si el tono es adecuado y si la respuesta contradice la base de conocimientos aprobada.',
        never: 'Puntuaciones, estrellas, clasificaciones, comparación de personas, conclusiones sobre el ánimo o la personalidad, avisos o sanciones automáticos.',
        private:
            'Solo quien escribió la respuesta. Si no está de acuerdo con una evaluación, quienes deciden ven solo esa.',
        managers:
            'Primero quien escribió la respuesta. Después, los responsables ven un resumen por temas sin nombres.',
        keep: 'Se conserva {days} días y luego se elimina. También desaparece con el cliente, la conversación, su pertenencia al equipo o la empresa.',
        rights: 'Usted lee cada evaluación primero, puede oponerse y descargar todas las suyas. Sobre su objeción decide una persona.',
        since: 'Activado desde el {date}.',
        heads: {
            keep: 'Duración',
            purpose: 'Finalidad',
            scope: 'Alcance',
            never: 'Nunca',
            who: 'Quién la ve',
            rights: 'Sus derechos',
        },
    },
};

export default answerReviews;
