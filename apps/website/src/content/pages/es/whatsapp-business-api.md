---
title: "¿Qué es WhatsApp Business API?"
seoTitle: "¿Qué es WhatsApp Business API? Guía completa"
description: "Qué es WhatsApp Business API, para quién es, qué permite hacer y cuánto cuesta: Cloud API, requisitos, reglas de mensajería y preguntas frecuentes."
updated: 2026-12-24
faq:
  - q: "¿Es gratis WhatsApp Business API?"
    a: "No. Meta cobra los mensajes entregados según la categoría y el país del destinatario. Cada número tiene 1.000 mensajes de servicio gratuitos al mes. Además, la plataforma que use tiene su propia suscripción."
  - q: "¿Necesito un desarrollador para usar WhatsApp Business API?"
    a: "No, si usa una plataforma: la bandeja de entrada, las campañas y las automatizaciones funcionan en el navegador. Una integración a medida con sus propios sistemas puede requerir ayuda técnica."
  - q: "¿A cuántas personas puedo escribir?"
    a: "Una cartera empresarial nueva puede iniciar conversaciones con 250 personas distintas en cada periodo móvil de 24 horas. La verificación de la empresa y un envío de alta calidad elevan este límite paso a paso a 2.000, 10.000, 100.000 e ilimitado. Las respuestas a clientes que le escribieron no cuentan."
  - q: "¿Puedo conservar mi número de WhatsApp actual?"
    a: "Sí, pero un número solo funciona en un sitio. Para conectarlo a Messora, primero debe eliminar la cuenta de ese número en la app de WhatsApp de su teléfono. A partir de ahí el número deja de funcionar en la app y WhatsApp borra sus chats y la copia de seguridad; exporte antes los que necesite. Si quiere seguir usando la app, utilice un segundo número: basta con una línea fija o una SIM nueva, solo tiene que poder recibir un SMS o una llamada. Todavía no ofrecemos usar el mismo número en la app y en Messora a la vez."
  - q: "¿Es legal enviar mensajes masivos con WhatsApp Business API?"
    a: "Puede escribir a personas que dieron su consentimiento, usando plantillas aprobadas y ofreciéndoles una forma sencilla de darse de baja. Además, se aplica la normativa de protección de datos y de comunicaciones comerciales del país de sus destinatarios: en la UE, el RGPD y las normas nacionales. Revise sus procesos con un asesor jurídico."
---

WhatsApp Business API es la interfaz oficial de Meta para usar WhatsApp mediante software en lugar de una app de teléfono. Permite que varios agentes hablen con los clientes desde un mismo número, enviar campañas y notificaciones con plantillas aprobadas, conectar WhatsApp con sistemas de CRM y e-commerce, y usar chatbots y agentes de IA.

Esta página reúne qué es, a quién le conviene, cómo funciona, cuánto cuesta y qué necesita para empezar.

## Una definición breve

WhatsApp tiene tres caras para las empresas:

- **WhatsApp**: la app para consumidores.
- **App WhatsApp Business**: una app gratuita para el teléfono pensada para pequeñas empresas, con perfil de empresa, catálogo, respuestas rápidas y etiquetas.
- **WhatsApp Business Platform (API)**: una interfaz de software para un uso a mayor escala. No tiene pantalla propia; se usa a través de una plataforma o de su propio software.

La «API oficial de WhatsApp» se refiere a la tercera. Las herramientas que se venden como «API de WhatsApp» pero que en realidad automatizan WhatsApp Web no son oficiales y pueden hacer que le bloqueen el número.

## Cloud API, On-Premises API y la app

| | Cloud API | On-Premises API | App WhatsApp Business |
|---|---|---|---|
| Dónde funciona | Servidores de Meta | Servidores propios de la empresa | Un teléfono |
| Estado | Vigente y recomendada | Retirada por Meta | Vigente |
| Configuración | No necesita servidores | Requería alojamiento y mantenimiento | Instalar la app |
| Ideal para | Equipos, campañas, integraciones | Ya no es una opción para nuevas configuraciones | Pequeños negocios llevados por una persona |

