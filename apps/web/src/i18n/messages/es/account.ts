import type { Messages } from '../en';

const account: Messages['account'] = {
    profile: {
        title: 'Perfil',
        description: 'Cómo le ve su equipo.',
        personalDetails: 'Datos personales',
        signedInAs: 'Sesión iniciada como {email} ({role}).',
        name: 'Nombre',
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
        memberSince: 'Miembro desde {date}',
        lastSignIn: 'Último inicio de sesión: {date}',
        twoFactorOn: 'Doble factor activado',
        twoFactorOff: 'Doble factor desactivado',
        overview: 'Su cuenta',
        permissions: '1 permiso|{count} permisos',
        quickLinks: 'Accesos directos',
        changePassword: 'Cambiar contraseña',
        manageTwoFactor: 'Autenticación en dos pasos',
        manageSessions: 'Dispositivos con sesión iniciada',
        personalTheme: 'Su combinación de colores',
        personalThemeHint: 'Solo para usted, en este dispositivo.',
        keyboardHint:
            'Pulse ? en cualquier lugar para ver los atajos de teclado.',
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
        mfaRequiredTitle: 'La autenticación en dos pasos es obligatoria',
        mfaRequiredBody:
            'Su rol requiere una aplicación de autenticación. Configúrela a continuación para acceder al panel.',
        score: 'Protección de la cuenta',
        scoreLevels: {
            strong: 'Alta',
            fair: 'Aceptable',
            weak: 'Requiere atención',
        },
        checks: {
            twoFactor: 'La autenticación en dos pasos está activada',
            twoFactorOff: 'Active la autenticación en dos pasos',
            recovery: 'Hay códigos de recuperación disponibles',
            sessions: 'Solo este dispositivo tiene la sesión iniciada',
            sessionsMany: '{count} dispositivos tienen la sesión iniciada',
        },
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
    },
    reauth: {
        title: 'Confirme que es usted',
        description:
            'Esta acción requiere una nueva confirmación, que será válida durante 10 minutos.',
        password: 'Contraseña',
        code: '…o código de autenticación',
        confirm: 'Confirmar',
    },
};
export default account;
