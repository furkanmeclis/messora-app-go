import type { Messages } from '../en';

const editor: Messages['editor'] = {
    placeholder: 'Buraya yazın. Başlık, liste, tablo için / yazın…',
    hint: 'Blok eklemek için / yazın. Markdown kısayolları çalışır: # başlık, - liste, **kalın**.',
    loading: 'Düzenleyici yükleniyor…',
    counter: '{count} / {max}',
    tooLong: 'Metin çok uzun: en fazla {max} karakter.',
    mode: {
        label: 'Düzenleme biçimi',
        visual: 'Düzenleyici',
        source: 'Markdown metni',
        long: 'Metin uzun olduğu için düz metin olarak düzenlenir.',
    },
    toolbar: {
        label: 'Metin biçimlendirme',
        focusHint:
            'Tab tuşu düzenleyiciden çıkar. Listedeyken önce Escape tuşuna basın. Alt+F10 biçimlendirme araç çubuğunu açar.',
        bold: 'Kalın',
        italic: 'İtalik',
        strikethrough: 'Üstü çizili',
        code: 'Satır içi kod',
        link: 'Bağlantı',
    },
    link: {
        title: 'Bağlantı',
        url: 'Adres',
        placeholder: 'https://… veya mailto:…',
        apply: 'Uygula',
        remove: 'Bağlantıyı kaldır',
        invalid:
            'http://, https:// ya da mailto: ile başlayan bir adres girin.',
    },
    image: {
        title: 'Görsel',
        url: 'Görsel adresi',
        placeholder: 'https://…/logo.png',
        alt: 'Alternatif metin',
        altPlaceholder: 'Görselde ne var',
        insert: 'Ekle',
        cancel: 'Vazgeç',
        invalid: 'https:// ile başlayan bir adres girin.',
        remove: 'Görseli kaldır',
    },
    slash: {
        label: 'Blok ekle',
        empty: 'Eşleşen blok yok',
    },
    blocks: {
        paragraph: 'Metin',
        h1: 'Başlık 1',
        h2: 'Başlık 2',
        h3: 'Başlık 3',
        ul: 'Madde işaretli liste',
        ol: 'Numaralı liste',
        todo: 'Yapılacaklar listesi',
        quote: 'Alıntı',
        code: 'Kod bloğu',
        table: 'Tablo',
        hr: 'Ayırıcı çizgi',
        image: 'Görsel',
    },
    table: {
        label: 'Tablo araçları',
        addRow: 'Satır ekle',
        addColumn: 'Sütun ekle',
        deleteRow: 'Satırı sil',
        deleteColumn: 'Sütunu sil',
        deleteTable: 'Tabloyu sil',
    },
    todo: {
        toggle: 'Tamamlandı olarak işaretle',
    },
};

export default editor;
