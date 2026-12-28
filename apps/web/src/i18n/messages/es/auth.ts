import type { Messages } from '../en';

const auth: Messages['auth'] = {
    brokenLink:
        'El enlace está incompleto o dañado. Abra el enlace completo desde el correo electrónico.',
    email: 'Correo electrónico',
    password: 'Contraseña',
    newPassword: 'Nueva contraseña',
    yourName: 'Su nombre',
    passwordHint:
        'Al menos 12 caracteres. Evite contraseñas comunes y su dirección de correo electrónico.',
    shell: {
        tagline: 'Conversar es el camino más corto para vender.',
        intro: 'Ventas, soporte y campañas en WhatsApp, en un solo panel. La IA trabaja junto a su equipo y le pasa la conversación cuando no está segura.',
        chatCustomer: 'Hola, ¿tienen las botas negras en la talla 42?',
        chatReply: '¡Sí! Si lo pide hoy, se envía mañana. ¿Le mando el enlace?',
        aiChip: 'Respondió la IA · 2 s',
        conversation: 'Ejemplo de conversación de WhatsApp',
        value1: 'Todos los chats, campañas y contactos en un solo lugar',
        value2: 'IA que responde y transfiere cuando no está segura',
        value3: 'Campañas que respetan el consentimiento con la Cloud API de WhatsApp',
        privacy: 'Privacidad',
        terms: 'Condiciones',
        language: 'Idioma',
        legal: 'Legal',
        home: 'Inicio de Messora',
    },
    passwordField: {
        show: 'Mostrar contraseña',
        hide: 'Ocultar contraseña',
        capsLock: 'Bloq Mayús está activado.',
        strength: 'Seguridad: {label}',
        weak: 'débil',
        fair: 'aceptable',
        good: 'buena',
        strong: 'fuerte',
        tooShort: 'Falta {count} carácter|Faltan {count} caracteres',
        tipWeak:
            'Hágala más larga: una frase corta es fácil de recordar y difícil de adivinar.',
        tipPersonal:
            'Contiene su nombre, correo o empresa, fáciles de adivinar. Añada otras palabras.',
        tipCommon: 'Contiene una palabra muy común. Añada otras palabras.',
        tipFair:
            'Casi: unas cuantas palabras o símbolos más la hacen mucho más difícil de adivinar.',
        tipGood: 'Bien. Más larga es aún mejor.',
        tipStrong: 'Contraseña excelente.',
    },
    offline:
        'Sin conexión, no se envió nada. Compruebe su internet e inténtelo de nuevo.',
    validation: {
        required: 'Rellene este campo.',
        email: 'Introduzca una dirección de correo electrónico válida, como nombre@empresa.com.',
        passwordMin: 'Use al menos 12 caracteres.',
        terms: 'Acepte las condiciones para continuar.',
        code: 'Introduzca el código de 6 dígitos.',
        summary:
            'Revise {count} campo antes de continuar:|Revise {count} campos antes de continuar:',
    },
    slug: {
        required: 'Elija una dirección para su panel.',
        too_short: 'Use al menos 3 caracteres.',
        too_long: 'Use como máximo 30 caracteres.',
        invalid_chars: 'Use solo letras minúsculas, números y guiones.',
        edge_hyphen: 'La dirección no puede empezar ni terminar con un guion.',
        double_hyphen: 'Use solo guiones simples.',
        reserved: 'Esta dirección está reservada. Pruebe con otra.',
        taken: 'Esta dirección ya está en uso.',
        available: 'Disponible.',
        checking: 'Comprobando…',
    },
    login: {
        title: 'Iniciar sesión',
        titleTenant: 'Iniciar sesión en {name}',
        description: 'Le damos de nuevo la bienvenida a Messora.',
        descriptionTenant:
            'Le damos de nuevo la bienvenida. Inicie sesión con su correo electrónico de trabajo.',
        submit: 'Iniciar sesión',
        forgot: '¿Ha olvidado su contraseña?',
        remember: 'Mantener la sesión iniciada',
        passwordChanged:
            'Su contraseña se ha cambiado. Inicie sesión con la nueva.',
        accountDeleted:
            'La eliminación de su cuenta está programada y se cerró su sesión en todas partes. Vuelva a iniciar sesión antes de la fecha del correo para cancelarla.',
        expired:
            'El intento de inicio de sesión ha caducado. Vuelva a iniciar sesión.',
        joined: 'Se ha unido al espacio de trabajo. Inicie sesión para continuar.',
        verified:
            'Su dirección de correo electrónico está verificada. Ya puede iniciar sesión.',
        noAccount: '¿Es nuevo en Messora?',
        signup: 'Crear una cuenta',
        notVerifiedTitle: 'Confirme primero su dirección de correo electrónico',
        notVerifiedBody:
            'Abra el enlace que le enviamos al registrarse o solicite uno nuevo.',
        resetRequiredTitle: 'Elija una nueva contraseña',
        resetRequiredBody:
            'Por su seguridad, se necesita una nueva contraseña. Le hemos enviado un enlace para restablecerla; también puede solicitar uno ahora.',
        resetRequiredLink: 'Restablecer mi contraseña',
    },
    verify: {
        title: 'Autenticación en dos pasos',
        description:
            'Introduzca el código de 6 dígitos de su app de autenticación.',
        recoveryDescription:
            'Introduzca uno de los códigos de recuperación que guardó al activar la autenticación en dos pasos.',
        recoveryCode: 'Código de recuperación',
        authenticatorCode: 'Código de autenticación',
        digit: 'Dígito {n} de {total}',
        submit: 'Verificar',
        useApp: 'Usar la app de autenticación',
        useRecovery: 'Usar un código de recuperación',
        backToSignIn: 'Iniciar sesión con otra cuenta',
    },
    emailCode: {
        title: 'Revise su correo',
        sentTo: 'Este dispositivo es nuevo para su cuenta. Hemos enviado un código de 6 dígitos a {email}; es válido durante 10 minutos.',
        spam: '¿No ha llegado? Mire en la carpeta de correo no deseado.',
        notSentTitle: 'No se ha podido enviar el código',
        notSent:
            'Ahora mismo no podemos enviar correos. Vuelva a enviarlo o regrese e inicie sesión de otra forma.',
        label: 'Código del correo',
        submit: 'Iniciar sesión',
        resend: 'Enviar el código de nuevo',
        resendIn: 'Enviar de nuevo en {seconds} s',
        resent: 'Hemos enviado un código nuevo. El anterior ya no sirve.',
        back: 'Iniciar sesión de otra forma',
    },
    signup: {
        metaTitle: 'Crear una cuenta',
        title: 'Empiece con Messora',
        description:
            '14 días gratis, sin tarjeta. Su panel estará listo en un minuto.',
        name: 'Nombre completo',
        email: 'Correo electrónico de trabajo',
        emailHint: 'Le enviaremos aquí un enlace de verificación.',
        password: 'Contraseña',
        company: 'Nombre de la empresa',
        companyPlaceholder: 'p. ej. Easy Trade',
        terms: 'Acepto las {terms} y el {privacy}.',
        termsField: 'Condiciones del servicio',
        termsLink: 'condiciones del servicio',
        privacyLink: 'aviso de privacidad',
        country: 'País de la empresa',
        countryPlaceholder: 'Elija un país',
        countryHint: 'Determina la moneda y el impuesto de sus facturas.',
        countryBillingTry: 'Facturación en liras turcas, más IVA.',
        countryBillingUsd: 'Facturación en dólares estadounidenses.',
        kvkkLink: 'Aviso KVKK (datos personales en Turquía)',
        submit: 'Crear cuenta',
        haveAccount: '¿Ya tiene una cuenta?',
        signin: 'Iniciar sesión',
        soonTitle: 'El registro está cerrado en este momento',
        soonBody:
            'Por ahora no se pueden crear nuevos espacios de trabajo. Escríbanos y le configuraremos el suyo.',
        soonContact: 'Contacto',
        soonBack: 'Volver a iniciar sesión',
    },
    verifyEmail: {
        sentMetaTitle: 'Revise su correo electrónico',
        sentTitle: 'Revise su correo electrónico',
        sentBody:
            'Hemos enviado un enlace de verificación a {email}. Ábralo para activar su cuenta.',
        sentBodyGeneric:
            'Le hemos enviado un enlace de verificación. Ábralo para activar su cuenta.',
        sentHint:
            'Puede tardar un minuto. Si no lo ve, mire en la carpeta de spam.',
        resend: 'Enviar el enlace de nuevo',
        resendIn: 'Reenviar en {seconds} s',
        resent: 'Hemos enviado un nuevo enlace.',
        emailLabel: 'Dirección de correo electrónico',
        wrongEmail: '¿Dirección incorrecta? Regístrese de nuevo',
        metaTitle: 'Verificar correo electrónico',
        successTitle: 'Su correo electrónico está verificado',
        successBody:
            'Su panel de {workspace} está listo. Inicie sesión para continuar.',
        successBodyGeneric:
            'Su cuenta está lista. Inicie sesión para continuar.',
        continue: 'Continuar al inicio de sesión',
        expiredTitle: 'Este enlace ha caducado',
        expiredBody:
            'Los enlaces de verificación funcionan durante 24 horas. Solicite uno nuevo a continuación.',
        invalidTitle: 'Este enlace no funciona',
        invalidBody:
            'Puede que ya se haya usado o que se haya copiado incompleto. Solicite uno nuevo a continuación.',
        alreadyTitle: 'Ya verificado',
        alreadyBody: 'Esta dirección ya está verificada. Puede iniciar sesión.',
    },
    invite: {
        code: 'Código (aplicación de autenticación o código de recuperación)',
        metaTitle: 'Aceptar invitación',
        title: 'Únase a Messora',
        titleWorkspace: 'Únase a {workspace}',
        invitedAs: 'Le han invitado como {role}.',
        invitedBy: '{name} le ha invitado',
        workspace: 'Espacio de trabajo',
        role: 'Rol',
        expires: 'Caduca',
        accept: 'Acepte su invitación.',
        incomplete: 'Este enlace de invitación está incompleto.',
        invalidTitle: 'Esta invitación no funciona',
        askAdmin: 'Pida una nueva invitación a un administrador.',
        submit: 'Unirse',
        existingAccount:
            'Ya tiene una cuenta de Messora. Introduzca su contraseña para unirse a este espacio de trabajo.',
        submitExisting: 'Iniciar sesión y unirse',
    },
    forgot: {
        metaTitle: 'Restablecer contraseña',
        title: 'Restablecer su contraseña',
        description:
            'Le enviaremos por correo electrónico un enlace para elegir una nueva contraseña.',
        submit: 'Enviar enlace',
        noEmail:
            'El correo electrónico no está configurado en esta instalación. Pida a un propietario o administrador que restablezca su acceso.',
        backToSignIn: 'Volver a iniciar sesión',
        sent: 'Si existe una cuenta con esta dirección, le hemos enviado un enlace para restablecer la contraseña. Revise su bandeja de entrada.',
        sentTitle: 'Revise su bandeja de entrada',
        sentBody:
            'Si existe una cuenta para {email}, le llegará un enlace para restablecer la contraseña. Funciona durante 30 minutos.',
        tryAgain: 'Usar otra dirección',
    },
    reset: {
        title: 'Elija una nueva contraseña',
        description: 'Se cerrará su sesión en todos los dispositivos.',
        submit: 'Establecer nueva contraseña',
        expiredTitle: 'Este enlace para restablecer ha caducado',
        expiredBody:
            'Los enlaces para restablecer funcionan durante una hora y una sola vez. Solicite uno nuevo y use el correo más reciente.',
        requestNew: 'Solicitar un nuevo enlace',
    },
    workspace: {
        metaTitle: 'Elegir un espacio de trabajo',
        title: 'Elija un espacio de trabajo',
        description:
            'Es miembro de más de un espacio de trabajo. ¿A cuál quiere ir?',
        current: 'Actual',
        open: 'Abrir {name}',
        role: 'Rol: {role}',
        unavailableTitle: 'Un espacio de trabajo',
        unavailableBody:
            'Es miembro de un espacio de trabajo. Continúe a su panel.',
        continue: 'Continuar al panel',
        signOut: 'Cerrar sesión',
    },
    suspended: {
        title: 'Este espacio de trabajo está suspendido',
        body: 'No es posible iniciar sesión en este momento. Póngase en contacto con el soporte de Messora o con el propietario del espacio de trabajo.',
    },
    confirmEmail: {
        metaTitle: 'Confirme su nueva dirección',
        title: 'Confirme su nueva dirección de correo electrónico',
        submit: 'Confirmar dirección',
        successTitle: 'Su dirección de correo electrónico se ha cambiado',
        successBody: 'Vuelva a iniciar sesión con la nueva dirección.',
        invalidTitle: 'Este enlace no funciona',
        invalidBody:
            'Puede que haya caducado o que ya se haya usado. Vuelva a solicitar el cambio desde su perfil.',
        continue: 'Continuar al inicio de sesión',
    },
};
export default auth;
