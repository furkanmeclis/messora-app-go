import type { Messages } from '../en';

const wizard: Messages['wizard'] = {
    title: 'Configurar {organization}',
    stepOf: 'Paso {current} de {total}',
    stepDone: 'completado',
    skip: 'Omitir por ahora',
    finish: 'Finalizar',
    exit: 'Terminar más tarde',
    steps: {
        industry: 'Sector',
        email: 'Correo electrónico',
        whatsapp: 'WhatsApp',
        team: 'Equipo',
    },
    industry: {
        title: 'Su sector',
        bodyConnected:
            'Enviamos a Meta plantillas de mensaje ya preparadas para su aprobación. Ningún cliente recibe una hasta que usted la envía. Los nombres, lugares y productos son ejemplos.',
        body: 'Añadimos algunas plantillas de mensaje listas para usar. Nada se envía hasta que usted lo envíe.',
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
    email: {
        title: 'Correo electrónico saliente',
        body: 'Conecte un servidor SMTP para enviar invitaciones y restablecimientos de contraseña.',
    },
    whatsapp: {
        bodyMeta:
            'Inicie sesión con Facebook, elija su número e introduzca el código que reciba. Lleva unos minutos.',
        titleConnected: 'Su número de WhatsApp está conectado',
        title: 'Conecte su número de WhatsApp',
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
    team: {
        title: 'Invite a su equipo',
        body: 'La invitación llega por correo. También puede finalizar sin invitar a nadie ahora.',
        email: 'Dirección de correo electrónico',
        role: 'Rol',
        addAnother: 'Añadir otra persona',
        invited: '{count} invitación enviada|{count} invitaciones enviadas',
        linkHint:
            'El correo electrónico está desactivado; copie cada enlace de invitación y envíelo usted mismo:',
        inviteAndFinish: 'Invitar y finalizar',
        copyLink: 'Copiar enlace',
    },
};
export default wizard;