Para una empresa que empieza hoy, WhatsApp Business API significa en la práctica la **Cloud API**. Para una comparación detallada con la app, consulte [WhatsApp Business app vs API](/en/blog/whatsapp-business-app-vs-api).

## ¿Para quién es?

Depende más de cómo usa WhatsApp que del tamaño de la empresa. Plantéese la API si:

- varias personas responden desde el mismo número
- recibe decenas o cientos de mensajes al día y algunos se quedan sin respuesta
- quiere enviar campañas periódicas a clientes que dieron su consentimiento y medir los resultados
- quiere que los avisos de pedidos, envíos, citas o pagos se envíen automáticamente
- quiere conectar WhatsApp con un CRM, una plataforma de e-commerce o su propio software
- quiere respuestas automáticas o una primera respuesta con IA fuera de horario

| Sector | Uso habitual |
|---|---|
| [E-commerce](/es/solutions/ecommerce) | Avisos de pedidos y envíos, recordatorios de carrito, devoluciones |
| [Retail](/es/solutions/retail) | Campañas, preguntas sobre stock, fidelización |
| [Salud y clínicas](/es/solutions/healthcare-and-clinics) | Reserva y recordatorio de citas, preguntas previas |
| [Educación](/es/solutions/education) | Matrículas, avisos a las familias, recordatorios de clases |
| [Viajes y hoteles](/es/solutions/travel-and-hotels) | Confirmaciones de reserva, datos de entrada, peticiones de los huéspedes |
| [Inmobiliarias](/es/solutions/real-estate) | Consultas sobre anuncios, captación de contactos, visitas |
| [Empresas de servicios](/es/solutions/service-businesses) | Presupuestos, citas, seguimiento del servicio |

## Qué puede hacer

- **Bandeja de entrada compartida**: todos los agentes trabajan con el mismo número desde el navegador, con asignación, responsables y notas internas. El historial se mantiene aunque cambien los teléfonos o el personal.
- **Campañas**: envíe plantillas aprobadas a clientes que dieron su consentimiento, segmentadas por segmento, etiqueta o lista importada, y mida entregas, lecturas, respuestas y bajas.
- **Notificaciones**: confirmaciones de pedido, avisos de envío, recordatorios, facturas y códigos de un solo uso enviados desde sus sistemas.
- **Automatizaciones y chatbots**: flujos de bienvenida, gestión de bajas y seguimiento de clientes sin respuesta, creados con disparadores y condiciones.
- **Agentes de IA**: responden a las preguntas habituales, recogen datos y pasan la conversación a una persona cuando tienen dudas o se les pide.
- **Integraciones**: conecte CRM, e-commerce y otros sistemas mediante API y webhooks.

## Las reglas básicas

**La ventana de atención al cliente de 24 horas.** Cuando un cliente escribe, se abre una ventana de 24 horas en la que puede enviar mensajes de texto libre. Fuera de ella, o si el cliente nunca le ha escrito, solo puede iniciar una conversación con una **plantilla aprobada**.

**Plantillas.** Formatos de mensaje aprobados previamente, en tres categorías: marketing, utilidad y autenticación. Según Meta, la revisión puede tardar hasta 24 horas.

**Consentimiento (opt-in).** Meta exige que las personas le hayan dado su número y hayan aceptado recibir mensajes de su empresa. Además se aplica la normativa de comunicaciones comerciales y de protección de datos del país del destinatario (en la UE, por ejemplo, el RGPD y las normas nacionales).

**Límites de mensajes.** Una cartera nueva puede escribir fuera de la ventana a 250 personas distintas en cada periodo móvil de 24 horas. La verificación o un envío de alta calidad eleva el límite a 2.000, y después el uso y la calidad lo llevan a 10.000, 100.000 e ilimitado. El límite se aplica por cartera empresarial, no por número.

**Calificación de calidad.** Meta califica los números y las plantillas según los comentarios de los clientes. Una calidad baja frena los aumentos de límite, puede pausar plantillas y, en casos graves, restringir la cuenta.

