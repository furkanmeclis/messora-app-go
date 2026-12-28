import type { Messages } from '../en';

/** Passkeys and sign-in with GitHub, Google and Apple. */
const signin: Messages['signin'] = {
    passkey: {
        button: 'Usar una llave de acceso',
        signingIn: 'Iniciando sesión…',
        or: 'o',
        unsupported: 'Este navegador no admite llaves de acceso.',
        cancelled:
            'Se ha cerrado la solicitud de la llave de acceso. Vuelva a intentarlo.',
        failed: 'No se ha podido verificar esta llave de acceso. Vuelva a intentarlo o use su contraseña.',
    },
    oauth: {
        continueWith: 'Continuar con {provider}',
        signupWith: 'Registrarse con {provider}',
        appleContinue: 'Continuar con Apple',
        appleSignup: 'Registrarse con Apple',
        moveOn: 'Continuar',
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
            OAUTH_RELAY_NO_ACCOUNT:
                'Apple oculta su dirección de correo electrónico, por lo que Messora no puede encontrar la cuenta o la invitación a la que pertenece. Inicie sesión con la dirección a la que se envió la invitación y después vincule Apple en Cuenta → Seguridad.',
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
        relayNotice:
            'Apple oculta su propia dirección: los mensajes enviados a esta se le reenvían. Si ya tiene una cuenta o una invitación en otra dirección, inicie sesión con ella y vincule Apple en Cuenta → Seguridad.',
    },
    offer: {
        title: 'La próxima vez, sin contraseña',
        body: 'Añada una llave de acceso en este dispositivo: basta con su huella, su cara o el PIN del dispositivo, sin contraseña ni código.',
        add: 'Añadir una llave de acceso',
        later: 'Ahora no',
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
        addHint:
            'Tras el código, el navegador pide su huella, su rostro o su PIN.',
        addedBody:
            'La próxima vez podrá entrar con «{name}», sin contraseña ni código.',
        removedBody: '«{name}» ya no sirve para iniciar sesión.',
        cancelled: 'La ventana del navegador se cerró o caducó.',
    },
    linked: {
        title: 'Cuentas vinculadas',
        description:
            'Inicie sesión con GitHub, Google o Apple. Para vincular y desvincular se necesita una confirmación reciente.',
        link: 'Vincular',
        unlink: 'Desvincular',
        unlinkTitle: '¿Desvincular {provider}?',
        unlinkBody:
            'Ya no podrá iniciar sesión con ella. Su contraseña sigue funcionando.',
        linkedAs: 'Vinculada como {email}',
        relay: 'Apple oculta su dirección y le reenvía los mensajes enviados a esta.',
        relayOff:
            'Ha desactivado en Apple el reenvío de esta dirección: los mensajes que se envíen a ella no le llegan.',
        notLinked: 'Sin vincular',
        linkedDone: 'Cuenta de {provider} vinculada.',
        unlinked: 'Cuenta de {provider} desvinculada.',
    },
    admin: {
        nav: 'Métodos de inicio de sesión',
        accountNav: 'Mi cuenta',
        title: 'Métodos de inicio de sesión',
        description:
            'Inicio de sesión con GitHub, Google y Apple para las personas de las empresas. Cada método está desactivado hasta que añada sus datos y lo active.',
        allowSignup: 'Permitir el registro con GitHub, Google o Apple',
        allowSignupHint:
            'Una persona sin cuenta puede registrarse a través de un proveedor (se usa su dirección verificada).',
        emailCode: 'Código por correo en dispositivos nuevos',
        emailCodeHint:
            'Quien no tenga la autenticación en dos pasos introduce, después de la contraseña, un código recibido por correo en un dispositivo que no reconocemos. Envíe un correo de prueba desde los ajustes de la plataforma antes de activarlo.',
        mailMissing:
            'El remitente de correo de la plataforma no está configurado, por lo que no se puede activar.',
        olderApps: 'Permitir versiones antiguas de la aplicación',
        olderAppsHint:
            'Las versiones anteriores a la {version} no conocen el paso del código y por ahora entran sin él. Desactívelo cuando la {version} esté en las tiendas o fije la versión mínima de la aplicación en {version}.',
        olderOpen:
            'Versiones antiguas que ahora pueden entrar sin código: {platforms}',
        olderClosed: 'Ahora ninguna versión antigua puede entrar sin código.',
        appPasskeys: 'Llaves de acceso en la aplicación móvil',
        appPasskeysHint:
            'Al activarlo, el servidor comprueba los dos archivos de asociación del dominio principal.',
        appPasskeysMissing:
            'Configure antes los identificadores de la aplicación en el servidor. Falta: {missing}',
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
        apple: {
            keySet: 'Clave privada guardada: pegue una nueva para sustituirla',
            keyUnset: 'Clave privada sin configurar',
            servicesId: 'Services ID',
            teamId: 'ID del equipo (Team ID)',
            keyId: 'ID de la clave (Key ID)',
            key: 'Clave privada (.p8)',
            keyHint:
                'Pegue todo el contenido del archivo .p8. Apple solo permite descargarlo una vez; Messora lo guarda cifrado y no vuelve a mostrarlo.',
            returnUrl: 'Return URL',
            returnUrlHint:
                'Regístrela en el Services ID, con {domain} como dominio.',
            notificationUrl: 'Dirección de notificaciones',
            notificationHint:
                'Regístrela en el App ID principal (Server-to-Server Notification Endpoint). Apple avisa ahí cuando una persona pone fin a la conexión.',
            bundleId: 'Bundle ID de iOS',
            bundleHint:
                'Sin él, la app de iOS no ofrece el inicio de sesión con Apple ni, por las normas de la App Store, el de Google.',
            test: 'Probar la clave',
            notSigned:
                'La clave guardada no puede firmar. Vuelva a pegar el archivo .p8.',
            removeKey: 'Quitar la clave',
            check: {
                accepted: 'Apple acepta la clave para {id}.',
                refused:
                    'Apple rechaza la clave para {id}. Compruebe los identificadores y que la clave esté habilitada para «Sign in with Apple» y esta app.',
                unknown:
                    'Apple no ha respondido para {id}. Vuelva a intentarlo más tarde.',
            },
        },
        accountTitle: 'Mi cuenta',
        accountDescription:
            'Sus datos, el aspecto del panel y cómo inicia sesión aquí.',
        accountProfile: 'Mis datos',
        accountName: 'Nombre',
        accountEmail: 'Correo',
        accountMfa: 'Verificación en dos pasos',
        accountSessionEnds: 'Esta sesión termina',
        accountAppearance: 'Idioma y apariencia',
        accountAppearanceHint: 'Se aplica al elegirlo, solo en este navegador.',
    },
};
export default signin;
