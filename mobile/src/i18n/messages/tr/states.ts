import type { Messages } from '../en';

const states: Messages['states'] = {
    errorTitle: 'Bir sorun oluştu',
    errorBody: 'Bağlantınızı kontrol edip tekrar deneyin.',
    emptyTitle: 'Henüz bir şey yok',
    placeholderTitle: '{module} yolda',
    placeholderBody:
        'Messora’nın bu bölümü yakında uygulamaya geliyor. O zamana kadar web panelinden kullanabilirsiniz.',
    noAccess:
        'Rolünüz Messora’nın bu bölümünü içermiyor. Bir çalışma alanı yöneticisine danışın.',
    selectItem: 'Ayrıntılarını görmek için bir öğe seçin.',
    crashTitle: 'Bu ekran çalışmayı durdurdu',
    crashBody:
        'Uygulamanın geri kalanı sorunsuz. Ekranı yeniden açmayı deneyin.',
    loadMore: 'Daha fazlası yükleniyor…',
    endOfList: 'Hepsi bu kadar.',
};
export default states;
