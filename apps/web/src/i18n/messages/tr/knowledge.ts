import type { Messages } from '../en';

const knowledge: Messages['knowledge'] = {
    title: 'AI bilgi bankası',
    description:
        'Yapay zekânızın bilmesi gereken web siteleri, dosyalar ve yanıtlar.',
    notInstalled:
        'Bilgi bankasını kullanmak için Market’ten AI bilgi bankası eklentisini kurun.',
    soon: 'Bu sürüm içeriğinizi toplar ve okur. AI profilleriniz bir sonraki sürümle bu içerikten yanıt vermeye başlar.',
    usage: { sources: 'Kaynaklar', pages: 'Web sayfaları', text: 'Metin' },
    add: 'Kaynak ekle',
    empty: 'Henüz kaynak yok',
    emptyHint:
        'Web sitenizle veya müşterilerinizin en çok sorduğu sorularla başlayın.',
    columns: {
        name: 'Kaynak',
        status: 'Durum',
        content: 'İçerik',
        lastRead: 'Son okunma',
        page: 'Sayfa',
        question: 'Soru',
        text: 'Metin',
    },
    kinds: { website: 'Web sitesi', file: 'Dosya', faq: 'Sorular ve yanıtlar' },
    kindHints: {
        website:
            'Tek bir sayfa veya sitenin tamamı. İstediğiniz sıklıkta yeniden okunur.',
        file: 'PDF, Word (DOCX), TXT veya Markdown; en fazla 20 MB.',
        faq: 'Sorular ve tam olarak verilmesini istediğiniz yanıtlar; elle yazılır veya CSV’den aktarılır.',
    },
    statuses: {
        waiting: 'Bekliyor',
        reading: 'Okunuyor',
        ready: 'Hazır',
        failed: 'Başarısız',
    },
    counts: {
        website: '{count} sayfa',
        faq: '{count} soru',
        problems: '{count} sorunlu',
        progress: '{total} sayfanın {done} tanesi okundu',
    },
    neverRead: 'Henüz okunmadı',
    problems: {
        unreachable: 'Site yanıt vermedi.',
        timeout: 'Site çok geç yanıt verdi.',
        blocked_address: 'Bu, herkese açık bir https adresi değil.',
        robots: 'Site, otomatik okumaya izin vermiyor (robots.txt). Site sizinse orada MessoraBot’a izin verin.',
        not_found: 'Sayfa yok ya da kaldırılmış.',
        forbidden: 'Site bu sayfaya erişime izin vermiyor.',
        server_error:
            'Site kendi hatasıyla yanıt verdi. Daha sonra yeniden deneyin.',
        http_error: 'Site sayfayı vermedi.',
        not_html:
            'Bu adres bir web sayfası değil. Dosyaları dosya kaynağı olarak ekleyin.',
        too_large: 'Sayfa okunamayacak kadar büyük.',
        too_big: 'Dosya çok büyük.',
        empty: 'Okunabilir metin bulunamadı. Taranmış belgelerde ve yalnızca betiklerle oluşturulan sayfalarda metin olmaz.',
        other_site: 'Sayfa başka bir siteye yönlendiriyor.',
        not_tried:
            'Site yanıt vermeyi bıraktığı için okunmadı. Yeniden denemek için yenileyin.',
        sitemap:
            'Sitenin sayfa listesi (site haritası) yanıt vermedi; bazı sayfalar eksik olabilir.',
        type: 'Bu dosya PDF, DOCX, TXT veya MD değil.',
        broken: 'Dosya bozuk olduğu için okunamıyor.',
        password: 'Dosya parola korumalı. Parolasız hâlini yükleyin.',
        plan_pages:
            'Planınızın sayfa sınırına ulaşıldı; bazı sayfalar alınmadı.',
        plan_text: 'Planınızın metin sınırına ulaşıldı; bu metin kaydedilmedi.',
        truncated: 'Çok uzun olduğu için yalnızca başı kaydedildi.',
        name_required: 'Bir ad girin.',
        empty_file: 'Dosya boş.',
        csv_columns: 'Dosyada iki sütun olmalı: soru ve yanıt.',
        csv_type:
            'Bu, okunabilir bir CSV dosyası değil. Önce tabloyu CSV olarak kaydedin.',
        list_full:
            'Bir listede en fazla 2.000 soru olabilir. Yeni bir liste başlatın.',
        no_question: 'Soru eksik.',
        no_answer: 'Yanıt eksik.',
        question_too_long: 'Soru 500 karakterden uzun.',
        answer_too_long: 'Yanıt 8.000 karakterden uzun.',
        too_many_rows: 'Liste dolu (2.000 soru).',
        other: 'Okunamadı.',
    },
    refreshEvery: {
        never: 'Yalnızca ben yenileyince',
        daily: 'Her gün',
        weekly: 'Her hafta',
        monthly: 'Her ay',
    },
    form: {
        kind: 'Ne eklemek istersiniz?',
        url: 'Web sitesi adresi',
        scope: 'Ne okunsun',
        scopePage: 'Yalnızca bu sayfa',
        scopeSite: 'Sitenin tamamı',
        scopeSiteHint:
            'Bu adres ve altındaki sayfalar; site haritasından veya bağlantılardan bulunur.',
        pageLimit: 'En fazla sayfa',
        refreshEvery: 'Yeniden oku',
        name: 'Ad',
        nameOptional: 'Ad (isteğe bağlı)',
        nameHint: 'Yalnızca ekibiniz görür.',
        faqName: 'Örn. Kargo ve iade',
        preview: 'Önizle',
        previewing: 'Siteye bakılıyor…',
        found: '{count} sayfa okunacak',
        foundMore:
            'Sitede {found} sayfa var. Sayfa sınırınız veya planınız daha fazlasına izin vermiyor.',
        byLinks:
            'Bu sitenin site haritası yok: yalnızca bu adresten bağlantı verilen sayfalar okunur.',
        firstText: 'İlk sayfa böyle okunuyor',
        morePages: 've {count} sayfa daha',
        submit: 'Ekle ve oku',
        create: 'Listeyi oluştur',
        chooseFile: 'Önce bir dosya seçin.',
        rights: 'Yalnızca kullanma hakkınız olan ve müşterilerin görebileceği içeriği ekleyin; kişisel veri, parola veya şirket içi belge eklemeyin.',
    },
    created: 'Kaynak eklendi.',
    saved: 'Kaydedildi.',
    deleted: 'Kaynak silindi.',
    refresh: 'Şimdi yenile',
    refreshing: 'Kaynak yeniden okunuyor.',
    edit: 'Düzenle',
    delete: 'Sil',
    deleteTitle: '“{name}” silinsin mi?',
    deleteBody:
        'Bu kaynaktan okunan her şey ve saklanan dosyası silinir. Bu işlem geri alınamaz.',
    detail: {
        lastRead: 'Son okunma: {when}',
        nextRead: 'Sonraki: {when}',
        search: 'Metinlerde ara',
        all: 'Tümü',
        onlyProblems: 'Sorunlu olanlar',
        noText: 'Metin yok',
        noMatch: 'Eşleşen sonuç yok.',
        nothing: 'Henüz bir şey okunmadı.',
        oldText:
            'Son okuma başarısız oldu. Bu, {when} tarihli önceki metindir.',
        openPage: 'Sayfayı aç',
        readText: 'Messora’nın okuduğu metin',
    },
    entries: {
        add: 'Soru ekle',
        edit: 'Soruyu düzenle',
        question: 'Soru',
        questionHint: 'Müşterilerin sorduğu gibi yazın.',
        answer: 'Yanıt',
        saved: 'Soru kaydedildi.',
        deleted: 'Soru silindi.',
        deleteTitle: 'Bu soru silinsin mi?',
        empty: 'Henüz soru yok',
        emptyHint:
            'Müşterilerin en çok sorduğu soruları tek tek veya bir CSV dosyasından ekleyin.',
    },
    import: {
        button: 'CSV içe aktar',
        title: 'CSV’den soru aktar',
        hint: 'İlk sütun soru, ikincisi yanıt olsun; ya da sütunlara “soru” ve “yanıt” adını verin. Listede zaten olan sorunun yanıtı güncellenir. En fazla 2 MB ve 2.000 satır.',
        submit: 'İçe aktar',
        done: '{added} eklendi, {updated} güncellendi, {unchanged} değişmedi, {skipped} atlandı.',
        row: '{row}. satır: {problem}',
    },
};

export default knowledge;
