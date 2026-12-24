import type { Messages } from '../en';

const editor: Messages['editor'] = {
    placeholder: 'Escriba aquí. Pulse / para títulos, listas, tablas…',
    hint: 'Pulse / para insertar bloques. Funcionan los atajos de Markdown: # título, - lista, **negrita**.',
    loading: 'Cargando el editor…',
    counter: '{count} / {max}',
    tooLong: 'El texto es demasiado largo: como máximo {max} caracteres.',
    mode: {
        label: 'Modo de edición',
        visual: 'Editor',
        source: 'Texto Markdown',
        long: 'El texto es largo, por eso se edita como texto sin formato.',
    },
    toolbar: {
        label: 'Formato de texto',
        focusHint:
            'Tab sale del editor. En una lista, pulse antes Escape. Alt+F10 abre la barra de formato.',
        bold: 'Negrita',
        italic: 'Cursiva',
        strikethrough: 'Tachado',
        code: 'Código en línea',
        link: 'Enlace',
    },
    link: {
        title: 'Enlace',
        url: 'Dirección',
        placeholder: 'https://… o mailto:…',
        apply: 'Aplicar',
        remove: 'Quitar enlace',
        invalid: 'Use una dirección http://, https:// o mailto:.',
    },
    image: {
        title: 'Imagen',
        url: 'Dirección de la imagen',
        placeholder: 'https://…/logo.png',
        alt: 'Texto alternativo',
        altPlaceholder: 'Qué muestra la imagen',
        insert: 'Insertar',
        cancel: 'Cancelar',
        invalid: 'Use una dirección https://.',
        remove: 'Quitar imagen',
    },
    slash: {
        label: 'Insertar un bloque',
        empty: 'Ningún bloque coincide',
    },
    blocks: {
        paragraph: 'Texto',
        h1: 'Título 1',
        h2: 'Título 2',
        h3: 'Título 3',
        ul: 'Lista con viñetas',
        ol: 'Lista numerada',
        todo: 'Lista de tareas',
        quote: 'Cita',
        code: 'Bloque de código',
        table: 'Tabla',
        hr: 'Separador',
        image: 'Imagen',
    },
    table: {
        label: 'Herramientas de tabla',
        addRow: 'Añadir fila',
        addColumn: 'Añadir columna',
        deleteRow: 'Eliminar fila',
        deleteColumn: 'Eliminar columna',
        deleteTable: 'Eliminar tabla',
    },
    todo: {
        toggle: 'Marcar como hecho',
    },
};

export default editor;
