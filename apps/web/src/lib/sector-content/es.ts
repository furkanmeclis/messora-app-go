import type { SectorTexts } from '../sector-content.ts';

const texts: SectorTexts = {
    ecommerce: {
        summary:
            'Avisos de pedidos y envíos, respuestas de la IA a preguntas frecuentes y campañas para clientes que han dado su consentimiento.',
        templates: {
            shipping_update: {
                name: 'pedido_enviado',
                title: 'Pedido enviado',
                body: 'Hola, {{1}}: su pedido {{2}} ya está en camino. Su número de seguimiento es {{3}}. Si tiene alguna duda sobre la entrega, escríbanos por este chat.',
                buttons: ['Seguir mi pedido'],
                samples: ['Lucía', '10482', 'ES123456789'],
            },
            order_confirmation: {
                name: 'confirmacion_pedido',
                title: 'Confirmación del pedido',
                body: 'Gracias, {{1}}. Hemos recibido su pedido {{2}}. Total: {{3}}. Le avisaremos por aquí cuando lo enviemos.',
                buttons: [],
                samples: ['Lucía', '10482', '74,90 €'],
            },
            cart_reminder: {
                name: 'recordatorio_carrito',
                title: 'Recordatorio del carrito',
                body: 'Hola, {{1}}: los artículos de su carrito le siguen esperando. Use el botón de abajo para completar su pedido. Si no desea recibir más mensajes de este tipo, responda STOP.',
                buttons: ['Volver al carrito', 'No quiero mensajes'],
                samples: ['Lucía'],
            },
        },
        tips: [
            {
                title: 'Aviso de envío y preguntas de seguimiento',
                body: 'Las preguntas habituales sobre envíos se responden antes de llegar al equipo, que atiende las conversaciones que necesitan a una persona.',
            },
            {
                title: 'Recordatorio del carrito, solo con consentimiento',
                body: 'Los recordatorios solo llegan a los clientes que los quieren y la calidad de su número queda protegida.',
            },
            {
                title: 'Campaña de nueva colección',
                body: 'Conoce de antemano el coste de la campaña y pone enseguida a los clientes interesados en contacto con un agente.',
            },
        ],
    },
    retail: {
        summary:
            'Avisos de recogida, respuestas inmediatas a preguntas sobre la tienda y campañas con cupón para clientes que han dado su consentimiento.',
        templates: {
            item_ready: {
                name: 'articulo_listo',
                title: 'Artículo listo para recoger',
                body: 'Hola, {{1}}: el artículo que reservó ({{2}}) le espera en nuestra tienda de {{3}}. Se lo guardamos hasta el {{4}} inclusive.',
                buttons: ['Cómo llegar'],
                samples: [
                    'Lucía',
                    'bolso de cuero negro',
                    'Madrid Centro',
                    '28 de marzo',
                ],
            },
            seasonal_sale: {
                name: 'rebajas_temporada',
                title: 'Rebajas de temporada',
                body: 'Hola, {{1}}: ya han empezado las rebajas en nuestra tienda de {{2}}. Toque el botón de abajo para recibir su código de cupón y obtener un descuento adicional en caja. Si no desea recibir más mensajes, responda STOP.',
                buttons: ['Recibir el código', 'Ver la oferta'],
                samples: ['Lucía', 'Madrid Centro'],
            },
        },
        tips: [
            {
                title: 'El artículo reservado está listo',
                body: 'Los clientes se enteran a tiempo y los artículos reservados no se quedan olvidados en el estante.',
            },
            {
                title: 'Preguntas sobre la tienda',
                body: 'Las preguntas frecuentes se responden sin esperas y el equipo solo atiende las conversaciones que lo necesitan.',
            },
            {
                title: 'Anuncio de rebajas por ciudad',
                body: 'El anuncio solo llega a los clientes que han dado su consentimiento y usted ve en cifras qué ciudad ha respondido.',
            },
        ],
    },
    health: {
        summary:
            'Recordatorios y confirmaciones de citas, una primera respuesta fuera de horario y reglas que respetan los datos de salud.',
        templates: {
            appointment_reminder: {
                name: 'recordatorio_cita',
                title: 'Recordatorio de cita',
                body: 'Hola, {{1}}: le recordamos su cita del {{2}} a las {{3}} en nuestro centro de {{4}}. Indíquenos abajo si podrá asistir.',
                buttons: ['Asistiré', 'Quiero cambiarla'],
                samples: ['Lucía', '25 de marzo', '14:30', 'Madrid Centro'],
            },
            appointment_booked: {
                name: 'cita_reservada',
                title: 'Cita reservada',
                body: 'Hola, {{1}}: su cita está reservada para el {{2}} a las {{3}}. Dirección: {{4}}. Si necesita cambiarla, responda a este mensaje.',
                buttons: [],
                samples: [
                    'Lucía García',
                    '25 de marzo',
                    '14:30',
                    'Calle Mayor 12, Madrid',
                ],
            },
        },
        tips: [
            {
                title: 'Recordatorio y confirmación de citas',
                body: 'Recepción solo atiende a los pacientes que quieren un cambio y hacen falta menos llamadas de confirmación.',
            },
            {
                title: 'Primera respuesta fuera de horario',
                body: 'Los pacientes saben que su mensaje se ha visto y el equipo empieza el día con resúmenes y prioridades claras.',
            },
            {
                title: 'Pacientes que escriben por primera vez',
                body: 'Se recogen los datos de contacto básicos de un paciente nuevo sin tocar sus datos de salud.',
            },
        ],
    },
    education: {
        summary:
            'Primeras respuestas durante la matrícula, seguimiento de interesados, recordatorios de clase y mensajes a las familias con su consentimiento.',
        templates: {
            class_reminder: {
                name: 'recordatorio_clase',
                title: 'Recordatorio de clase',
                body: 'Hola, {{1}}: le recordamos la clase de {{2}} del {{3}}. Hora: {{4}}. Si hay algún cambio, le avisaremos por aquí.',
                buttons: [],
                samples: [
                    'Lucía García',
                    'matemáticas',
                    '25 de marzo',
                    '14:30',
                ],
            },
            enrolment_open: {
                name: 'matricula_abierta',
                title: 'Matrícula abierta',
                body: 'Hola, {{1}}: ya está abierta la matrícula para {{2}}. Use los botones de abajo para ver nuestros programas o hablar con un asesor. Si no desea recibir más mensajes, responda STOP.',
                buttons: ['Ver los programas', 'Hablar con un asesor'],
                samples: ['Lucía', 'el curso 2027-2028'],
            },
        },
        tips: [
            {
                title: 'Preguntas sobre la matrícula',
                body: 'El equipo de admisiones recibe a cada interesado sabiendo qué busca y con sus datos preparados.',
            },
            {
                title: 'Recordatorio de clases y exámenes',
                body: 'Ve qué familias han recibido y leído el recordatorio.',
            },
            {
                title: 'Seguimiento de interesados que no responden',
                body: 'Ningún interesado queda olvidado y el seguimiento solo llega a quienes aceptaron recibir mensajes.',
            },
        ],
    },
    travel: {
        summary:
            'Confirmaciones de reserva, información antes de la llegada, primeras respuestas por la noche y opiniones después de la estancia.',
        templates: {
            booking_confirmation: {
                name: 'confirmacion_reserva',
                title: 'Confirmación de la reserva',
                body: 'Hola, {{1}}: su reserva del {{2}} al {{3}} está confirmada. Su número de reserva es {{4}}. Entrada a partir de las {{5}} horas. Le esperamos con ilusión.',
                buttons: [],
                samples: [
                    'Lucía García',
                    '25 de marzo',
                    '28 de marzo',
                    'RS-4821',
                    '14:00',
                ],
            },
            arrival_details: {
                name: 'informacion_llegada',
                title: 'Información de llegada',
                body: 'Hola, {{1}}: aquí tiene la información para su llegada el {{2}}: {{3}}. Si tiene alguna duda, escríbanos por este chat.',
                buttons: ['Quiero un traslado', 'Tengo una pregunta'],
                samples: [
                    'Lucía',
                    '25 de marzo',
                    'entrada a partir de las 14:00, aparcamiento gratuito',
                ],
            },
            stay_feedback: {
                name: 'opinion_estancia',
                title: 'Opinión sobre la estancia',
                body: 'Hola, {{1}}: gracias por alojarse en {{2}}. ¿Nos cuenta qué tal fue su estancia? Si no desea recibir más mensajes, responda STOP.',
                buttons: ['Todo muy bien', 'Tuve un problema'],
                samples: ['Lucía', 'el Hotel Miramar'],
            },
        },
        tips: [
            {
                title: 'Confirmación de la reserva y llegada',
                body: 'Los huéspedes tienen lo que necesitan antes de llegar y recepción solo atiende las peticiones.',
            },
            {
                title: 'Preguntas nocturnas sobre precio y disponibilidad',
                body: 'Quien escribe de noche no se queda sin respuesta y ventas empieza la mañana con lo necesario para un presupuesto.',
            },
            {
                title: 'Opiniones después de la estancia',
                body: 'Atiende rápido a los huéspedes que tuvieron un problema y guarda a los satisfechos en una lista aparte.',
            },
        ],
    },
    realestate: {
        summary:
            'Primeras respuestas a consultas sobre anuncios, cualificación de interesados, avisos de visitas y nuevos inmuebles para quienes han dado su consentimiento.',
        templates: {
            viewing_appointment: {
                name: 'cita_visita',
                title: 'Cita para la visita',
                body: 'Hola, {{1}}: su visita del {{2}} a las {{3}} está confirmada. Dirección: {{4}}. Su agente: {{5}}. Si tiene alguna duda, escríbanos por este chat.',
                buttons: ['Cambiar la hora'],
                samples: [
                    'Lucía',
                    '25 de marzo',
                    '14:30',
                    'Calle del Parque 8, Madrid',
                    'Javier Romero',
                ],
            },
            new_listings: {
                name: 'nuevos_inmuebles',
                title: 'Nuevos inmuebles',
                body: 'Hola, {{1}}: tenemos nuevos inmuebles en {{2}} que encajan con lo que busca. Use los botones de abajo para saber más. Si no desea recibir más mensajes, responda STOP.',
                buttons: ['Ver los inmuebles', 'Hablar con un agente'],
                samples: ['Lucía', 'Chamberí'],
            },
        },
        tips: [
            {
                title: 'De la consulta al interesado cualificado',
                body: 'El agente empieza cada conversación sabiendo qué busca el interesado.',
            },
            {
                title: 'Cita para la visita',
                body: 'Los datos de la visita llegan en un solo mensaje y los cambios llegan al agente adecuado.',
            },
            {
                title: 'Anuncio de nuevos inmuebles',
                body: 'El anuncio solo llega a interesados que han dado su consentimiento y cuyos criterios coinciden.',
            },
        ],
    },
    services: {
        summary:
            'Recordatorios de cita, avisos de trabajo terminado, alertas de mensajes sin responder y una primera respuesta a preguntas de precio.',
        templates: {
            appointment_reminder: {
                name: 'recordatorio_cita',
                title: 'Recordatorio de cita',
                body: 'Hola, {{1}}: le recordamos su cita de mañana a las {{2}} para {{3}}. Si no puede venir, avísenos abajo, por favor.',
                buttons: ['Confirmo', 'Quiero cambiarla'],
                samples: ['Lucía', '14:30', 'corte de pelo'],
            },
            job_done: {
                name: 'trabajo_terminado',
                title: 'Trabajo terminado',
                body: 'Hola, {{1}}: su encargo ({{2}}) está listo. Total: {{3}}. Puede pasar a recogerlo hasta las {{4}} de hoy.',
                buttons: [],
                samples: [
                    'Lucía',
                    'reparación de bicicleta',
                    '45,00 €',
                    '18:00',
                ],
            },
        },
        tips: [
            {
                title: 'Recordatorio de cita',
                body: 'Los clientes recuerdan su cita y quienes quieren cambiarla contactan directamente con el equipo.',
            },
            {
                title: 'Aviso de trabajo terminado',
                body: 'Los clientes no tienen que llamar para preguntar y el equipo trabaja sin interrupciones.',
            },
            {
                title: 'Alerta de mensajes sin responder',
                body: 'Cada mensaje de un cliente tiene a alguien que lo atiende.',
            },
            {
                title: 'Primera respuesta a preguntas de precio',
                body: 'Los clientes reciben una primera respuesta sin esperar y el equipo vuelve con lo necesario para el presupuesto.',
            },
        ],
    },
};
export default texts;
