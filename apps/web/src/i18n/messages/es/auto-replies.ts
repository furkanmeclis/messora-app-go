import type { Messages } from '../en';

const autoReplies: Messages['autoReplies'] = {
    notice: {
        title: 'La detección puede equivocarse',
        text: 'WhatsApp no indica que un mensaje se envió automáticamente; Messora lo deduce a partir de señales. Un mensaje real de un cliente puede tomarse por automático y uno automático puede pasar desapercibido. El equipo puede corregir cada marca en el chat con un clic.',
    },
    scope: {
        label: 'Ajustes para',
        all: 'Todos los números',
        own: 'ajustes propios',
        shared: 'Este número usa los ajustes comunes. Si cambia y guarda algo aquí, tendrá ajustes propios.',
        overridden:
            'Este número tiene ajustes propios; los cambios en los comunes no le afectan.',
        reset: 'Usar los ajustes comunes',
        resetConfirm:
            'Los ajustes propios de este número se eliminan y se aplican los comunes.',
        resetDone: 'El número usa ahora los ajustes comunes',
    },
    title: 'Detección de respuestas automáticas',
    description:
        'Para los mensajes de bienvenida y de ausencia que la aplicación WhatsApp Business de los clientes envía por sí sola.',
    saved: 'Ajustes de respuestas automáticas guardados',
    mode: {
        label: 'Qué hacer',
        off: {
            title: 'Desactivado',
            hint: 'No se marca ningún mensaje.',
        },
        onlyLabel: {
            title: 'Solo marcar',
            hint: 'El chat muestra la etiqueta «Respuesta automática» y el cliente no cuenta como en espera; nada más cambia.',
        },
        apply: {
            title: 'Marcar y aplicar efectos',
            hint: 'También se aplican los efectos elegidos abajo.',
        },
    },
    detection: {
        title: 'Señales',
        hint: 'Las respuestas a botones y listas, las reacciones, los archivos y las bajas nunca cuentan como automáticas.',
    },
    signals: {
        timing: {
            title: 'Respuesta inmediata',
            hint: 'La respuesta llegó estos segundos después de la entrega de nuestro mensaje.',
        },
        phrase: {
            title: 'Frase típica',
            hint: 'El mensaje contiene una frase de la lista de abajo.',
        },
        repeated: {
            title: 'El mismo texto otra vez',
            hint: 'La misma persona ya envió el mismo texto (20 caracteres o más).',
        },
        not_read: {
            title: 'Nuestro mensaje aún no se había leído',
            hint: 'La respuesta llegó en dos minutos, antes de que se leyera nuestro mensaje. Ocurre igual con quienes desactivaron la confirmación de lectura.',
        },
        from: 'Desde (s)',
        to: 'Hasta (s)',
    },
    sensitivity: {
        title: 'Cuántas señales deben coincidir',
        hint: 'Un número bajo encuentra más mensajes automáticos, pero también puede marcar a clientes reales. Recomendado: 2.',
        one: 'Con una sola señal es probable que se marquen mensajes reales de clientes.',
    },
    phrases: {
        title: 'Frases',
        hint: 'Escriba texto sencillo. Las mayúsculas, los acentos y la puntuación no importan, y la última palabra puede continuar.',
        add: 'Nueva frase',
        addButton: 'Añadir',
        exists: 'Esta frase ya está en la lista.',
        short: 'Escriba al menos 3 letras o cifras.',
        own: 'Sus frases',
        remove: 'Quitar «{phrase}»',
        removed: 'Quitadas: {count}',
        restore: 'Restaurar',
    },
    effects: {
        title: 'Efectos',
        hint: 'El siguiente mensaje real de la persona siempre cuenta con normalidad.',
        unread: {
            title: 'No cuenta como no leído',
            hint: 'Tampoco aparece entre quienes esperan respuesta.',
        },
        notifications: {
            title: 'Sin notificaciones',
            hint: 'Nadie del equipo recibe un aviso.',
        },
        campaign: {
            title: 'No es una respuesta a la campaña',
            hint: 'Los resultados de la campaña los muestran aparte.',
        },
        automation: {
            title: 'La IA y las automatizaciones no responden',
            hint: 'El mensaje no inicia ninguna automatización.',
        },
        tag: {
            title: 'Etiquetar el contacto',
            hint: 'Elija una etiqueta o escriba una nueva. Solo sirve para informar y filtrar; no impide ningún envío.',
            noAccess:
                'Para ver las etiquetas se necesita acceso a los contactos.',
        },
    },
    ai: {
        title: 'Preguntar a la IA en caso de duda',
        enabled: 'Que la IA valore los mensajes dudosos',
        notice: 'Cada pregunta gasta créditos de IA y los últimos mensajes de la conversación se envían a su proveedor de IA. Solo se pregunta por mensajes con algunas señales, pero no suficientes. Si la IA duda, no responde o no hay crédito, el mensaje cuenta como real.',
        limit: 'Límite mensual (mensajes)',
        used: '{count} mensaje consultado este mes.|{count} mensajes consultados este mes.',
        unavailable:
            'La IA está desactivada en el espacio de trabajo; no se pregunta nada hasta activarla.',
        settings: 'Ajustes de IA',
        shared: 'El ajuste de la IA y su límite mensual son comunes a todos los números; cámbielos en «Todos los números».',
    },
    preview: {
        title: 'Vista previa',
        hint: 'Qué mensajes de los últimos 7 días marcarían los ajustes de esta página. Funciona sin guardar y no cambia nada.',
        run: 'Ver vista previa',
        result: 'Se marcarían {marked} de {checked} mensajes.',
        undecided:
            '{count} mensaje tiene solo algunas señales; si la IA está activada, se le pregunta.|{count} mensajes tienen solo algunas señales; si la IA está activada, se le pregunta.',
        truncated:
            'Hay muchos mensajes, por lo que solo se revisaron los más recientes.',
        stale: 'Los ajustes han cambiado; vuelva a ver la vista previa para el resultado actual.',
        hidden: 'Para ver los textos se necesita acceso a todas las conversaciones.',
        open: 'Abrir conversación',
    },
    recount: {
        title: 'Volver a contar campañas anteriores',
        hint: 'Separa las respuestas automáticas de las respuestas a campañas de los últimos 30 días. Solo cambian las campañas con horas de entrega conocidas; no se avisa a nadie ni se inicia ninguna automatización.',
        run: 'Volver a contar',
        confirm:
            'El número de respuestas de las campañas puede cambiar. No se puede deshacer en conjunto; puede corregir cada mensaje en el chat.',
        needsEffect:
            'Active primero «No es una respuesta a la campaña» y guarde.',
        done: '{checked} respuestas revisadas; {changed} eran automáticas y ya no cuentan.',
        unreliable: 'Sin cambios por faltar horas de entrega: {names}',
        more: 'Quedan respuestas por revisar; vuelva a iniciarlo.',
    },
    chat: {
        label: 'Respuesta automática',
        why: 'Por qué está marcado',
        reasons: {
            timing: 'Llegó {count} s después de la entrega de su mensaje',
            timingPlain: 'Llegó justo después de la entrega de su mensaje',
            phrase: 'Contiene «{phrase}»',
            phrasePlain: 'Contiene una frase típica',
            repeated: 'Esta persona ya envió el mismo texto',
            not_read: 'Su mensaje aún no se había leído',
            ai: 'La IA lo consideró automático',
            agent: 'Lo indicó un miembro del equipo',
            same_text: 'El equipo ya marcó el mismo texto de esta persona',
        },
        guess: 'Es una suposición y puede ser errónea.',
        settings: 'Ajustes de respuestas automáticas',
        markReal: 'Mensaje real',
        markAutomatic: 'Marcar como respuesta automática',
        markedReal: 'Corregido como mensaje real',
        markedAutomatic: 'Marcado como respuesta automática',
    },
    campaign:
        '{count} persona envió una respuesta automática; no cuenta como respuesta.|{count} personas enviaron una respuesta automática; no cuentan como respuestas.',
};
export default autoReplies;
