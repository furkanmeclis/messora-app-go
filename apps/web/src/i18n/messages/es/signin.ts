import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub / Google. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Usar una llave de acceso',
        or: 'o',
        unsupported: 'Este navegador no admite llaves de acceso.',
        cancelled:
            'Se ha cerrado la solicitud de la llave de acceso. Vuelva a intentarlo.',
        failed: 'No se ha podido verificar esta llave de acceso. Vuelva a intentarlo o use su contraseña.',
    },
    oauth: {
        continueWith: 'Continuar con {provider}',
        signupWith: 'Registrarse con {provider}',
        errors: {
            OAUTH_PROVIDER_DISABLED:
                'Este método de inicio de sesión no está disponible.',
            OAUTH_STATE_INVALID:
                'El intento de inicio de sesión ha caducado o ya se ha utilizado. Vuelva a empezar.',
            OAUTH_FAILED:
                'El proveedor no ha confirmado el inicio de sesión. Vuelva a intentarlo.',
            OAUTH_EMAIL_UNVERIFIED:
                'Su cuenta en ese servicio no tiene una dirección de correo electrónico verificada. Verifíquela primero en el proveedor.',
            OAUTH_NO_ACCOUNT:
                'No hay ninguna cuenta de Messora para esta dirección. Inicie sesión con su contraseña o solicite una invitación.',
            OAUTH_ACCOUNT_UNVERIFIED:
                'Confirme primero su dirección de correo electrónico de Messora y después vincule esta cuenta.',
            OAUTH_IDENTITY_TAKEN:
                'Esta cuenta ya está vinculada a otra cuenta de Messora.',
            OAUTH_ALREADY_LINKED:
                'Ya hay una cuenta de este proveedor vinculada. Desvincúlela primero.',
            INVALID_CREDENTIALS:
                'Su cuenta no tiene acceso a este espacio de trabajo.',
            denied: 'El inicio de sesión se ha cancelado en el proveedor.',
            generic: 'No se ha podido iniciar sesión. Vuelva a intentarlo.',
        },
        signupNotice:
            '{provider} ha confirmado {email}. Elija una contraseña y ponga nombre a su empresa para terminar.',
    },
    passkeys: {
        title: 'Llaves de acceso',
        description:
            'Inicie sesión con su huella, su cara o el PIN del dispositivo, sin contraseña ni código. Una llave de acceso cuenta como autenticación en dos pasos.',
        add: 'Añadir una llave de acceso',
        name: 'Nombre del dispositivo',
        namePlaceholder: 'p. ej. MacBook, iPhone',
        save: 'Guardar',
        none: 'Aún no hay llaves de acceso.',
        created: 'Añadida el {date}',
        lastUsed: 'Último uso: {date}',
        neverUsed: 'Aún no se ha usado',
        synced: 'Sincronizada',
        rename: 'Cambiar nombre',
        remove: 'Quitar',
        removeTitle: '¿Quitar esta llave de acceso?',
        removeBody: 'Ya no podrá iniciar sesión con ella.',
        added: 'Llave de acceso añadida.',
        renamed: 'Nombre de la llave de acceso cambiado.',
        removed: 'Llave de acceso quitada.',
        unavailable:
            'Las llaves de acceso funcionan en las direcciones de Messora (app.{base} y el subdominio propio de su empresa), no en dominios personalizados.',
        unsupported: 'Este navegador no puede crear llaves de acceso.',
        totpCode: 'Código de autenticación',
        totpHint:
            'Confirme con un código de su app de autenticación para añadir o quitar una llave de acceso.',
    },
    linked: {
        title: 'Cuentas vinculadas',
        description:
            'Inicie sesión con GitHub o Google. Para vincular y desvincular se necesita una confirmación reciente.',
        link: 'Vincular',
        unlink: 'Desvincular',
        unlinkTitle: '¿Desvincular {provider}?',
        unlinkBody:
            'Ya no podrá iniciar sesión con ella. Su contraseña sigue funcionando.',
        linkedAs: 'Vinculada como {email}',
        notLinked: 'Sin vincular',
        linkedDone: 'Cuenta de {provider} vinculada.',
        unlinked: 'Cuenta de {provider} desvinculada.',
    },
    admin: {
        nav: 'Métodos de inicio de sesión',
        accountNav: 'Mi seguridad',
        title: 'Métodos de inicio de sesión',
        description:
            'Inicio de sesión con GitHub y Google para las personas de las empresas. Ambos están desactivados hasta que añada el cliente y los active.',
        allowSignup: 'Permitir el registro con GitHub o Google',
        allowSignupHint:
            'Una persona sin cuenta puede registrarse a través de un proveedor (se usa su dirección verificada).',
        enabled: 'Activado',
        clientId: 'ID de cliente',
        clientSecret: 'Secreto de cliente',
        secretSet: 'Guardado: introduzca uno nuevo para sustituirlo',
        secretUnset: 'Sin configurar',
        callbackUrl: 'URL de retorno',
        callbackHint: 'Registre esta URI de redirección en el proveedor.',
        mobileTitle: 'App móvil',
        mobileHint:
            'Los ID de cliente OAuth de la app de Messora (Google Cloud → Credenciales, tipo Android o iOS). Separe varios con comas. Sin ninguno, la app no ofrece el inicio de sesión con Google.',
        androidClientIds: 'ID de cliente de Android',
        iosClientIds: 'ID de cliente de iOS',
        saved: 'Configuración de inicio de sesión guardada.',
        save: 'Guardar',
        clearSecret: 'Quitar secreto',
        accountTitle: 'Mi seguridad',
        accountDescription:
            'Llaves de acceso para el panel de administración. La autenticación en dos pasos sigue activa como vía de recuperación.',
    },
};
export default signin;
