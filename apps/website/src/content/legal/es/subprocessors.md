---
title: "Subencargados del tratamiento"
description: "Subencargados que Messora utiliza para prestar el servicio: alojamiento, correo, IA y pagos, dónde se encuentran y cómo se notifican los cambios en la lista."
updated: 2026-12-25
version: "1.6"
---

Esta página enumera los proveedores de servicios terceros que tratan datos personales mientras {{unvan}} («**{{marka}}**») presta el Servicio. La lista se publica conforme a la cláusula 8 del [Contrato de encargo del tratamiento](/es/legal/dpa).

Esta versión en español se ofrece para su comodidad; en caso de discrepancia prevalece la versión turca.

**Última actualización:** 25 de diciembre de 2026

## 1. Infraestructura del Servicio

| Subencargado | Ubicación | Servicio | Datos tratados | Cuándo |
|---|---|---|---|---|
| Amazon Web Services EMEA SARL | Unión Europea (AWS Europa) | Alojamiento, almacenamiento de datos y archivos, copias de seguridad cifradas | Todos los datos tratados en el Servicio | Siempre |
| Resend, Inc. | Estados Unidos de América | Correos electrónicos transaccionales: verificación del correo, restablecimiento de la contraseña, notificaciones, respuestas a formularios | Nombre y dirección de correo electrónico del destinatario, contenido del correo | Siempre |

## 2. Proveedores de inteligencia artificial

Los siguientes proveedores intervienen **solo cuando el Cliente activa las funciones de inteligencia artificial**, y solo cuando se utiliza esa función. Con {{marka}} AI, {{marka}} determina el proveedor entre los de esta lista; DeepSeek no se utiliza para {{marka}} AI. Al proveedor se le envían el contenido de la conversación necesario para generar una respuesta, las instrucciones del Cliente para el agente de IA y, si el Cliente utiliza la base de conocimiento de IA, los pasajes de su contenido relacionados con la pregunta. Las conversaciones no se utilizan para entrenar modelos.

| Subencargado | Ubicación | Servicio | Nota |
|---|---|---|---|
| OpenAI, L.L.C. | Estados Unidos de América | Respuestas de IA y extracción de información | Las solicitudes se envían con `store: false` |
| Anthropic, PBC | Estados Unidos de América | Respuestas de IA y extracción de información | Conforme a las condiciones comerciales, los datos de la API no se utilizan para entrenamiento |
| Google LLC — Gemini API | Estados Unidos de América | Respuestas de IA y extracción de información | Debe utilizarse una clave de un proyecto con facturación activada (proyecto de pago) |
| DeepSeek | Posiblemente la República Popular China | Respuestas de IA y extracción de información | Solo si el Cliente conecta su propia clave de DeepSeek. Sus servidores pueden estar en China; antes de utilizarlo para respuestas que contengan datos personales, evalúe las condiciones del proveedor y los requisitos de las transferencias internacionales. |

En el Plan Enterprise, si el Cliente utiliza su propia clave de proveedor, elige el proveedor; la relación contractual con el proveedor se establece entre el Cliente y el proveedor, y el proveedor no se considera subencargado de {{marka}}.

## 3. Pago

| Subencargado | Ubicación | Servicio | Cuándo |
|---|---|---|---|
| PayTR Ödeme ve Elektronik Para Kuruluşu A.Ş. | Turquía | Operaciones de pago con tarjeta y de reembolso | Cuando se introduzca el pago con tarjeta |

PayTR también puede actuar como responsable del tratamiento por derecho propio respecto de sus propias obligaciones conforme a la legislación de servicios de pago.

## 4. Partes basadas en el propio contrato del Cliente

| Parte | Ubicación | Servicio | Nota |
|---|---|---|---|
| Meta Platforms Ireland Ltd. / WhatsApp | Irlanda, Estados Unidos de América y otros países en los que se encuentran los centros de datos de Meta | Entrega de mensajes a través de la WhatsApp Business Cloud API | En el marco de la propia cuenta de WhatsApp Business conectada por el Cliente y de su contrato con Meta. Meta no es un subencargado contratado por {{marka}}; figura en la lista por transparencia. |

## 5. Solo para visitantes del sitio web

| Proveedor | Ubicación | Servicio | Cuándo |
|---|---|---|---|
| Amazon Web Services EMEA SARL (Amazon CloudFront) | Europa y Norteamérica; los archivos se entregan desde servidores cercanos al visitante | Entrega del vídeo del producto y de su imagen en la página de inicio de {{web}} | Cuando se abre la página de inicio. No utiliza cookies. No se utiliza en el panel ni para los Datos del Cliente. |
| Google LLC — Google Analytics, Google Ads, Google Tag Manager | Estados Unidos de América | Medición del uso y de las conversiones publicitarias en el sitio web {{web}} (formulario, registro, primer pago) | Solo para los visitantes que aceptan las cookies. No se utiliza en el panel ni para los Datos del Cliente. Más información: [Política de cookies](/es/legal/cookie-policy) |

## 6. Transferencias internacionales

Las transferencias a subencargados situados en el extranjero se realizan, conforme al artículo 9 de la Ley n.º 6698 de Protección de Datos Personales (KVKK), mediante los contratos tipo publicados por el Comité de Protección de Datos Personales (Kurul) y, cuando sea aplicable el RGPD, mediante las cláusulas contractuales tipo de la Comisión Europea. Los detalles figuran en la cláusula 10 del [Contrato de encargo del tratamiento](/es/legal/dpa).

## 7. Notificación de cambios

- Al menos **30 días** antes de añadir un nuevo subencargado o sustituir a uno existente, informamos a nuestros Clientes en la dirección de correo electrónico del Propietario (Owner) o mediante una notificación en el panel, y actualizamos esta página.
- El Cliente puede oponerse por escrito en {{kvkkEposta}} en los 30 días siguientes a la notificación, por motivos razonables relacionados con la protección de datos. Las consecuencias de la oposición se establecen en la cláusula 8.3 del [Contrato de encargo del tratamiento](/es/legal/dpa).
- No se notifica previamente la eliminación de un subencargado ni la reducción del alcance de los datos tratados por un subencargado existente; se actualiza esta página.

Para preguntas: {{kvkkEposta}}
