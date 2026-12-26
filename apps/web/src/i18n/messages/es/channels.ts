import type { Messages } from '../en';

const channels: Messages['channels'] = {
    title: 'Canales',
    description:
        'Sus cuentas de WhatsApp conectadas y sus números de teléfono.',
    loading: 'Cargando',
    accounts: {
        title: 'Cuentas de WhatsApp',
        description:
            'Las cuentas de WhatsApp Business a las que pertenecen sus números.',
        label: 'Cuentas de WhatsApp',
        empty: 'No hay ninguna cuenta de WhatsApp conectada',
        emptyManage:
            'Conecte una cuenta de WhatsApp Business para enviar mensajes, plantillas y campañas.',
        emptyAsk:
            'Pida a un administrador que conecte una cuenta de WhatsApp Business.',
        statuses: {
            active: 'Activa',
            error: 'Error',
            disabled: 'Desactivada',
            disconnected: 'Desconectado',
        },
        disconnected: {
            reconnect: 'Volver a conectar',
            reconnectHint:
                'Elija la misma cuenta de WhatsApp Business y el mismo número en la ventana de Meta. Las respuestas en espera se envían y las campañas en pausa siguen donde se detuvieron.',
            reconnectManaged: 'Volver a conectar',
            reconnectManagedHint:
                'Messora conectó este número por usted, así que no se abre la ventana de Meta. Las respuestas en espera se envían y las campañas en pausa siguen donde se detuvieron.',
            reconnectOwnHint:
                'Introduzca un nuevo token de acceso. Las respuestas en espera se envían y las campañas en pausa siguen donde se detuvieron.',
            since: 'No se envía nada desde el {when}. Las respuestas de la bandeja de entrada esperan y las campañas están en pausa.',
            reasons: {
                partner_removed:
                    'La conexión se eliminó en la aplicación WhatsApp Business o en Business Manager.',
                app_uninstalled:
                    'La aplicación de Messora se quitó de la cuenta de WhatsApp Business.',
                offboarded:
                    'WhatsApp finalizó la conexión de este número. Puede ocurrir si la aplicación WhatsApp Business no se abre durante mucho tiempo o pasa a otro teléfono.',
                token_lost: 'Meta ya no acepta el acceso de la cuenta.',
            },
        },
        noAppSecret: 'Sin secreto de la aplicación',
        wabaId: 'ID de WABA',
        appId: 'ID de la aplicación',
        lastSynced: 'Última sincronización',
        connected: 'Conectada',
        sync: 'Sincronizar',
        synced: 'Se han sincronizado {numbers} número(s) de teléfono y {templates} plantilla(s).',
        enable: 'Activar',
        disable: 'Desactivar',
        lastErrorHint:
            'Hasta que la conexión vuelva a funcionar, los envíos fallan de inmediato.',
        viewTemplates: 'Ver plantillas',
    },
    connect: {
        open: 'Conectar cuenta',
        title: 'Conectar una cuenta de WhatsApp Business',
        description:
            'Use un token permanente de usuario del sistema con los permisos whatsapp_business_messaging y whatsapp_business_management. Messora lo comprueba con Meta antes de guardar nada.',
        name: 'Nombre',
        namePlaceholder: 'Marca principal',
        wabaId: 'ID de la cuenta de WhatsApp Business',
        digitsOnly: 'Solo dígitos',
        wabaIdHint:
            'Solo dígitos, desde Meta Business Suite → Cuentas de WhatsApp.',
        accessToken: 'Token de acceso',
        accessTokenHint: 'Se guarda cifrado; no se vuelve a mostrar.',
        appId: 'ID de la aplicación',
        appIdHint:
            'Su aplicación de Meta: Configuración de la aplicación → Información básica.',
        appSecret: 'Secreto de la aplicación',
        appSecretHint:
            'En la misma página que el ID de la aplicación. Verifica la firma de cada webhook que envía su aplicación; se guarda cifrado y no se vuelve a mostrar.',
        submit: 'Conectar',
        done: 'Cuenta conectada. Se han importado los números de teléfono y las plantillas.',
    },
    edit: {
        open: 'Editar / sustituir token',
        title: 'Editar {name}',
        description:
            'Deje un secreto vacío para conservar el actual. Un token nuevo se comprueba primero con Meta.',
        nameHint: 'Este nombre solo aparece en Messora.',
        name: 'Nombre',
        accessToken: 'Nuevo token de acceso',
        accessTokenHint:
            'Se comprueba primero con Meta (validez, permisos, caducidad). Un token que funciona reactiva la cuenta de inmediato.',
        appIdHint:
            'Con el ID y el secreto de la aplicación, Messora puede leer la caducidad del token y convertir tokens de usuario de corta duración en tokens de 60 días.',
        appSecret: 'Nuevo secreto de la aplicación',
        secretConfigured: 'Hay un secreto de la aplicación configurado.',
        noSecret:
            'Aún no hay secreto de la aplicación: los webhooks se rechazan hasta que añada uno.',
        disabled: 'Cuenta desactivada.',
        enabled: 'Cuenta activada.',
        credentialsUpdated: 'Credenciales actualizadas.',
        updated: 'Cuenta actualizada.',
    },
    token: {
        permanent: 'Token permanente',
        until: 'Válido hasta el {date}',
        expired: 'Token caducado',
        unknown: 'Token sin comprobar',
        systemUser: 'Token de usuario del sistema',
        type: 'Token {type}',
        checkedAt: 'Comprobado el {date}',
        neverChecked: 'Nunca comprobado',
        check: 'Comprobar conexión',
        checkOk: 'La conexión funciona.',
        checkFailed: 'Meta ha rechazado el token; consulte la cuenta.',
        replace: 'Sustituir token',
        code: 'Código {code}',
        metaSays: 'Mensaje de Meta: {text}',
        problemHint:
            'No se puede enviar nada desde esta cuenta hasta que se renueve su conexión. Los mensajes en cola fallan por este motivo.',
    },
    guide: {
        title: 'Obtener un token que no caduque nunca',
        why: 'Los tokens copiados del panel de aplicaciones o del Explorador de la API Graph caducan en horas o días, y entonces la cuenta deja de enviar. Un token de usuario del sistema no caduca.',
        step1: 'Abra Configuración del negocio de Meta → Usuarios → Usuarios del sistema y añada un usuario del sistema con el rol de administrador.',
        step2: 'Asigne activos: su cuenta de WhatsApp (control total) y su aplicación de Meta.',
        step3: 'Haga clic en «Generar nuevo token», elija su aplicación y configure la caducidad del token como «Nunca».',
        step4: 'Marque los permisos whatsapp_business_messaging y whatsapp_business_management.',
        step5: 'Copie el token y péguelo aquí. Messora lo comprueba con Meta antes de guardarlo.',
        open: 'Abrir Usuarios del sistema en Configuración del negocio',
    },
    disconnect: {
        open: 'Desconectar',
        title: '¿Desconectar {name}?',
        blockedTitle: 'Esta cuenta no se puede eliminar',
        description:
            'Sus números de teléfono y plantillas se eliminan de Messora. Las cuentas con historial de mensajes no se pueden eliminar; desactívelas en su lugar.',
        blockedDescription:
            '{reason} Las conversaciones y el historial de entregas hacen referencia a sus números, así que se conserva; una cuenta desactivada no envía nada y puede volver a activarse más adelante.',
        disableInstead: 'Desactivar en su lugar',
        confirm: 'Desconectar',
        done: 'Cuenta desconectada.',
    },
    phoneApp: {
        title: 'Números que también se usan en el teléfono',
        description:
            'Estos números también están abiertos en la aplicación WhatsApp Business del teléfono. Los mensajes escritos en cualquiera de los dos lados se ven en el teléfono y en la bandeja de entrada.',
        limit: 'Se envían como máximo {mps} mensajes por segundo. Meta fija este límite.',
        contacts: 'Agenda del teléfono',
        history: 'Historial de chats',
        counts: '{messages} mensajes y {contacts} contactos nuevos transferidos.',
        contactStates: {
            pending: 'Meta aún no lo ha aceptado, se reintenta automáticamente',
            requested:
                'solicitada; los contactos que llegan aparecen en Contactos',
            transferred_earlier:
                'ya se solicitó antes, no se vuelve a solicitar',
            requested_elsewhere:
                'solicitada desde otra conexión, no llega a Messora',
            failed: 'no transferida, el plazo ha terminado',
        },
        historyStates: {
            pending: 'Meta aún no lo ha aceptado, se reintenta automáticamente',
            waiting: 'esperando a que Meta lo envíe desde el teléfono',
            nothing: 'no llegó nada desde el teléfono',
            running: 'transfiriéndose, {progress} %',
            done: 'transferido',
            declined: 'no compartido en el teléfono',
            transferred_earlier:
                'ya se solicitó antes, no se vuelve a solicitar',
            requested_elsewhere:
                'solicitado desde otra conexión, no llega a Messora',
            failed: 'no transferido, el plazo ha terminado',
        },
        historyHints: {
            running:
                'Meta recomienda mantener abierta la aplicación en el teléfono durante la transferencia.',
            nothing:
                'Hasta ahora no han llegado chats anteriores. Si en el teléfono no hay ninguno, Meta no envía nada. Si llegan más tarde, aparecerán aquí.',
            declined:
                'Si quiere compartirlo, desconecte en la aplicación del teléfono y vuelva a conectar el número; el historial se solicita entonces una vez más.',
            failed: 'Los chats anteriores no llegaron. Los mensajes nuevos y lo que escribe en el teléfono siguen llegando.',
        },
        help: {
            title: 'Lo que conviene saber si también usa el teléfono',
            devices:
                'Al conectar, Meta desvincula los ordenadores y tabletas vinculados al teléfono; después vuelva a vincularlos desde el teléfono. WhatsApp para Windows y Wear OS no son compatibles.',
            open: 'Si la aplicación del teléfono no se usa durante unos 14 días, Meta puede cerrar la conexión.',
            notSynced:
                'Los chats de grupo y las llamadas de voz y vídeo se quedan solo en el teléfono.',
            turnedOff:
                'En los chats individuales se desactivan los mensajes temporales, la visualización única y la ubicación en tiempo real. Las listas de difusión no se pueden usar; las existentes solo se pueden leer.',
            media: 'Las fotos y los archivos llegan solo para los últimos 14 días antes de conectar. Abra los anteriores en WhatsApp en el teléfono.',
            disconnect:
                'Para quitar la conexión, abra Ajustes → Cuenta → Business Platform en la aplicación del teléfono y desconéctela.',
            gap: 'El historial de chats se transfiere una sola vez. Si desconecta el número y lo vuelve a conectar, los mensajes enviados y recibidos en el teléfono mientras tanto no se importan a Messora; los encontrará en WhatsApp en el teléfono.',
        },
    },
    capacity: {
        title: 'Capacidad de envío por número',
        description:
            'Números con campañas enviando o en espera: el ritmo actual frente al máximo de Meta, la parte que queda para las campañas y el límite de mensajes.',
        line: '{rate} de {ceiling} mens./s · las campañas reciben {capacity}',
        limit: 'Límite de mensajes {used}/{limit} en 24 h',
        noLimit: 'Sin límite de mensajes',
    },
    numbers: {
        title: 'Números de teléfono',
        description:
            'El número predeterminado envía siempre que una solicitud o campaña no indique remitente.',
        empty: 'Aún no hay números de teléfono. Se importan al conectar o sincronizar una cuenta.',
        number: 'Número',
        verifiedName: 'Nombre verificado',
        account: 'Cuenta',
        quality: 'Calidad',
        messagingLimit: 'Límite de mensajes',
        throughput: 'Capacidad de envío: {level}',
        throughputs: { STANDARD: 'estándar', HIGH: 'alta' },
        perDay: '{count} persona en 24 horas|{count} personas en 24 horas',
        unlimited: 'Ilimitado',
        limitAssumed:
            'Meta aún no ha comunicado el límite de mensajes. Hasta entonces, las campañas llegan como máximo a {count} personas al día.',
        throughputMps: 'Capacidad de envío',
        coexistence: 'También en el teléfono',
        capWarning:
            'Este número también se usa en la aplicación WhatsApp Business, por lo que Meta permite como máximo {mps} mensajes por segundo. Las campañas grandes tardan más.',
        perSecond: '{mps} msj/s',

        nameStatus: {
            PENDING_REVIEW: 'Nombre visible en revisión',
            DECLINED: 'Nombre visible rechazado',
            EXPIRED: 'Nombre visible caducado',
        },
        newNameStatus: {
            PENDING_REVIEW: 'Nuevo nombre en revisión',
            DECLINED: 'Nuevo nombre rechazado',
        },
        nameProblem: {
            pending_review:
                'Meta aún está revisando el nombre visible del número. Hasta que lo apruebe, rechaza la mayoría de los mensajes: espere con esta campaña. El estado está en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
            declined:
                'Meta ha rechazado el nombre visible del número y no acepta sus mensajes. Cambie el nombre en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
            expired:
                'La aprobación del nombre visible ha caducado y Meta no acepta los mensajes del número. Vuelva a enviar el nombre en WhatsApp Manager, en Herramientas de la cuenta, Números de teléfono.',
        },
        signalsChecked: 'Comprobado con Meta {when}',
        default: 'Predeterminado',
        setDefault: 'Establecer como predeterminado',
        defaultChanged: 'Número predeterminado cambiado.',
        notificationMode: 'Modo de notificaciones',
        notificationOnly: 'Solo notificaciones',
        notificationOffLabel: 'Bandeja de entrada',
        notificationOn: 'El modo de notificaciones está activado.',
        notificationOff:
            'El modo de notificaciones está desactivado; la bandeja de entrada vuelve a mostrar este número.',
        notificationConfirmTitle: '¿Usar {number} solo para notificaciones?',
        notificationConfirmBody:
            'Sus conversaciones salen de la bandeja de entrada, y la IA, las automatizaciones y las respuestas automáticas dejan de responder en él. Las respuestas se siguen guardando y llegan a sus webhooks (reply.received); una palabra de baja como STOP o İPTAL da de baja al destinatario.',
        notificationConfirm: 'Activar',
        qualities: {
            unknown: 'Desconocida',
            high: 'Alta',
            medium: 'Media',
            low: 'Baja',
        },
    },
    webhook: {
        title: 'Configuración del webhook',
        description:
            'Introduzca estos valores en el panel de la aplicación de Meta, en WhatsApp → Configuración. La URL de devolución de llamada debe ser accesible por HTTPS pública.',
        signatureOff: 'La verificación de firmas está desactivada',
        signatureOffHint:
            'Ninguna cuenta tiene secreto de la aplicación, así que se rechaza cada webhook de Meta: no llegan mensajes entrantes ni actualizaciones de entrega. Añada el secreto de la aplicación a una cuenta (Editar / sustituir token).',
        callbackUrl: 'URL de devolución de llamada',
        verifyToken: 'Token de verificación',
        copyCallbackUrl: 'Copiar URL de devolución de llamada',
        copyVerifyToken: 'Copiar token de verificación',
        copied: '{label} copiado',
        copyFailed: 'Aquí no se permite copiar; seleccione el texto.',
        fields: 'Suscríbase a estos campos',
    },
    meta: {
        tab: 'WhatsApp / Meta',
        title: 'Conexión con WhatsApp / Meta',
        unavailable: {
            title: 'Por ahora no se pueden crear conexiones nuevas',
            body: 'Sus números conectados siguen funcionando. Para conectar uno nuevo, escriba a nuestro soporte.',
            support: 'Contactar con soporte',
        },
        description:
            'Conecte la aplicación de Meta propia de su empresa. Messora solo usa sus credenciales: los webhooks de Meta llegan a su propia dirección y se verifican con su secreto de la aplicación.',
        method: {
            title: 'Método de conexión',
            ownApp: 'Su propia aplicación de Meta',
            ownAppHint:
                'Cree una aplicación de Meta, añada WhatsApp e introduzca aquí su ID de aplicación, su secreto de la aplicación y un token de usuario del sistema. Control total; disponible ya.',
            techProvider: 'Messora como Tech Provider',
            soon: 'Próximamente',
            techProviderHint:
                'Conéctese con Meta en unos pocos clics, sin crear una aplicación. Disponible cuando Meta apruebe a Messora como Tech Provider.',
            techProviderHintOn:
                'Conéctese con Meta en unos pocos clics a través de la aplicación de Meta de Messora, sin crear una aplicación.',
        },
        steps: {
            title: 'Conectar su propia aplicación de Meta',
            description: 'Siga los pasos en orden.',
            app: {
                title: 'Crear una aplicación de Meta',
                body: 'En Meta for Developers → Mis aplicaciones → Crear aplicación, elija el tipo Negocio y añada el producto WhatsApp. En Configuración de la aplicación → Información básica encontrará el ID y el secreto de la aplicación.',
                link: 'Abrir Meta for Developers',
            },
            token: {
                title: 'Crear un token de usuario del sistema',
                body: 'En Configuración del negocio → Usuarios del sistema, añada un usuario del sistema administrador, asígnele su aplicación y su cuenta de WhatsApp, y genere un token que no caduque nunca con whatsapp_business_messaging y whatsapp_business_management.',
            },
            account: {
                title: 'Introducir las credenciales',
                body: 'ID de la aplicación, secreto de la aplicación, el token de usuario del sistema y el ID de su cuenta de WhatsApp Business. Messora los comprueba con Meta antes de guardarlos; los secretos se guardan cifrados y no se vuelven a mostrar.',
                connect: 'Conectar cuenta',
                another: 'Conectar otra cuenta',
                manage: 'Sustituya credenciales y gestione números en Canales.',
            },
            webhook: {
                title: 'Configurar el webhook en su aplicación',
                body: 'En su aplicación, abra WhatsApp → Configuración → Webhook → Editar, pegue la URL de devolución de llamada y el token de verificación de abajo y haga clic en «Verificar y guardar». Después, suscríbase a estos campos:',
            },
            test: {
                title: 'Probar la conexión',
                body: 'Messora comprueba el token, los números de teléfono y la suscripción al webhook de su aplicación en la cuenta de WhatsApp (y la crea si falta), y después muestra si llegan webhooks.',
            },
        },
        hostUrl: 'Dirección alternativa',
        hostUrlHint:
            'La dirección propia de su espacio de trabajo acepta los mismos webhooks, para configuraciones existentes. Es preferible la URL de devolución de llamada de arriba: no cambia con su dominio.',
        rotate: {
            open: 'Nueva dirección',
            title: '¿Crear una nueva dirección de webhook?',
            description:
                'Úselo si la dirección se ha filtrado. Introduzca la nueva URL de devolución de llamada en su aplicación de Meta; la antigua sigue funcionando durante el periodo que elija.',
            grace: 'La dirección antigua sigue funcionando',
            graceNone: 'Deja de funcionar de inmediato',
            graceDay: 'durante 24 horas',
            grace3: 'durante 3 días',
            graceWeek: 'durante 7 días',
            confirm: 'Crear nueva dirección',
            done: 'Nueva dirección de webhook creada. Introdúzcala en su aplicación de Meta.',
            previousUntil:
                'La dirección anterior sigue funcionando hasta el {date}.',
        },
        verify: {
            open: 'Nuevo token de verificación',
            title: '¿Sustituir el token de verificación?',
            description:
                'Meta solo lo pide al verificar la URL de devolución de llamada. El token antiguo deja de funcionar de inmediato; introduzca el nuevo cuando vuelva a verificar.',
            confirm: 'Sustituir',
            done: 'Token de verificación sustituido.',
        },
        health: {
            title: 'Estado de la conexión',
            description:
                'Lo que Messora ve de los webhooks que envía su aplicación.',
            lastWebhook: 'Último webhook',
            never: 'Ninguno todavía',
            signatureFailures: 'Firmas rechazadas',
            lastAt: 'último el {date}',
            mismatches: 'Eventos de cuentas no conectadas',
            noSecret:
                'Ninguna cuenta tiene todavía secreto de la aplicación, así que se rechaza cada webhook de Meta.',
            signatureHint:
                'Los webhooks recientes tenían una firma incorrecta. Compruebe que el secreto de la aplicación pertenece a la aplicación cuyo webhook apunta aquí.',
            mismatchHint:
                'Su aplicación ha enviado eventos de la cuenta de WhatsApp {waba}, que no está conectada aquí; se han descartado. Conecte esa cuenta o cancele su suscripción en su aplicación.',
            tokens: 'Tokens de acceso',
        },
        test: {
            button: 'Probar conexión',
            ok: 'La conexión funciona.',
            failed: 'La prueba ha detectado un problema.',
            none: 'Conecte primero una cuenta; la prueba se ejecuta por cuenta.',
            keys: {
                app_secret: 'Credenciales de la aplicación',
                token: 'Token de acceso',
                phone_numbers: 'Números de teléfono',
                subscription: 'Suscripción al webhook',
                webhook_target: 'Dirección del webhook',
                webhook: 'Webhooks recibidos',
                inbound: 'Mensajes de clientes',
            },
            codes: {
                app_secret_missing:
                    'No hay ningún secreto de la aplicación guardado, así que se rechazan los webhooks de esta cuenta. Añádalo con Editar / sustituir token.',
                app_id_missing:
                    'No hay ningún ID de aplicación guardado; no se puede comprobar el token con su aplicación ni crear plantillas con contenido multimedia.',
                app_ok: 'El ID y el secreto de la aplicación están guardados.',
                token_invalid: 'Meta ha rechazado el token: {detail}',
                token_unchecked:
                    'Meta no ha indicado la caducidad del token. Compruebe que el ID y el secreto de la aplicación pertenecen a la misma aplicación, o use un token de usuario del sistema.',
                token_other_app:
                    'El token pertenece a la aplicación {token_app}, no al ID de aplicación {app_id}. Use un token de usuario del sistema de la misma aplicación.',
                token_expires:
                    'El token caduca el {expires_at}. Sustitúyalo por un token de usuario del sistema que no caduque nunca.',
                token_ok: 'Válido y no caduca nunca.',
                numbers_error:
                    'Meta se ha negado a mostrar los números de teléfono: {detail}',
                numbers_none:
                    'La cuenta de WhatsApp aún no tiene ningún número de teléfono; añada uno en el Administrador de WhatsApp.',
                numbers_ok: 'Se han encontrado {count} número(s) de teléfono.',
                subscription_error:
                    'No se ha podido leer ni crear la suscripción al webhook: {detail}',
                subscribed_now:
                    'Su aplicación no estaba suscrita a los webhooks de la cuenta; Messora la ha suscrito ahora.',
                subscribed:
                    'Su aplicación está suscrita a los webhooks de la cuenta.',
                not_subscribed:
                    'Su aplicación sigue sin estar suscrita a los webhooks de la cuenta.',
                webhook_none:
                    'Aún no ha llegado ningún webhook. Compruebe la URL de devolución de llamada, el token de verificación y los campos suscritos en su aplicación; el primer evento llega con el siguiente mensaje o estado.',
                webhook_unknown: 'No se ha podido leer el estado del webhook.',
                webhook_signature:
                    'Llegan webhooks, pero el último ({at}) tenía una firma incorrecta. Compruebe el secreto de la aplicación.',
                webhook_ok: 'El último webhook llegó {at}.',
                target_ok:
                    'Meta envía los webhooks de mensajes de los números a Messora.',
                target_waba_elsewhere:
                    'La cuenta de WhatsApp envía los webhooks de mensajes de tu app a {url} (una URL de callback alternativa), no a Messora. Elimina la redirección o apúntala a la URL de callback de Messora.',
                target_number_elsewhere:
                    'Meta envía los webhooks de mensajes de {number} a {url} (la URL de callback alternativa del número), no a Messora. Elimina la redirección o apúntala a la URL de callback de Messora.',
                target_app_elsewhere:
                    'La URL de callback de tu app es {url}, no la de Messora. Introduce la URL de callback de Messora en la app (WhatsApp → Configuración).',
                target_unchecked:
                    'Meta no indicó adónde envía los webhooks de los números ({detail}); se omitió.',
                target_unreported:
                    'Meta no indicó adónde envía los webhooks de los números; se omitió.',
                inbound_none:
                    'Meta informa de que tus mensajes desde {number} se entregaron, pero nunca ha llegado un mensaje de un cliente (revisado durante {days} días). Si los clientes escriben a este número, Meta puede estar enviando sus mensajes a otra empresa o app: abre la Configuración del negocio de Meta → Cuentas → Cuentas de WhatsApp → la cuenta → el número → «Conversation routing» y elige tu app de Messora.',
                inbound_silent:
                    'Meta informa de que tus mensajes desde {number} se entregaron, pero no ha llegado ningún mensaje de clientes en {days} días (el último {at}). Si los clientes escriben a este número, Meta puede estar enviando sus mensajes a otra empresa o app: abre la Configuración del negocio de Meta → Cuentas → Cuentas de WhatsApp → la cuenta → el número → «Conversation routing» y elige tu app de Messora.',
                inbound_ok: 'Llegan mensajes de clientes; el último {at}.',
                inbound_quiet:
                    'Hay muy pocos mensajes en los últimos {days} días para saber si llegan los mensajes de los clientes.',
                inbound_unknown:
                    'No se pudieron leer los mensajes recientes de los números; se omitió.',
            },
        },
        explain: {
            where: 'Dónde corregirlo',
            details: 'Detalles',
            code: 'Código de Meta',
            raw: 'Texto original de Meta',
            trace: 'ID de traza (para soporte)',
        },
        tp: {
            numberTitle:
                '¿Se usa este número ahora en WhatsApp en un teléfono?',
            numberBody:
                'Antes de conectarlo debe eliminar la cuenta en la aplicación. El número deja de funcionar allí y WhatsApp borra sus chats y la copia de seguridad. Exporte antes los chats que necesite o use un segundo número: sirve cualquier línea que reciba SMS o llamadas, también una fija.',
            more: 'Tarifas, permisos y PIN',
            connectAnother: 'Conectar otro número',
            askSupport: 'Escriba a nuestro soporte',
            successNumber:
                'Los mensajes enviados a {phone} llegan ahora a su bandeja de entrada.',
            paymentMethodLink: 'Abrir WhatsApp Manager',
            title: 'Conectar con Meta',
            description:
                'Conecte su número de WhatsApp en la ventana de Meta: inicie sesión con Facebook, elija su negocio y su número e introduzca el código que reciba.',
            permissionsTitle: 'Lo que concede a Messora',
            scopes: {
                whatsapp_business_management:
                    'gestionar la cuenta de WhatsApp Business que elija: números, plantillas, configuración y webhooks',
                whatsapp_business_messaging:
                    'enviar y recibir mensajes en sus números',
                business_management:
                    'leer el portfolio empresarial que elija en la ventana, limitado a los activos que comparta',
            },
            revoke: 'Puede retirar el acceso de Messora en cualquier momento: aquí con Desconectar, o en Configuración del negocio de Meta → Integraciones.',
            billingTitle: 'Meta le factura los mensajes',
            billingHint:
                'Las tarifas de conversaciones y mensajes de WhatsApp las cobra Meta a su propia cuenta de WhatsApp Business, no Messora, incluso cuando se conecta a través de Messora. En la ventana de Meta o justo después, añada su propio método de pago en WhatsApp Manager (Añadir método de pago): sin él, Meta no entrega mensajes de pago como las plantillas de marketing y de utilidad.',
            pinTitle: 'PIN de verificación en dos pasos',
            pinHint:
                'Meta registra el número con un PIN de 6 dígitos. Si el número ya tiene uno, introdúzcalo.',
            pinAuto:
                'Dejar que Messora elija uno (se muestra una sola vez después)',
            pinOwn: 'Usar mi propio PIN',
            pinLabel: 'PIN de 6 dígitos',
            pinInvalid: 'El PIN tiene 6 dígitos.',
            pinShown:
                'El PIN de su número. Lo necesitará si algún día traslada el número y solo se muestra ahora: anótelo.',
            pinCopy: 'Copiar PIN',
            pinCopied: 'PIN copiado',
            connect: 'Conectar con Meta',
            sdkLoading: 'Cargando la ventana de Meta…',
            sdkFailed:
                'No se ha podido cargar la ventana de Meta. Asegúrese de que el navegador no bloquea facebook.com e inténtelo de nuevo.',
            popupOpen: 'Complete los pasos en la ventana de Meta…',
            cancelledByUser:
                'La ventana de Meta se cerró y no se conectó nada. Puede volver a intentarlo cuando quiera. ¿Necesita ayuda?',
            noNumber:
                'No se ha elegido ningún número de teléfono en la ventana de Meta.',
            metaError: 'Meta ha informado de un error: {message}',
            coexistence:
                'Los números que siguen en la aplicación WhatsApp Business (coexistencia) aún no son compatibles; elija un número para la Cloud API.',
            kindTitle: '¿Cómo se usará el número?',
            kindCloud: 'Solo en Messora',
            kindCloudHint:
                'Un número nuevo o uno que retire de WhatsApp en su teléfono.',
            kindApp: 'En el teléfono y en Messora',
            kindAppHint:
                'El número sigue en la aplicación WhatsApp Business de su teléfono.',
            app: {
                once: 'Sus contactos y los chats de los últimos 6 meses se transfieren a Messora una sola vez. Mantenga abierta la aplicación WhatsApp Business en el teléfono hasta que termine.',
                speed: 'Este número envía como máximo 20 mensajes por segundo. Es un límite de Meta.',
                devices:
                    'Los ordenadores y tabletas vinculados se desconectan de WhatsApp; después puede volver a vincularlos desde el teléfono.',
                controller:
                    'Su empresa es la responsable del tratamiento de sus contactos y chats. Messora los trata por cuenta de usted, como encargado del tratamiento.',
                dpa: 'Acuerdo de tratamiento de datos',
                confirm:
                    'He informado a mis clientes y tengo una base jurídica para transferir mis contactos y el historial de chats de los últimos 6 meses',
                confirmFirst:
                    'El número de esta cuenta también se usa en el teléfono. Para volver a conectarlo, elija antes «En el teléfono y en Messora» arriba y marque la confirmación.',
                chooseFirst:
                    'En la ventana de Meta se eligió un número de la aplicación WhatsApp Business. No se conectó nada. Para conectarlo, elija «En el teléfono y en Messora» arriba e inténtelo de nuevo.',
                region: 'Meta aún no permite conectar números de este país sin sacarlos de la aplicación WhatsApp Business. Puede usar el número solo en Messora.',
                update: 'La aplicación WhatsApp Business de su teléfono está desactualizada. Actualícela e inténtelo de nuevo.',
                disconnect:
                    'Este número sigue en la aplicación WhatsApp Business de su teléfono. La conexión en Meta se elimina allí: abra Ajustes → Cuenta → Business Platform y desconéctela.',
                elsewhereHint:
                    'Para transferirlo, elimine la conexión anterior en la aplicación del teléfono (Ajustes → Cuenta → Business Platform) y vuelva a conectar el número aquí.',
                reconnectOnly:
                    'Ahora mismo no se puede conectar un número nuevo que siga en el teléfono. Con esta opción solo puede volver a conectar un número que ya conectó así, desde su cuenta más abajo.',
                leftConfirm:
                    'Este número ya no se usa en la aplicación WhatsApp Business',
                cancelTitle: '¿Cancelar la conexión?',
                cancelBody:
                    'Los datos del teléfono ya se solicitaron para Messora, y Meta acepta esa solicitud una sola vez. Si cancela ahora, los datos en camino pueden perderse y no podrán volver a solicitarse para este número. Para terminar la conexión, no cancele: reintente o vuelva a conectar el número.',
                syncTitle: 'Transferencia desde el teléfono',
                contacts: 'Contactos',
                history: 'Historial de chats',
                states: {
                    pending:
                        'aún no aceptado por Meta, se reintenta automáticamente',
                    requested: 'solicitado, llega desde el teléfono',
                    transferred_earlier:
                        'ya solicitado, no se vuelve a solicitar; puede que aún esté llegando',
                    requested_elsewhere:
                        'según Meta, ya se solicitó mediante otra conexión; no llegará a Messora',
                    failed: 'no transferido, el plazo ha terminado',
                },
            },
            running: 'Conectando…',
            steps: {
                exchange: 'Comprobar lo que ha concedido Meta',
                claim: 'Reservar la cuenta para este espacio de trabajo',
                subscribe: 'Recibir los webhooks de la cuenta',
                register: 'Registrar el número',
                sync_contacts: 'Solicitar los contactos al teléfono',
                sync_history: 'Solicitar el historial de chats al teléfono',
                finish: 'Activar la cuenta',
            },
            success: '{name} está conectada.',
            paymentMethod:
                'Para enviar plantillas de mensaje, añada su método de pago en WhatsApp Manager; estas tarifas las factura Meta, no Messora.',
            failed: 'La conexión se ha detenido en «{step}».',
            retry: 'Intentar de nuevo',
            retryWithMeta: 'Volver a conectar con Meta',
            cancel: 'Abandonar',
            cancelled: 'Se ha abandonado la conexión sin terminar.',
            unfinished: 'Conexiones sin terminar',
            accountsTitle:
                'Cuentas conectadas a través de la aplicación de Meta de Messora',
            disconnect: 'Desconectar',
            disconnectTitle: '¿Desconectar {name} de Messora?',
            disconnectBody:
                'La aplicación de Messora deja de recibir los eventos de esta cuenta y ya no se envía nada desde ella. Las conversaciones y el historial se conservan. Puede volver a conectarla con Meta.',
            disconnected: 'Desconectada de la aplicación de Meta de Messora.',
            errors: {
                code_required:
                    'El código de la ventana de Meta ya se ha usado o ha caducado (dura cinco minutos). Vuelva a conectar con Meta.',
                code_invalid:
                    'Meta no ha aceptado el código de su ventana. Vuelva a conectar con Meta.',
                token_check_failed:
                    'Meta no ha podido confirmar lo concedido. Inténtelo de nuevo en un momento.',
                token_invalid:
                    'Meta indica que el acceso concedido ya no es válido. Vuelva a conectar con Meta.',
                token_other_app:
                    'El acceso pertenece a otra aplicación de Meta.',
                waba_not_granted:
                    'La ventana de Meta no ha compartido esta cuenta de WhatsApp Business con Messora. Vuelva a conectar y selecciónela.',
                phone_not_in_waba:
                    'El número no pertenece a la cuenta de WhatsApp Business elegida.',
                phone_ambiguous:
                    'La cuenta de WhatsApp Business elegida tiene varios números y Meta no indica cuál se eligió. Vuelva a conectar con Meta y cree una cuenta nueva para este número, o elija una que tenga un solo número.',
                reconnect_other_number:
                    'En la ventana de Meta se eligió un número que no pertenece a esta cuenta. No se cambió nada. Vuelva a conectar y elija el número desconectado.',
                coexistence_required:
                    'Este número se usa en la aplicación WhatsApp Business de un teléfono. No se cambió nada. Vuelva a conectarlo con «En el teléfono y en Messora» arriba.',
                coexistence_disabled:
                    'En este espacio de trabajo aún no se pueden conectar números nuevos que sigan en el teléfono. En la ventana de Meta, elija el número que ya había conectado.',
                system_token_invalid:
                    'El acceso de Messora a Meta no funciona en este momento. Escriba a nuestro equipo de soporte.',
                system_token_no_access:
                    'Messora no tiene acceso a esta cuenta de WhatsApp Business. Escriba a nuestro equipo de soporte.',
                takeover_unconfirmed:
                    'El número está en la aplicación WhatsApp Business de un teléfono y no se tocó. Si debe salir de la aplicación, escriba a nuestro equipo de soporte.',
                left_app_unconfirmed:
                    'Este número estaba conectado junto con la aplicación del teléfono y Meta no indica si sigue ahí. Si ya no se usa allí, confírmelo y reintente.',
                number_check_failed:
                    'Meta no indicó si el número se usa en la aplicación de un teléfono, así que no se tocó. Inténtelo de nuevo en unos minutos.',
                number_limit:
                    'Su plan no permite más números. Mejórelo o desconecte un número que ya no use.',
                waba_in_use:
                    'Esta cuenta de WhatsApp Business está conectada a otro espacio de trabajo de Messora.',
                waba_connected_own_app:
                    'Esta cuenta de WhatsApp Business está conectada con su propia aplicación de Meta. Desactive esa cuenta en Canales (su historial se conserva) e inténtelo de nuevo.',
                subscribe_failed:
                    'La aplicación de Messora no ha podido suscribirse a los webhooks de la cuenta. Inténtelo de nuevo.',
                register_failed:
                    'Meta no ha registrado el número. Si ya tiene un PIN de verificación en dos pasos, introdúzcalo e inténtelo de nuevo.',
                finish_failed:
                    'No se ha podido leer la cuenta desde Meta. Inténtelo de nuevo.',
                number_in_use: 'Este número pertenece a otra cuenta conectada.',
                internal:
                    'Messora no ha podido completar este paso. Inténtelo de nuevo.',
            },
        },
    },
};
export default channels;
