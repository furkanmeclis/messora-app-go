import type { Messages } from '../en';

const params: Messages['params'] = {
    fields: {
        name: 'Nombre completo',
        first_name: 'Nombre',
        phone: 'Teléfono',
        email: 'Correo electrónico',
        var1: 'Variable 1',
        var2: 'Variable 2',
        var3: 'Variable 3',
        var4: 'Variable 4',
        var5: 'Variable 5',
    },
    modes: {
        field: 'Campo del contacto',
        text: 'Texto fijo',
    },
    chooseField: 'Elegir un campo',
    searchField: 'Buscar campos',
    noField: 'No existe ese campo',
    example: 'Ejemplo: {value}',
    fallback: 'Si está vacío',
    fallbackHint:
        'Los contactos sin {field} se omiten a menos que indique un valor.',
    coupon: 'Copiar código',
    expiration: 'La oferta termina',
    otp: 'Código de un solo uso',
    card: 'Tarjeta {n}',
    location: {
        title: 'Ubicación del encabezado',
        latitude: 'Latitud',
        longitude: 'Longitud',
        name: 'Nombre del lugar',
        address: 'Dirección',
        hint: 'Grados decimales, p. ej., 41.0082 y 28.9784.',
    },
    groups: {
        contact: 'Contacto',
        custom: 'Campos personalizados',
        variables: 'Variables del contacto',
    },
    valuesOf: 'Con los valores de {name}',
    emptyField: 'Vacío',
    emptyFor: 'Vacío para {name}',
    textLabel: 'Texto para todos',
    textHint: 'Todos los contactos reciben exactamente este texto.',
    fallbackExample: 'p. ej., estimado cliente',
    skipped: 'Se omitiría a {name}: el campo está vacío.',
    places: {
        header: 'Encabezado',
        body: 'Texto del mensaje',
    },
    buttonOf: 'Enlace del botón «{text}»',
    nth: 'variable {index} de {count}',
    file: 'Archivo en la parte superior del mensaje',
    fileHint:
        'De su biblioteca o del teléfono. Todos reciben el mismo archivo.',
    pickFile: {
        image: 'Elegir una foto',
        video: 'Elegir un vídeo',
        document: 'Elegir un documento',
    },
    changeFile: 'Toque para cambiar',
    offer: {
        title: 'Oferta',
    },
    expirationHint: 'WhatsApp muestra la cuenta atrás hasta esta hora.',
};
export default params;