## Los costes, de un vistazo

**1. Tarifas de Meta por mensaje.** Desde el 1 de julio de 2025, Meta cobra cada mensaje entregado según la categoría y el país del destinatario. Qué significa para cada categoría:

| Categoría | Qué cobra Meta |
|---|---|
| Marketing | Cada mensaje entregado; suele ser la tarifa más alta |
| Utilidad | Cada mensaje entregado, desde el 1 de octubre de 2026 también dentro de una ventana de 24 horas abierta; suele costar mucho menos que el marketing |
| Autenticación | Cada mensaje entregado; suele costar mucho menos que el marketing |
| Servicio (respuestas) | 1.000 gratis por número al mes; a partir de ahí se cobran desde el 1 de octubre de 2026 |

Meta solo cambia las tarifas el 1 de enero, el 1 de abril, el 1 de julio y el 1 de octubre. Consulte las tarifas de su país en la [página de precios de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), y vea ejemplos prácticos en nuestra [guía de precios de WhatsApp](/en/blog/whatsapp-pricing-2026-guide).

**2. Tarifas de la plataforma.** La suscripción al software con el que usa la API: bandeja, campañas, automatizaciones e IA.

## Qué necesita para empezar

- **Una cartera empresarial de Meta** en Meta Business Suite
- **Verificación de la empresa**: no es obligatoria para empezar, pero sí para tener límites más altos, más números y más plantillas
- **Un número de teléfono** propio que pueda recibir un SMS o una llamada de voz; si está en la app de WhatsApp, hay que eliminar esa cuenta
- **Un nombre visible** claramente relacionado con su empresa
- **Un método de pago** en la cuenta de WhatsApp para las tarifas de Meta
- **Plantillas aprobadas** para iniciar conversaciones

Instrucciones paso a paso: [How to apply for the WhatsApp Business API](/en/blog/what-is-whatsapp-business-api-how-to-apply).

## Formas de conectarse

| Vía | Cómo | Para quién |
|---|---|---|
| Su propia app de Meta | App, usuario del sistema y token sin caducidad en el panel para desarrolladores de Meta | Equipos que quieren control total |
| Embedded Signup | Configuración en una sola ventana en el sitio de un proveedor, con su inicio de sesión de Facebook | Empresas que quieren una configuración rápida |
| Integración directa | Su software se comunica directamente con la API de Meta | Equipos de software que integran WhatsApp en su propio producto |

## Dónde encaja Messora

Messora es una plataforma sobre la WhatsApp Business Cloud API, pensada para pequeñas y medianas empresas. Sobre la infraestructura de Meta añade:

- [Bandeja de entrada compartida](/es/features/team-inbox): asignación, responsables, notas internas y seguimiento de la ventana de 24 horas
- [Campañas](/es/features/campaigns): segmentos y listas, gestión del consentimiento y de las bajas, coste de Meta y previsión antes de enviar
- [Editor de plantillas](/es/features/template-builder): cabeceras multimedia, botones, ofertas por tiempo limitado, carruseles, OTP y Flows
- [Automatizaciones](/es/features/automations): un editor visual de flujos con plantillas listas
- [Agentes de IA](/es/features/ai-agents): un perfil de IA por número, traspaso a una persona y captación de contactos
- [Analítica e informes](/es/features/analytics-and-reports): resultados de campañas, previsión frente a resultados y exportaciones
- [API y webhooks](/es/features/api-and-webhooks): claves de API con permisos y webhooks firmados

Hoy conecta su propia app de Meta (App ID y token de usuario del sistema) con pasos guiados; la conexión en un clic con Embedded Signup llegará pronto. Las tarifas de Meta van aparte del precio del plan y se muestran antes de enviar. Los datos se alojan en AWS en Europa, dentro de la UE; consulte la página de [seguridad](/es/security) para más detalles.

Compare los planes en la [página de precios](/es/pricing), empiece una prueba de 14 días sin tarjeta o [solicite una demo](/es/demo).
