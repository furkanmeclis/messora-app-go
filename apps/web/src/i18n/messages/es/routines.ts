import type { Messages } from '../en';

/** What Ora does by itself, remembers and suggests (docs/ASSISTANT.md). */
const routines: Messages['routines'] = {
    title: 'Lo que Ora hace por sí sola',
    subtitle:
        'Lo que Ora hace por su cuenta para usted. Lee y prepara; nada se envía ni se cambia sin su aprobación.',
    back: 'Volver a Ora',
    link: 'Lo que Ora hace por sí sola',
    settingsLink: 'Ajustes de Ora',
    empty: 'Ora todavía no hace nada por su cuenta.',
    emptyHint:
        'Añada algo abajo o escriba a Ora: «Hazme un resumen cada día laborable a las 10».',
    everyDay: 'Todos los días',
    weekdays: 'De lunes a viernes',
    at: '{days} a las {time}',
    zone: 'Zona horaria: {zone}',
    next: 'Próxima vez: {when}',
    kinds: {
        summary: 'Resumen de la noche',
        suggestions: 'Sugerencias para los perfiles de IA',
        task: 'Tarea propia',
    },
    kindHints: {
        summary:
            'Qué respondió la IA, dónde tuvo dificultades, quién sigue esperando y qué preguntas quedaron abiertas. En los días tranquilos no hay resumen.',
        suggestions:
            'Mira las preguntas que la IA no supo responder y las respuestas de su equipo, y propone textos para los perfiles de IA. Usted decide sobre cada uno.',
        task: 'Describa con sus palabras qué debe hacer Ora cada vez.',
    },
    add: 'Añadir',
    addTitle: 'Añadir: {kind}',
    edit: 'Cambiar',
    editTitle: 'Cambiar: {kind}',
    save: 'Guardar',
    name: 'Nombre',
    instructions: '¿Qué debe hacer Ora?',
    instructionsHint:
        'Por ejemplo: Enumera los tickets abiertos y di cuáles son urgentes.',
    days: 'Días',
    time: 'Hora',
    timezone: 'Zona horaria',
    chooseDay: 'Elija al menos un día.',
    cost: 'Unos {run} créditos de IA cada vez, unos {month} al mes.',
    costUnknown: 'No se sabe cuántos créditos de IA usa.',
    costMeasured: 'Medido en las últimas ejecuciones de su espacio de trabajo.',
    costNote:
        'Cuando quedan pocos créditos, esto se detiene primero: el resto se reserva para los perfiles de IA que responden a los clientes.',
    added: 'Añadido.',
    saved: 'Guardado.',
    deleted: 'Eliminado.',
    pause: 'Pausar',
    start: 'Volver a iniciar',
    runNow: 'Ejecutar ahora',
    started: 'Iniciado. El resultado aparecerá aquí.',
    delete: 'Eliminar',
    deleteTitle: '¿Eliminar?',
    deleteBody:
        'Ora deja de hacerlo y se eliminan sus ejecuciones anteriores. El chat en el que escribió se conserva.',
    status: {
        active: 'Activo',
        paused: 'En pausa',
        stopped: 'Detenido',
    },
    stop: {
        no_access: 'Detenido: su rol ya no lo permite.',
        failing:
            'Detenido: falló tres veces seguidas. Vuelva a iniciarlo para probar otra vez.',
    },
    runs: 'Últimas ejecuciones',
    noRuns: 'Todavía no se ha ejecutado.',
    runStatus: {
        queued: 'Iniciando',
        running: 'En curso',
        done: 'Terminado',
        nothing: 'Nada que comunicar',
        missed: 'Perdido',
        skipped: 'Omitido',
        failed: 'Fallido',
    },
    credits: '{credits} créditos',
    openChat: 'Abrir en el chat',
    waits: 'Un cambio espera su aprobación',
    openSummary: 'Abrir el resumen',
    why: {
        missed: 'Messora no estaba disponible a esa hora. No se recupera después.',
        AI_CREDITS_LOW:
            'Quedan pocos créditos de IA: el resto se reserva para los perfiles que responden a los clientes.',
        AI_CREDITS_EXHAUSTED: 'Los créditos de IA se han agotado.',
        AI_DISABLED: 'La IA está desactivada en el espacio de trabajo.',
        ASSISTANT_NOT_CONFIGURED:
            'Ora no tiene un modelo de IA en este momento.',
        NOT_IN_PLAN: 'Ora no está en su plan en este momento.',
        READ_ONLY: 'El espacio de trabajo es de solo lectura.',
        NO_ACCESS: 'Su rol ya no lo permite.',
        LOST: 'Se interrumpió.',
        other: 'Algo salió mal.',
    },
    summary: {
        title: 'Resumen',
        period: '{from} – {to}',
        comment: 'Comentario de Ora',
        counted:
            'Las cifras las cuenta Messora; el comentario lo escribe la IA.',
        reasons: 'Por qué transfirió la IA',
        questions: 'Lo que no supo responder',
        asked: '{count} conversación|{count} conversaciones',
        conversations: 'en {count} conversación|en {count} conversaciones',
        since: 'la más larga desde {when}',
        close: 'Cerrar',
    },
    items: {
        waiting: 'Clientes que esperan respuesta',
        unanswered: 'Preguntas sin respuesta',
        handovers: 'Conversaciones transferidas',
        team_silent: 'Preguntas que su equipo no respondió a tiempo',
        ai_replies: 'Respuestas de la IA',
    },
    personal: {
        title: 'Ajustes de Ora',
        subtitle:
            'Solo usted ve esta página. Nadie más la lee, ni siquiera los administradores de su espacio de trabajo.',
        memoryTitle: 'Memoria',
        memoryHint:
            'Ora recuerda entre chats cómo le gusta trabajar, por ejemplo «responde breve». Antes de recordar algo, se lo pregunta. No se guardan datos de clientes, contraseñas, salud ni otros datos sensibles.',
        memoryLabel: 'Recordar mis preferencias',
        memoryOff:
            'Mientras está desactivada, no se añade nada y nada de lo siguiente se usa.',
        empty: 'No se recuerda nada.',
        add: 'Añadir una preferencia',
        placeholder: 'Por ejemplo: Dame las listas como tablas',
        edit: 'Corregir',
        remove: 'Olvidar',
        removeAll: 'Olvidar todo',
        removeAllTitle: '¿Olvidar todo?',
        removeAllBody: 'Se elimina todo lo que Ora recuerda de usted.',
        removed: 'Olvidado.',
        greetingTitle: 'Saludo',
        greetingHint:
            'Cuando vuelve después de 30 minutos, Ora nombra lo que tiene pendiente: preguntas de colegas, cambios que esperan su aprobación, archivos terminados. Cada cosa una vez al día, y nada cuando no hay nada pendiente.',
        greetingLabel: 'Saludarme después de una pausa',
    },
    greeting: {
        title: 'Bienvenido de nuevo',
        question:
            'Un colega espera su respuesta|{count} preguntas de colegas esperan su respuesta',
        approval:
            'Un cambio espera su aprobación|{count} cambios esperan su aprobación',
        file: 'Un archivo está listo|{count} archivos están listos',
        close: 'Cerrar',
        off: 'No saludarme',
        offDone:
            'Ora ya no le saluda. Puede volver a activarlo en los ajustes de Ora.',
    },
    suggestions: {
        title: 'Sugerencias para los perfiles de IA',
        subtitle:
            'Ora propone textos a partir de las respuestas de su propio equipo. Nada cambia hasta que aplique uno.',
        link: 'Sugerencias de Ora',
        empty: 'No hay sugerencias.',
        emptyHint:
            'Active «Sugerencias para los perfiles de IA» en lo que Ora hace por sí sola. Ora mirará entonces las preguntas que la IA no supo responder.',
        question: 'Los clientes preguntaron',
        asked: '{count} conversación|{count} conversaciones',
        current: 'Ahora',
        new: 'Con la sugerencia',
        edit: 'Editar',
        removedText: 'Quitado: {text}',
        sources: 'Basado en estas conversaciones',
        noSources: 'No puede leer las conversaciones en las que se basa.',
        openConversation: 'Abrir la conversación',
        apply: 'Aplicar',
        applied: 'Aplicado a «{name}».',
        dismiss: 'Rechazar',
        dismissed: 'Rechazado. Las mismas preguntas no se volverán a sugerir.',
        undo: 'Deshacer',
        undone: 'Vuelven las instrucciones anteriores.',
        cannotUndo:
            'Las instrucciones cambiaron desde entonces, así que no se puede deshacer.',
        decided: '{name}, {when}',
        status: {
            open: 'Nueva',
            applied: 'Aplicada',
            dismissed: 'Rechazada',
            undone: 'Deshecha',
        },
        open: '{count} nueva|{count} nuevas',
        earlier: 'Anteriores',
    },
};

export default routines;
