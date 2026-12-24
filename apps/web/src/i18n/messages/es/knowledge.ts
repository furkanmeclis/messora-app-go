import type { Messages } from '../en';

const knowledge: Messages['knowledge'] = {
    title: 'Base de conocimiento de IA',
    description: 'Sitios web, archivos y respuestas que tu IA debe conocer.',
    notInstalled:
        'Instala la Base de conocimiento de IA desde el Market para usarla.',
    soon: 'Esta versión reúne y lee tu contenido. Tus perfiles de IA empezarán a responder a partir de él en la próxima versión.',
    usage: { sources: 'Fuentes', pages: 'Páginas web', text: 'Texto' },
    add: 'Añadir una fuente',
    empty: 'Aún no hay fuentes',
    emptyHint:
        'Empieza por tu sitio web o por las preguntas más frecuentes de tus clientes.',
    columns: {
        name: 'Fuente',
        status: 'Estado',
        content: 'Contenido',
        lastRead: 'Última lectura',
        page: 'Página',
        question: 'Pregunta',
        text: 'Texto',
    },
    kinds: {
        website: 'Sitio web',
        file: 'Archivo',
        faq: 'Preguntas y respuestas',
    },
    kindHints: {
        website:
            'Una página o todo un sitio. Se vuelve a leer con la frecuencia que quieras.',
        file: 'PDF, Word (DOCX), TXT o Markdown, hasta 20 MB.',
        faq: 'Preguntas con las respuestas exactas que quieres dar, escritas o importadas de un CSV.',
    },
    statuses: {
        waiting: 'En espera',
        reading: 'Leyendo',
        ready: 'Lista',
        failed: 'Con error',
    },
    counts: {
        website: '{count} página|{count} páginas',
        faq: '{count} pregunta|{count} preguntas',
        problems: '{count} con un problema|{count} con un problema',
        progress: '{done} de {total} páginas leídas',
    },
    neverRead: 'Todavía no',
    problems: {
        unreachable: 'El sitio no respondió.',
        timeout: 'El sitio tardó demasiado en responder.',
        blocked_address: 'No es una dirección https pública.',
        robots: 'El sitio no permite la lectura automática (robots.txt). Si es tuyo, permite el acceso a MessoraBot.',
        not_found: 'La página no existe o ya no existe.',
        forbidden: 'El sitio deniega el acceso a esta página.',
        server_error: 'El sitio devolvió un error. Inténtalo más tarde.',
        http_error: 'El sitio no entregó la página.',
        not_html:
            'Esta dirección no es una página web. Añade los archivos como fuente de tipo archivo.',
        too_large: 'La página es demasiado grande.',
        too_big: 'El archivo es demasiado grande.',
        empty: 'No se encontró texto legible. Los documentos escaneados y las páginas creadas solo con scripts no lo tienen.',
        other_site: 'La página lleva a otro sitio.',
        not_tried:
            'No se leyó porque el sitio dejó de responder. Actualiza para volver a intentarlo.',
        sitemap:
            'La lista de páginas del sitio (sitemap) no respondió; pueden faltar páginas.',
        type: 'No es un archivo PDF, DOCX, TXT ni MD.',
        broken: 'El archivo está dañado y no se puede leer.',
        password: 'El archivo está protegido con contraseña. Súbelo sin ella.',
        plan_pages:
            'Se alcanzó el límite de páginas de tu plan; algunas quedaron fuera.',
        plan_text:
            'Se alcanzó el límite de texto de tu plan; este texto no se guardó.',
        truncated: 'Muy largo: solo se guardó el principio.',
        name_required: 'El nombre es obligatorio.',
        empty_file: 'El archivo está vacío.',
        csv_columns:
            'El archivo necesita dos columnas: la pregunta y la respuesta.',
        csv_type:
            'No es un archivo CSV legible. Guarda primero la hoja como CSV.',
        list_full:
            'Una lista admite como máximo 2.000 preguntas. Empieza otra.',
        no_question: 'Falta la pregunta.',
        no_answer: 'Falta la respuesta.',
        question_too_long: 'La pregunta supera los 500 caracteres.',
        answer_too_long: 'La respuesta supera los 8.000 caracteres.',
        too_many_rows: 'La lista está llena (2.000 preguntas).',
        other: 'No se pudo leer.',
    },
    refreshEvery: {
        never: 'Solo cuando yo lo actualice',
        daily: 'Cada día',
        weekly: 'Cada semana',
        monthly: 'Cada mes',
    },
    form: {
        kind: '¿Qué quieres añadir?',
        url: 'Dirección del sitio',
        scope: 'Qué leer',
        scopePage: 'Solo esta página',
        scopeSite: 'Todo el sitio',
        scopeSiteHint:
            'Las páginas de esta dirección y las que cuelgan de ella, halladas por el sitemap o los enlaces.',
        pageLimit: 'Páginas como máximo',
        refreshEvery: 'Volver a leer',
        name: 'Nombre',
        nameOptional: 'Nombre (opcional)',
        nameHint: 'Solo lo ve tu equipo.',
        faqName: 'p. ej. Envíos y devoluciones',
        preview: 'Vista previa',
        previewing: 'Consultando el sitio…',
        found: 'Se leerá {count} página|Se leerán {count} páginas',
        foundMore:
            'El sitio tiene {found} páginas. Tu límite de páginas o tu plan no permite más.',
        byLinks:
            'Este sitio no tiene sitemap: solo se leen las páginas enlazadas desde esta dirección.',
        firstText: 'Así se lee la primera página',
        morePages: 'y {count} más|y {count} más',
        submit: 'Añadir y leer',
        create: 'Crear la lista',
        chooseFile: 'Elige primero un archivo.',
        rights: 'Añade solo contenido que puedas usar y que los clientes puedan ver: nada de datos personales, contraseñas ni documentos internos.',
    },
    created: 'Fuente añadida.',
    saved: 'Guardado.',
    deleted: 'Fuente eliminada.',
    refresh: 'Actualizar ahora',
    refreshing: 'La fuente se está leyendo de nuevo.',
    edit: 'Editar',
    delete: 'Eliminar',
    deleteTitle: '¿Eliminar «{name}»?',
    deleteBody:
        'Se eliminará todo lo leído y el archivo guardado. No se puede deshacer.',
    detail: {
        lastRead: 'Última lectura: {when}',
        nextRead: 'Próxima: {when}',
        search: 'Buscar en los textos',
        all: 'Todo',
        onlyProblems: 'Con un problema',
        noText: 'Sin texto',
        noMatch: 'Sin resultados.',
        nothing: 'Aún no se ha leído nada.',
        oldText:
            'La última lectura falló. Este es el texto anterior, del {when}.',
        openPage: 'Abrir la página',
        readText: 'El texto que leyó Messora',
    },
    entries: {
        add: 'Añadir una pregunta',
        edit: 'Editar la pregunta',
        question: 'Pregunta',
        questionHint: 'Escríbela como la harían los clientes.',
        answer: 'Respuesta',
        saved: 'Pregunta guardada.',
        deleted: 'Pregunta eliminada.',
        deleteTitle: '¿Eliminar esta pregunta?',
        empty: 'Aún no hay preguntas',
        emptyHint:
            'Añade las preguntas más frecuentes, una a una o desde un archivo CSV.',
    },
    import: {
        button: 'Importar CSV',
        title: 'Importar preguntas desde CSV',
        hint: 'Primera columna la pregunta, segunda la respuesta; o llama a las columnas «pregunta» y «respuesta». Una pregunta que ya está en la lista recibe la nueva respuesta. Como máximo 2 MB y 2.000 filas.',
        submit: 'Importar',
        done: '{added} añadidas, {updated} actualizadas, {unchanged} sin cambios, {skipped} omitidas.',
        row: 'Fila {row}: {problem}',
    },
};

export default knowledge;
