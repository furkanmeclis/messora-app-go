import type { Messages } from '../en';

/** The first page of the platform admin panel. */
const adminHome: Messages['adminHome'] = {
    heading: {
        waiting:
            'Tiene {count} asunto pendiente|Tiene {count} asuntos pendientes',
        calm: 'No tiene nada pendiente',
    },
    summary: {
        overdueTickets:
            '{count} ticket con el plazo vencido espera su respuesta.|{count} tickets con el plazo vencido esperan su respuesta.',
        failedCards:
            '{count} pago con tarjeta fallido le espera.|{count} pagos con tarjeta fallidos le esperan.',
        errors: '{count} error abierto le espera.|{count} errores abiertos le esperan.',
    },
    attention: {
        title: 'Requiere su atención',
        empty: 'No hay nada pendiente',
        emptyHint: 'Aquí aparecen los pagos, tickets, errores y solicitudes.',
        row: '{label}: {count}',
        kind: {
            failed_cards: 'Pagos con tarjeta fallidos',
            overdue_tickets: 'Tickets fuera de plazo',
            errors: 'Errores abiertos',
            failed_data_requests: 'Solicitudes de datos fallidas',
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
        title: 'Últimos {count} días',
        compare: 'Comparado con los {count} días anteriores',
        signups: 'Empresas nuevas',
        revenue: 'Cobros',
        messages: 'Mensajes',
        companies: 'Empresas con mensajes',
    },
    daily: {
        title: 'Actividad diaria',
        period: 'Últimos {count} días, comparado con los {count} días anteriores',
        revenue: 'Cobros',
        messages: 'Mensajes',
        signups: 'Empresas nuevas',
        failed: 'No entregados',
        perDay: {
            revenue: 'Cobros por día',
            messages: 'Mensajes por día',
            signups: 'Empresas nuevas por día',
        },
        empty: {
            revenue: 'Sin cobros en este período',
            messages: 'Sin mensajes en este período',
            signups: 'Ninguna empresa nueva en este período',
        },
        emptyHint: 'El gráfico aparece con el primer dato.',
        counted: 'Los mensajes se cuentan cada 15 minutos.',
    },
    business: {
        inbound: 'Recibidos',
        outbound: 'Enviados',
        failed: 'No entregados',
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
