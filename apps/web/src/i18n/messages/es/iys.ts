import type { Messages } from '../en';

const iys: Messages['iys'] = {
    notInstalled: {
        title: 'Instala primero la extensión İYS',
        body: 'İYS es una extensión gratuita del Mercado. Solo se aplica en Turquía y solo a los números de teléfono de clientes en Turquía (+90).',
        open: 'Abrir İYS en el Mercado',
    },
    scope: 'Las comprobaciones de İYS solo se aplican a las plantillas de marketing enviadas a números turcos (+90). Otros países y los mensajes de servicio no se ven afectados.',
    requirement: {
        required:
            'La plataforma exige İYS o un consentimiento registrado para marketing a números +90.',
        exempt: 'Tu empresa está exenta del requisito de İYS.',
    },
    settings: {
        title: 'Conexión',
        description:
            'Tu integrador de İYS, tus códigos de İYS y de marca y quién envía los mensajes.',
        provider: 'Integrador',
        providers: {
            iletimerkezi: 'İleti Merkezi',
            netgsm: 'NetGSM',
            direct: 'Acceso directo a İYS',
        },
        providerHints: {
            iletimerkezi: 'Clave API y hash de tu cuenta de İleti Merkezi.',
            netgsm: 'Tu código de usuario y contraseña de NetGSM; NetGSM también informa a Messora de los cambios de consentimiento.',
            direct: 'Tu propio usuario de la API de İYS (empresas con acceso directo).',
        },
        iysCode: 'Código de İYS',
        brandCode: 'Código de marca',
        credentials: 'Credenciales',
        credentialsSet:
            'Guardadas (terminan en {hint}). Introduce valores nuevos para sustituirlas.',
        credentialsSetNoHint:
            'Guardadas. Introduce valores nuevos para sustituirlas.',
        clearCredentials: 'Eliminar las credenciales guardadas',
        sender: 'Remitente',
        senderKinds: {
            company: 'Empresa',
            sole_trader: 'Empresario individual',
        },
        tradeName: 'Razón social',
        mersis: 'Número MERSİS',
        soleTraderName: 'Nombre del titular',
        soleTraderId: 'Número de identidad del titular (T.C.)',
        soleTraderIdSet: 'Guardado; vuelve a introducirlo solo para cambiarlo.',
        recipientType: 'Destinatarios',
        recipientTypes: {
            BIREYSEL: 'Particulares (BİREYSEL)',
            TACIR: 'Empresas (TACİR)',
        },
        reportMode: 'Comunicación de bajas a İYS',
        reportModes: {
            approval: 'Tras mi aprobación',
            automatic: 'Automáticamente',
            off: 'No a través de Messora',
        },
        reportModeHints: {
            approval:
                'Cada baja te espera; vence tres días hábiles después de la baja.',
            automatic: 'Las bajas se envían a İYS a medida que llegan.',
            off: 'Comunicas tú las bajas; Messora te avisa igualmente de cada una.',
        },
        notify: 'A quién se avisa',
        notifyHint: 'Nadie elegido: propietarios y administradores.',
        saved: 'Ajustes de İYS guardados',
        test: 'Probar la conexión',
        testOk: 'La conexión funciona.',
        testFailed: 'La conexión no funcionó: {message}',
        verified: 'Verificada el {date}',
        notVerified: 'Aún no probada',
        webhook: 'Dirección para NetGSM',
        webhookHint:
            'Da esta dirección a NetGSM para los cambios de consentimiento de İYS. Mantenla en privado.',
        copy: 'Copiar',
        copied: 'Copiado',
        keywords: 'Palabras de baja',
        keywordsBody:
            'Los clientes detienen el marketing con tus palabras de baja (Ajustes › Consentimiento y baja). Añade frases turcas como «istemiyorum» para que se entienda a los clientes turcos.',
        addPhrases: 'Añadir las frases turcas sugeridas',
        phrasesAdded: 'Frases añadidas a tus palabras de baja',
        openConsent: 'Abrir los ajustes de consentimiento',
        testErrors: {
            not_configured:
                'elija primero su integrador İYS, introduzca las credenciales y guarde.',
            auth: 'el integrador rechazó las credenciales, el acceso a la API está desactivado o la marca İYS no está activa.',
            rate_limited:
                'el integrador avisa de demasiadas solicitudes; inténtelo de nuevo en un minuto.',
            invalid:
                'el integrador rechazó la solicitud; revise el código İYS y el código de marca.',
            other: 'no se pudo contactar con el integrador; inténtelo más tarde.',
        },
    },
    field: {
        api_key: 'Clave API',
        api_hash: 'Hash de la API',
        user_code: 'Código de usuario',
        password: 'Contraseña',
        username: 'Nombre de usuario',
        sandbox: 'Entorno de pruebas (sí/no)',
    },
    reports: {
        title: 'Comunicaciones de baja',
        description:
            'Bajas de WhatsApp de números turcos, que deben comunicarse a İYS en tres días hábiles.',
        empty: 'Aún no hay comunicaciones.',
        all: 'Todas',
        columns: {
            phone: 'Número',
            consentAt: 'Baja',
            source: 'Origen',
            due: 'Vence',
            state: 'Estado',
        },
        states: {
            awaiting_approval: 'Pendiente de aprobación',
            queued: 'En cola',
            sent: 'Enviada',
            failed: 'Fallida',
            cancelled: 'Cancelada',
        },
        sources: {
            keyword: 'Palabra clave',
            manual: 'Cambiado por un miembro',
            import: 'Importación',
            api: 'API',
            automation: 'Automatización',
            meta_user_preferences: 'Detenido en WhatsApp',
        },
        approve: 'Enviar a İYS',
        approved: 'Puesta en cola para İYS',
        cancel: 'No enviar',
        cancelTitle: '¿No comunicar esta baja?',
        cancelBody: 'Indica el motivo. Se guarda en el registro de auditoría.',
        cancelReason: 'Motivo',
        cancelled: 'Comunicación cancelada',
        overdue: 'Vencida',
        attempts: '{n} intentos; último error: {error}',
        more: 'Mostrar más',
    },
    templates: {
        title: 'Revisión de plantillas de marketing',
        description:
            'Solo sugerencias: lo que parece faltar a cada plantilla de marketing para İYS. No se bloquea nada.',
        empty: 'No hay plantillas de marketing.',
        ok: 'No parece faltar nada',
        findings: {
            missing_trade_name: 'No aparece tu razón social',
            missing_mersis: 'No aparece tu número MERSİS',
            missing_opt_out:
                'No hay forma de darse de baja (p. ej., «Responde RET para dejar de recibir»)',
            missing_contact:
                'No hay teléfono, dirección ni enlace para contactarte',
        },
    },
    evidence: {
        title: 'Pruebas de consentimiento',
        description:
            'Un CSV de los números turcos cuyo consentimiento, estado de İYS o comunicación cambió en el periodo (366 días como máximo). Nunca incluye credenciales.',
        from: 'Desde',
        to: 'Hasta',
        download: 'Descargar CSV',
    },
    preflight: {
        title: 'İYS (números turcos)',
        inScope:
            '{n} números turcos (+90) reciben esta plantilla de marketing.',
        unconsented:
            '{n} de ellos no tienen consentimiento de marketing registrado.',
        checked:
            'İYS: {ret} rechazos (omitidos), {unknown} sin registro (enviados con aviso), {unavailable} se comprueban al iniciar la campaña.',
        consentedOnly: 'Enviar solo a quienes dieron su consentimiento',
        consentedOnlyHint:
            'Se omiten {n} números turcos sin consentimiento registrado. De lo contrario, también la reciben.',
        gateNeeded:
            'El inicio se detiene aquí hasta que elijas: instalar İYS o enviar solo a quienes dieron su consentimiento.',
        choose: 'Elegir',
        suggested:
            'Tu audiencia tiene números turcos. La extensión gratuita İYS los comprueba con İYS antes de enviar.',
        findings: 'A la plantilla parece faltarle:',
    },
    gate: {
        later: 'Ahora no',
        consentedOnlySet:
            'Solo quienes dieron su consentimiento recibirán esta campaña. Iníciala de nuevo.',
    },
    recommend: {
        title: '¿Clientes en Turquía? Instala İYS (gratis)',
        body: 'Tus contactos incluyen números turcos (+90). La extensión İYS comprueba el consentimiento de marketing con İYS y comunica las bajas. Solo se aplica en Turquía.',
        open: 'Abrir İYS en el Mercado',
    },
    openSettings: 'Abrir los ajustes de İYS',
};
export default iys;
