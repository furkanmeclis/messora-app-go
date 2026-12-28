import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Perfil',
        description: 'Cómo le ve su equipo.',
        personalDetails: 'Datos personales',
        name: 'Nombre',
        role: 'Rol',
        timezone: 'Zona horaria',
        language: 'Idioma',
        saved: 'Perfil guardado.',
        email: 'Correo electrónico',
        emailHint:
            'Su dirección de inicio de sesión en todos los espacios de trabajo.',
        regional: 'Idioma y región',
        regionalHint:
            'Las fechas y horas de todo el panel siguen esta configuración.',
        localTime: 'Su hora local: {time}',
        country: 'Su región',
        countryPlaceholder: 'Elija un país',
        countryHint:
            'Sugiere su idioma y zona horaria y determina qué avisos legales ve. La facturación sigue la región de la empresa.',
        useRegionDefaults: '¿Usar también {language} y la hora de {timezone}?',
        useRegionDefaultsAction: 'Usar',
        memberSince: 'Miembro desde {date}',
        personalTheme: 'Su combinación de colores',
        personalThemeHint: 'Solo para usted, en este dispositivo.',
    },
    emailChange: {
        open: 'Cambiar correo electrónico',
        title: 'Cambiar su correo electrónico',
        description:
            'Inicia sesión con {current} en todos los espacios de trabajo. Enviaremos un enlace de confirmación a la nueva dirección; el cambio se aplica en cuanto lo abra.',
        newEmail: 'Nuevo correo electrónico',
        submit: 'Enviar enlace de confirmación',
        sent: 'Revise {email} y abra el enlace para confirmar el cambio.',
    },
    security: {
        title: 'Seguridad',
        description:
            'Contraseña, autenticación en dos pasos y sesiones activas.',
        signedIn: 'Dispositivos conectados',
        mfaRequiredTitle: 'La autenticación en dos pasos es obligatoria',
        mfaRequiredBody:
            'Su rol requiere una aplicación de autenticación. Configúrela a continuación para acceder al panel.',
    },
    password: {
        title: 'Contraseña',
        description:
            'Al cambiarla se cerrará su sesión en todos los demás lugares.',
        current: 'Contraseña actual',
        new: 'Nueva contraseña',
        newHint: 'Al menos 12 caracteres.',
        show: 'Mostrar contraseña',
        hide: 'Ocultar contraseña',
        strength: {
            weak: 'Débil',
            fair: 'Aceptable',
            good: 'Buena',
            strong: 'Segura',
        },
        submit: 'Cambiar contraseña',
        changed: 'Contraseña cambiada. Se han cerrado las demás sesiones.',
    },
    sessions: {
        title: 'Dispositivos y sesiones',
        description:
            'La aplicación móvil de Messora en sus teléfonos y tabletas, y los navegadores con su cuenta abierta.',
        browsers: 'Navegadores',
        thisDevice: 'Este dispositivo',
        unknownAddress: 'Dirección desconocida',
        lastActive: '{ip} · última actividad {time}',
        signOut: 'Cerrar sesión',
        signOutOthers: 'Cerrar todas las demás sesiones',
        unknownDevice: 'Dispositivo desconocido',
        browser: 'Navegador',
        browserOn: '{browser} en {os}',
        ended: 'Sesión cerrada.',
        othersEnded: 'Se han cerrado todas las demás sesiones.',
        signOutOthersTitle: '¿Cerrar todas las demás sesiones?',
        signOutOthersText:
            'Aquí sigue con la sesión iniciada. En los demás dispositivos habrá que volver a entrar. Se olvidan todos los dispositivos reconocidos.',
    },
    devices: {
        title: 'Aplicación móvil',
        app: 'Aplicación Messora {version}',
        platform: {
            android: 'Android',
            ios: 'iOS',
        },
        unnamed: 'Teléfono o tableta',
        push: 'Notificaciones activadas',
        lastActive: 'Última actividad {time}',
        signOut: 'Cerrar sesión',
        confirmTitle: '¿Cerrar la sesión de {name}?',
        confirmBody:
            'La sesión de la aplicación en este dispositivo se cierra de inmediato y deja de recibir notificaciones. Para volver a iniciar sesión se necesitará su contraseña.',
        ended: 'Se ha cerrado la sesión del dispositivo.',
    },
    recognized: {
        title: 'Dispositivos reconocidos',
        description:
            'Mientras la autenticación en dos pasos esté desactivada, en estos dispositivos basta con su contraseña. En los demás le enviamos un código por correo.',
        thisDevice: 'Este dispositivo',
        app: 'Aplicación móvil',
        lastUsed: 'Último inicio de sesión {time}, reconocido hasta el {until}',
        forget: 'Olvidar',
        forgotten:
            'Dispositivo olvidado. El próximo inicio de sesión allí pedirá un código.',
    },
    twoFactor: {
        title: 'Autenticación en dos pasos',
        description:
            'Al iniciar sesión también se pide un código de una aplicación de autenticación como 1Password, Google Authenticator o Aegis.',
        on: 'Activada',
        off: 'Desactivada',
        qrAlt: 'Código QR para su aplicación de autenticación',
        scan: 'Escanee el código QR o introduzca esta clave manualmente:',
        code: 'Código de la aplicación',
        turnOn: 'Activar',
        turnOff: 'Desactivar',
        setUpNow: 'Configurar ahora',
        newCodes: 'Nuevos códigos de recuperación',
        turnedOff: 'Se ha desactivado la autenticación en dos pasos.',
        recoveryIntro:
            'Guarde estos códigos de recuperación en un lugar seguro. Cada uno sirve una vez si pierde su teléfono.',
        recoveryWarning: 'No se volverán a mostrar.',
        recoveryCopied: 'Códigos de recuperación copiados',
        savedThem: 'Ya los he guardado',
        enterCode: 'Introduzca el código que muestra ahora la aplicación:',
        newCodesTitle: '¿Crear nuevos códigos de recuperación?',
        newCodesText:
            'Los códigos que guardó antes dejan de funcionar al instante. Guarde los nuevos enseguida: solo se muestran una vez.',
        turnOffTitle: '¿Desactivar la autenticación en dos pasos?',
        turnOffText:
            'Para entrar bastará su contraseña. Si su empresa exige la autenticación en dos pasos, tendrá que configurarla de nuevo enseguida.',
        recoveryTitle:
            'La verificación en dos pasos está activada. Sus códigos de recuperación',
    },
    reauth: {
        title: 'Confirme que es usted',
        description:
            'Esta acción requiere una nueva confirmación, que será válida durante 10 minutos.',
        password: 'Contraseña',
        code: '…o código de autenticación',
        confirm: 'Confirmar',
    },
    deletion: {
        title: 'Eliminar cuenta',
        intro: 'Su cuenta se elimina {days} días después de solicitarlo. Hasta entonces, volver a iniciar sesión cancela la eliminación. Después no se puede deshacer.',
        cancelled:
            'Volvió a iniciar sesión el {date}, así que se canceló la eliminación de su cuenta. Su cuenta sigue igual.',
        whatSessions:
            'Se cierra su sesión en todos los dispositivos de inmediato.',
        whatErase:
            'A los {days} días se borran su perfil, sus métodos de inicio de sesión, llaves de acceso, dispositivos, ajustes de notificaciones y las claves de API que creó.',
        whatWorkspaces:
            'Los espacios de trabajo que comparte con otro propietario siguen sin usted. Para un espacio del que es el único propietario, usted elige: cederlo a otro miembro o eliminarlo con su cuenta.',
        whatKept:
            'Las facturas y demás registros de facturación que exige la ley se conservan sin sus datos de contacto. Los registros de auditoría solo guardan un ID anónimo. Las copias de seguridad se sobrescriben en {backupDays} días.',
        button: 'Eliminar mi cuenta…',
        notAllowed:
            'Los administradores de la plataforma no pueden eliminar su cuenta aquí. Pida primero a otro administrador que retire su acceso de administrador.',
        dialogTitle: '¿Eliminar su cuenta?',
        dialogDescription:
            'Confirme con su contraseña. Puede cancelar en un plazo de {days} días volviendo a iniciar sesión.',
        workspaces: 'Sus espacios de trabajo',
        workspacesHint:
            'Decida qué ocurre con cada espacio del que es el único propietario.',
        actions: {
            leave: 'Salir',
            transfer: 'Ceder',
            delete: 'Eliminar el espacio',
        },
        actionHints: {
            leave: 'Sale de este espacio, que sigue con sus otros propietarios.',
            transfer:
                'El miembro que elija pasa a ser propietario ahora. El cambio se mantiene aunque cancele la eliminación.',
            delete: 'Se elimina con su cuenta: se desconectan los números de WhatsApp, se detienen las campañas y automatizaciones, termina la suscripción y se borran los datos del espacio.',
        },
        newOwner: 'Nuevo propietario',
        password: 'Contraseña',
        code: 'Código de autenticación o de recuperación',
        codeHint: 'Su cuenta tiene activada la autenticación en dos pasos.',
        reason: '¿Por qué se va? (opcional)',
        confirm:
            'Entiendo que mi cuenta se eliminará de forma definitiva en {days} días si no vuelvo a iniciar sesión antes.',
        confirmWithWorkspaces:
            'Entiendo que mi cuenta y los espacios {workspaces} se eliminarán de forma definitiva en {days} días si no vuelvo a iniciar sesión antes.',
        submit: 'Eliminar mi cuenta',
        wrongPassword: 'La contraseña es incorrecta.',
    },
};
export default account;
