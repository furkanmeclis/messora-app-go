import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: 'Configurar {organization}',
    welcome: 'Le damos la bienvenida a Messora',
    welcomeBody:
        'Con unos pocos pasos su espacio de trabajo estará listo. Puede omitir cualquier paso y cambiarlo más tarde en Configuración.',
    start: 'Empezar',
    stepOf: 'Paso {current} de {total}',
    exit: 'Terminar más tarde',
    saveAndContinue: 'Guardar y continuar',
    steps: {
        organization: 'Organización',
        industry: 'Sector',
        language: 'Idioma',
        region: 'Fecha y hora',
        email: 'Correo electrónico',
        whatsapp: 'WhatsApp',
        security: 'Seguridad',
        team: 'Equipo',
    },
    industry: {
        title: 'Su sector',
        body: 'Elija su sector: le sugeriremos plantillas, automatizaciones y consejos de ejemplo adaptados a él.',
    },
    whatsappMethod: {
        techProvider: 'Conectar con Meta (recomendado)',
        techProviderHint:
            'Inicie sesión con Facebook y elija o cree su cuenta de WhatsApp Business: sin tokens que copiar.',
        ownApp: 'Mi propia app de Meta',
        ownAppHint:
            'Use la app, el usuario del sistema y el token que usted mismo configuró en Meta.',
        inProgress: 'Hay una conexión con Meta en curso: {name}.',
    },
    organization: {
        title: 'Su organización',
        body: 'El nombre y el logotipo aparecen en el panel y en la página de inicio de sesión.',
    },
    language: {
        title: 'Idioma',
        body: 'El idioma del panel para usted y el predeterminado para su equipo.',
    },
    region: {
        title: 'Fecha y hora',
        body: 'Cómo se muestran las fechas y horas en todo el panel.',
    },
    email: {
        title: 'Correo electrónico saliente',
        body: 'Conecte un servidor SMTP para enviar invitaciones y restablecimientos de contraseña.',
    },
    whatsapp: {
        title: 'Conectar WhatsApp',
        body: 'Añada su cuenta de WhatsApp Business de Meta. Necesita el ID de WABA y un token de acceso permanente.',
        connected: '{name} está conectada.',
        openChannels: 'Conectar una cuenta',
        later: 'Puede conectar cuentas en cualquier momento desde Canales.',
        name: 'Nombre de la cuenta',
        namePlaceholder: 'Acme WhatsApp',
        wabaId: 'ID de la cuenta de WhatsApp Business',
        appId: 'ID de la app',
        accessToken: 'Token de acceso permanente',
        appSecret: 'Clave secreta de la app',
        appSecretHint:
            'Verifica la firma de cada webhook que envía su app. Obligatorio.',
        connect: 'Conectar',
        connecting: 'Conectando…',
        guide: '¿Dónde encuentro estos datos?',
    },
    security: {
        title: 'Autenticación en dos pasos',
        body: 'Elija qué roles deben proteger su inicio de sesión con una app de autenticación.',
        recommendation: 'Recomendado para propietarios y administradores.',
    },
    team: {
        title: 'Invite a su equipo',
        body: 'Invite a personas ahora o más tarde desde Usuarios.',
        email: 'Dirección de correo electrónico',
        role: 'Rol',
        addAnother: 'Añadir otra persona',
        invite: 'Enviar invitaciones',
        invited: '{count} invitación enviada|{count} invitaciones enviadas',
        linkHint:
            'El correo electrónico está desactivado; copie cada enlace de invitación y envíelo usted mismo:',
        sentByEmail: 'Invitación enviada por correo',
        failed: 'No enviada',
        copyLink: 'Copiar enlace',
    },
    done: {
        title: 'Todo listo',
        body: 'Su espacio de trabajo está listo. Esto es lo que puede hacer a continuación:',
        next: {
            import: 'Importar sus contactos',
            template: 'Sincronizar sus plantillas de mensajes',
            automation: 'Crear una automatización de bienvenida',
            guide: 'Ver sugerencias para su sector',
        },
        open: 'Abrir el panel',
    },
};
export default wizard;
