import type { Messages } from '../en';

const workspace: Messages['workspace'] = {
    switcher: 'Çalışma alanları',
    switchTo: '{name} alanına geç',
    current: 'Geçerli çalışma alanı',
    add: 'Çalışma alanı ekle',
    addTitle: 'Bir çalışma alanına bağlanın',
    addBody:
        'Şirketinizin Messora’yı açtığı adresi girin; örneğin sirketiniz.messora.tech ya da kendi alan adınız.',
    hostLabel: 'Çalışma alanı adresi',
    hostPlaceholder: 'sirketiniz.messora.tech',
    hostInvalid: 'sirketiniz.messora.tech gibi bir adres girin.',
    hostUnreachable:
        '{host} adresinde Messora yanıt vermedi. Adresi kontrol edin.',
    checking: 'Adres kontrol ediliyor…',
    added: '{name} eklendi',
    removeConfirm: '{name} bu cihazdan kaldırılsın mı?',
    removed: '{name} kaldırıldı',
    signInLater: 'Giriş, uygulamanın bir sonraki güncellemesiyle geliyor.',
};
export default workspace;
