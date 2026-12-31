import type { Messages } from '../en';

const clickfix: Messages['clickfix'] = {
<<<<<<< HEAD
    suggest: {
        title: '¿Quieres reunir las solicitudes de soporte en un solo lugar?',
        line: '¿Necesitas una bandeja de soporte completa? ClickFix se conecta a Messora sin escribir código.',
        price: 'La conexión es gratuita; un plan de Messora es de pago.',
        open: 'Ver la conexión',
        dismiss: 'Ocultar la sugerencia de ClickFix',
    },
=======
>>>>>>> origin/main
    connect: {
        metaTitle: 'Conectar ClickFix',
        title: 'ClickFix quiere conectarse a tus números de WhatsApp en Messora',
        about: 'ClickFix es una plataforma de atención al cliente asistida por IA que reúne en una sola bandeja las solicitudes de WhatsApp, correo electrónico, chat web y otros canales.',
        organization: 'Organización de ClickFix',
        organizationHint:
            'El nombre que indicó ClickFix. Apruébalo solo si iniciaste tú la conexión.',
        workspace: 'Espacio de trabajo',
        switch: 'Usar otro espacio de trabajo',
        test: 'Prueba',
        accessTitle: 'Lo que ClickFix puede hacer en los números que abras',
        access: {
            read: 'Ver las conversaciones, los mensajes, los archivos y los contactos de estos números',
            write: 'Escribir a los clientes y enviar plantillas aprobadas',
            close: 'Cerrar y reabrir conversaciones; se ve en ambos lados',
            never: 'Tus otros números, campañas, facturación y miembros permanecen cerrados.',
        },
        replaces:
            'Esta organización ya está conectada. La nueva conexión sustituye a la anterior cuando ClickFix termine la configuración.',
        planTitle: 'Tu plan no incluye esta conexión',
        planBody:
            'La conexión usa la API pública y los webhooks. Elige un plan que tenga ambos y vuelve a ClickFix.',
        planButton: 'Ver los planes',
        installTitle: 'Instala primero la extensión ClickFix',
        installBody:
            'Es gratis con un plan de pago de Messora. Tu solicitud se guarda 30 minutos; después de instalarla continúas aquí.',
        installButton: 'Abrir ClickFix en el Market',
        noNumbers:
            'Este espacio de trabajo aún no tiene un número de WhatsApp. Conecta uno y vuelve a empezar en ClickFix.',
        support: 'Las sesiones de soporte no pueden conectar aplicaciones.',
        approve: 'Conectar',
        approving: 'Conectando…',
        deny: 'Cancelar',
        redirect: 'Después vuelves a ClickFix (getclickfix.com).',
        errorTitle: 'No se pudo conectar ClickFix',
        noPermission:
            'Solo los miembros que pueden gestionar extensiones pueden conectar ClickFix. Pídeselo a un administrador de este espacio.',
        toPanel: 'Ir al panel',
    },
    numbers: {
        title: 'Números abiertos a ClickFix',
        hint: 'En estos números, los agentes de ambos lados siempre pueden escribir.',
        inUse: 'Abierto a otra conexión',
        owner: '¿Quién debe dar las respuestas automáticas?',
        ownerHint:
            'Solo un lado responde automáticamente, así un cliente nunca recibe dos respuestas. Los botones de los mensajes enviados por Messora siempre funcionan en Messora.',
        owners: { messora: 'Messora', clickfix: 'ClickFix', off: 'Nadie' },
        advanced: 'Avanzado',
        ai: 'Respuestas de la IA',
        automations: 'Automatizaciones (bienvenida, fuera de horario)',
    },
    panel: {
        title: 'Conexiones',
        empty: 'Todavía no hay ninguna organización de ClickFix conectada. Inicia la conexión en ClickFix: Canales → WhatsApp → Messora.',
        open: 'Abrir ClickFix',
        waiting: '{organization} está esperando la conexión.',
        continue: 'Continuar',
        since: 'Conectada desde el {date}',
        save: 'Guardar',
        saved: 'Guardado. Se ha avisado a ClickFix.',
        disconnect: 'Desconectar',
        disconnectTitle: '¿Desconectar {organization}?',
        disconnectBody:
            'ClickFix ya no ve ni responde las conversaciones de estos números. Tus conversaciones y mensajes se quedan en Messora, que vuelve a dar las respuestas automáticas.',
        disconnected: 'Desconectada.',
    },
    thread: {
        byClickfix: 'Respuestas automáticas de ClickFix',
        pause: 'Pausar las respuestas automáticas',
        pauseHint:
            'La IA y las automatizaciones de Messora y ClickFix guardan silencio en esta conversación.',
        resume: 'Reanudar las respuestas automáticas',
        resumeHint:
            'Las respuestas automáticas de ambos lados se detuvieron porque escribió un agente. También se reanudan solas cuando la conversación se cierra y el cliente vuelve a escribir.',
        paused: 'Las respuestas automáticas están en pausa.',
        resumed: 'Las respuestas automáticas vuelven a estar activas.',
    },
    advanced: {
        title: 'Mientras tanto ha respondido otra persona',
        body: '{author} ha escrito al cliente mientras escribías. Tu mensaje no se ha enviado.',
        send: 'Enviar de todos modos',
        back: 'Volver a mi mensaje',
    },
    authors: {
        ai: 'IA',
        automation: 'Automatización',
        phone: 'Aplicación WhatsApp Business',
    },
};

export default clickfix;
