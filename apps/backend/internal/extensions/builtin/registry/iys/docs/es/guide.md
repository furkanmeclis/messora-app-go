# İYS

## Qué hace

İYS (İleti Yönetim Sistemi) es el registro turco de consentimientos para mensajes electrónicos comerciales. Esta extensión comprueba sus mensajes de marketing a números turcos en İYS a través del integrador İYS con el que ya trabaja, comunica a İYS las bajas recibidas por WhatsApp, revisa sus plantillas de marketing y exporta sus registros de consentimiento.

## Qué se comprueba y cuándo

- Solo las **plantillas de marketing** enviadas a **números de teléfono turcos (+90)**. Las plantillas de utilidad y autenticación, las respuestas dentro de la ventana de atención al cliente, los números de otros países y los contactos sin teléfono no se comprueban.
- Antes de enviar una campaña y antes de poner en cola una plantilla de marketing, Messora consulta a su integrador el estado İYS de cada número (como máximo una vez al día por número):
  - **RET** (rechazado en İYS): el mensaje no se envía.
  - **Sin registro**: el mensaje se envía y cuenta como aviso.
  - **ONAY**: el mensaje se envía. Un consentimiento İYS es solo una indicación, no un consentimiento de WhatsApp.
  - **İYS no responde**: no se envía nada a ese número; una campaña se pausa y puede reanudarse.

## Elegir su integrador

Tras instalarla, abra **Ajustes › İYS** y elija el integrador que usa:

- **İleti Merkezi**: en el panel de İleti Merkezi active *Ajustes › Seguridad › Permisos de acceso › Permitir acceso API* y copie la clave API y el hash de *Ajustes › Seguridad › Acceso API*. Introdúzcalos con su código de marca İYS. Si allí limita el acceso API a IP fijas, permita también las de Messora.
- **NetGSM**: introduzca su código de usuario NetGSM, su contraseña y su código de marca İYS. Para recibir los cambios de İYS desde NetGSM, facilite a NetGSM la dirección de webhook que muestra la página de ajustes.
- **Acceso directo a İYS** (avanzado): para marcas con su propio contrato de API de İYS. Introduzca el usuario de la API de İYS, la contraseña, el código İYS y el código de marca.

Después pulse **Probar conexión**. Las comprobaciones empiezan solo tras una prueba correcta.

## Identidad del remitente y plantillas

Introduzca su razón social y su número MERSİS (o, si es autónomo, su nombre y número de identidad). Messora busca en sus plantillas de marketing la razón social, el número MERSİS, datos de contacto y una línea de baja, y enumera lo que falta. Son avisos; no se bloquea nada.

## Comunicar las bajas a İYS

Cuando un contacto turco se da de baja en WhatsApp, Messora puede comunicar el número a İYS como rechazo (MESAJ RET) en tres días hábiles:

- **Automático**: se comunica en el acto.
- **Tras aprobación**: un miembro aprueba cada comunicación; Messora lo recuerda un día hábil antes del plazo.
- **Desactivado**: no se comunica nada; igualmente recibe un aviso por cada baja.

Las frases de baja son sus listas de palabras clave de consentimiento (Ajustes › Consentimiento). La página de ajustes añade con un clic las frases turcas sugeridas (por ejemplo «istemiyorum», «beni silin», «RET»).

## El requisito de la plataforma

Messora puede exigir la extensión İYS para las plantillas de marketing a números turcos. Entonces, sin la extensión, las plantillas de marketing solo llegan a contactos cuyo consentimiento de marketing está registrado en Messora. Solo el equipo de Messora puede hacer excepciones.

## Qué no hace Messora

Messora no obtiene el consentimiento por usted, no registra el consentimiento de WhatsApp en İYS (İYS no tiene canal de WhatsApp) y no hace por sí sola que sus envíos sean lícitos. Su empresa sigue siendo responsable del consentimiento y del contenido de sus mensajes.

## Quitarla

Quitarla nunca borra datos: sus ajustes, credenciales cifradas, estados İYS y comunicaciones se conservan, y al reinstalarla vuelve todo. Borre las credenciales en la página de ajustes si quiere eliminarlas.

## Sus datos

El Market muestra su declaración de privacidad completa: qué sale de Messora, adónde va, qué guarda Messora y durante cuánto tiempo, y qué no hace nunca.
