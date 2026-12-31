import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting:
            'Tiene {count} asunto pendiente|Tiene {count} asuntos pendientes',
        calm: 'No tiene nada pendiente',
    },
    attention: {
        emptyHint: 'Aquí aparecen los pagos, tickets, errores y solicitudes.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Pagos con tarjeta fallidos',
            overdue_tickets: 'Tickets fuera de plazo',
            errors: 'Errores abiertos',
            failed_data_requests: 'Solicitudes de datos fallidas',
            workspace_deletions: 'Espacios de trabajo por eliminar',
            read_only: 'Empresas en solo lectura (impago)',
            past_due: 'Empresas con pago atrasado',
            overdue_proformas: 'Proformas vencidas',
            data_requests: 'Solicitudes de datos por aprobar',
            unmatched_transfers: 'Transferencias sin asignar',
            failed_onboardings: 'Conexiones de número fallidas',
            open_tickets: 'Tickets de soporte abiertos',
            plan_requests: 'Solicitudes de cambio de plan',
            provider_applications: 'Solicitudes de proveedores',
            pending_invoices: 'Facturas por emitir',
            trials_ending: 'Pruebas que terminan en 7 días',
            feedback: 'Comentarios sin leer',
            feedback_answers: 'Respuestas a formularios sin leer',
            feedback_to_remove: 'Textos que hay que quitar del sitio web',
            my_tickets: 'Tickets abiertos asignados a usted',
            mobile_errors: 'Errores abiertos de la app móvil',
        },
        nextDue: 'El primero: {time}',
        lastSeen: 'Última vez: {time}',
    },
    actions: {
        tickets: 'Abrir tickets',
        errors: 'Abrir errores',
        payments: 'Abrir pagos',
        subscriptions: 'Abrir suscripciones',
        review: 'Revisar',
    },
    figures: {
        signups: 'Empresas nuevas',
        messages: 'Mensajes',
        companies: 'Empresas con mensajes',
    },
    daily: {
        failed: 'No entregados',
        empty: {
            revenue: 'Sin cobros en este período',
            messages: 'Sin mensajes en este período',
            signups: 'Ninguna empresa nueva en este período',
        },
        counted: 'Los mensajes se cuentan cada 15 minutos.',
    },
    business: {
        inbound: 'Recibidos',
        outbound: 'Enviados',
        failed: 'No entregados',
    },
    setup: {
        title: 'La configuración no está completa',
        ai_key: {
            title: 'Falta la clave de IA predeterminada',
            hint: 'La IA no funciona en ninguna empresa hasta que se configure la clave.',
        },
        alert_recipients: {
            title: 'Nadie recibe las alertas',
            hint: 'Nadie recibe un correo cuando algo falla.',
        },
        backup_check: {
            title: 'No se comprueban las copias de seguridad',
            hint: 'No se sabe cuándo se hizo la última copia.',
        },
        backup_overdue: {
            title: 'La copia de seguridad está atrasada',
            hint: 'La última copia es más antigua de lo debido.',
        },
        company_details: {
            title: 'Los datos de la empresa están incompletos',
            hint: 'Las proformas se emiten sin los datos completos del vendedor.',
        },
    },
    system: {
        ok: 'Todo funciona',
        problem: 'Problema: {names}',
        unknown: 'No se pudo leer el estado del sistema',
        failedJobs: 'Tareas fallidas: {count}',
        version: 'Versión {version}',
    },
    recent: {
        title: 'Lo último',
        empty: 'Todavía no hay eventos',
        kind: {
            company_created: 'Empresa nueva',
            payment: 'Pago recibido',
            card_failed: 'Pago con tarjeta fallido',
            ticket: 'Ticket de soporte',
            plan_request: 'Solicitud de cambio de plan',
            data_request: 'Solicitud de datos',
            provider_application: 'Solicitud de proveedor',
            number_connected: 'Número conectado',
        },
    },
};

export default adminHome;
