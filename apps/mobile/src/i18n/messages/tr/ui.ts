import type { Messages } from '../en';

/** Texts of the shared parts in src/ui: fields, dates, Markdown. */
const ui: Messages['ui'] = {
    fix: 'Göster',
    fieldInvalid: 'Lütfen bu alanı kontrol edin.',
    date: {
        choose: 'Tarih ve saat seçin',
        date: 'Tarih',
        time: 'Saat',
        hour: 'Saat',
        minute: 'Dakika',
        minuteDown: 'Bir dakika geri',
        minuteUp: 'Bir dakika ileri',
        prevMonth: 'Önceki ay',
        nextMonth: 'Sonraki ay',
        zone: 'Saat dilimi: {zone}',
        deviceZone: 'Bu telefonda: {time}, {zone}',
        past: 'Bu saat geçti. Lütfen daha ileri bir saat seçin.',
        remove: 'Tarihi kaldır',
    },
    md: {
        toolbar: 'Biçimlendirme',
        bold: 'Kalın',
        italic: 'İtalik',
        bullet: 'Madde işaretli liste',
        numbered: 'Numaralı liste',
        link: 'Bağlantı',
        code: 'Kod',
        quote: 'Alıntı',
        preview: 'Önizleme',
        write: 'Düzenle',
        nothing: 'Önizlenecek bir şey yok.',
        heading: 'Başlık',
        empty: 'Henüz bir şey yazılmadı.',
        open: 'Düzenleyiciyi aç',
    },
    step: 'Adım {index} / {count}',
    leaveTitle: 'Bitirmeden çıkılsın mı?',
    leaveBody: 'Girdiğiniz ve kaydetmediğiniz bilgiler kaybolur.',
    leave: 'Çık',
    stay: 'Kal',
};
export default ui;
