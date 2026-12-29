---
title: "Otomasyonlar: akış tuvaliyle otomatik yanıt ve takip"
seoTitle: "WhatsApp otomasyonları nasıl kurulur | Messora"
description: "Messora otomasyonlarını akış tuvalinde kurun: tetikleyiciler, adımlar, koşullar, bekleme, şablon gönderme, AI adımları, hazır otomasyonlar ve çalışma geçmişi."
category: "messaging"
order: 3
updated: 2026-12-28
howto:
  name: "Messora'da bir otomasyon nasıl kurulur"
  steps:
    - "Kenar çubuğunda Otomasyonlar'ı açıp Yeni otomasyon'a tıklayın ya da Market'ten hazır bir otomasyon kurun."
    - "Tuvaldeki tetikleyici düğümünü seçip otomasyonun ne zaman başlayacağını belirleyin."
    - "Soldaki Düğümler panelinden adımları tuvale sürükleyin ve düğümleri birbirine bağlayın."
    - "Her düğümü seçip sağdaki Özellikler panelinde alanlarını doldurun."
    - "Otomasyona bir ad verip Otomasyonu oluştur ya da Değişiklikleri kaydet ile kaydedin."
    - "Hiçbir şey göndermeden ne yapacağını adım adım görmek için Dene'ye tıklayın."
    - "Hazır olduğunuzda Etkin anahtarını açın ve sonuçları Çalışma geçmişi'nden izleyin."
faq:
  - q: "Yeni oluşturduğum otomasyon neden çalışmıyor?"
    a: "Otomasyonlar kapalı olarak oluşturulur. Özellikler panelinde ya da listede Etkin anahtarını açmanız gerekir. Hazır bir otomasyonda Kurulum gerekli işaretli adımlar doldurulmadan otomasyon açılamaz."
  - q: "Otomasyon 24 saatlik pencere kapandıktan sonra mesaj gönderebilir mi?"
    a: "Yanıtla adımı serbest metin gönderir ve yalnızca 24 saatlik müşteri hizmeti penceresi açıkken çalışır; pencere kapalıysa adım atlanır. Pencere dışında onaylı bir şablon göndermek için Şablon gönder adımını kullanın."
  - q: "İki otomasyon birbirini tetikleyip döngüye girebilir mi?"
    a: "Hayır. Bir otomasyonun yaptığı hiçbir şey (gönderdiği mesajlar, eklediği etiketler, kapattığı görüşmeler) başka bir otomasyonu başlatmaz. Ayrıca aynı olay için bir otomasyon yalnızca bir kez çalışır."
---

Otomasyonlar, bir şey olduğunda sizin yerinize harekete geçer: gelen bir mesaja yanıt verir, kişiyi etiketler, bir süre bekleyip takip eder ya da görüşmeyi ekibinize devreder. Her otomasyon tek bir **tetikleyici** ve ardından gelen **adımlardan** oluşur ve n8n benzeri bir akış tuvalinde düzenlenir.

## Otomasyonlar sayfası

Kenar çubuğundan **Otomasyonlar** sayfasını açın. Listede her otomasyonun adı, tetikleyicisi, **Etkin** anahtarı, çalışma sayısı ve son çalışma zamanı görünür. **Yeni otomasyon** boş bir tuvalle başlar. Denenmiş bir akışla başlamak isterseniz Market'teki hazır otomasyonlardan birini kurun (aşağıda).

> **Not:** Otomasyonları görmek ve düzenlemek rolünüzün izinlerine bağlıdır. Yalnızca görüntüleme izniniz varsa editörde "Bu otomasyonu görüntüleyebilirsiniz ancak değiştiremezsiniz." uyarısını görürsünüz. Ayrıntılar için [Roller ve izinler](/help/roles-and-permissions).

## Akış tuvali

{{shot:automation-canvas|Bir otomasyonun akış tuvali: üstte tetikleyici düğümü, altında birbirine bağlı adımlar, solda düğüm paleti ve sağda özellikler paneli.}}

Tuval üç bölümden oluşur:

- **Düğümler** (sol): eklenebilecek bütün adımlar; **Mesaj**, **Kişi ve gelen kutusu**, **Akış**, **AI** ve **Entegrasyon** kategorilerine ayrılmıştır. Bir düğümü tuvale sürükleyin ya da seçili düğümün ardına eklemek için tıklayın.
- **Tuval** (orta): tetikleyici en üsttedir. İki düğümü bağlamak için bir düğümün alttaki noktasından diğerinin üstteki noktasına sürükleyin. Her düğüme yalnızca bir bağlantı gelir.
- **Özellikler** (sağ): seçili düğümün, tetikleyicinin ya da otomasyonun kendisinin (ad, açıklama, **Etkin**) ayarları.

Tuval denetimlerinde **Yakınlaştır**, **Uzaklaştır**, **Ekrana sığdır**, **Genel bakış haritası**, **Yerleşimi düzenle** (otomatik hizalama) ve **Tam ekran** bulunur. ⌘/Ctrl+Z geri alır, ⇧⌘/Ctrl+Shift+Z yineler, ⌘/Ctrl+S kaydeder, Backspace ya da Delete seçimi kaldırır. İki düğüm arasındaki bir adımı silerseniz önceki ve sonraki düğüm birbirine bağlanır. Yeni eklediğiniz bir adımın eksikleri, o alandan ya da adımdan çıktığınızda gösterilir. Eksik bir değer, bağlanmamış bir düğüm ya da çok derin bir iç içe koşul, düğümün üzerinde kırmızı çerçeve ve açıklamayla gösterilir.

## Tetikleyiciler

| Tetikleyici | Ne zaman çalışır |
|---|---|
| **Mesaj alındı** | Bir müşteri mesajı gelir; herhangi bir mesajda ya da anahtar kelime içerdiğinde, tam eşleştiğinde veya onunla başladığında |
| **Yeni kişi** | Bir kişiden ilk kez mesaj gelir |
| **Etiket eklendi** | Bir kişi ya da entegrasyon bir kişiye etiket ekler (CSV içe aktarmaları çalıştırmaz) |
| **Mesaj durumu** | Giden bir mesaj teslim edilir, okunur ya da başarısız olur |
| **Görüşme kapatıldı** | Bir görüşme kapatılır |
| **Abonelik talebi** | Müşteri bir durdurma, çıkış talebi ya da yeniden abonelik kelimesi yazar |
| **Pencere kapanıyor** | 24 saatlik pencere birazdan kapanacak ve müşterinin mesajı hâlâ cevapsız |
| **Cevap yok** | Belirli bir süre boyunca müşteri ya da ekip cevap vermedi |
| **Kampanya cevabı** | Bir müşteri bir kampanya mesajına cevap verir |
| **Tepki** | Müşteri olumlu ya da olumsuz bir tepki verir (emoji ya da kampanya tepkisi) |
| **Şablon butonu** | Müşteri, bu otomasyonun atandığı şablon butonuna, buton otomasyonları açık başlatılmış bir kampanyada basar |
| **AI devri** | AI bir görüşmeyi bir kişiye devreder |

Her tetikleyicide **Kişi başına bekleme süresi** ayarlanabilir: bu süre içinde aynı kişi için en fazla bir çalışma olur. Yalnızca bir koşula bakıp hiçbir şey yapmadan biten çalışmalar sayılmaz. Her mesaja aynı yanıtı veren yeni bir otomasyonda süre 1 saat olarak gelir; böylece müşteri yazdığı her mesajda aynı yanıtı almaz. İsterseniz değiştirebilirsiniz.

> **Önemli:** WhatsApp'ta 24 saatlik pencereyi yalnızca müşterinin mesajı yeniden açar. **Pencere kapanıyor** tetikleyicisini müşteriye gerçekten faydalı bir cevap vermek ya da ekibinizi uyarmak için kullanın; pencereyi "açık tutmak" için anlamsız mesaj göndermeyin.

## Adımlar

Sık kullanılan adımlar:

- **Yanıtla**: serbest metin mesajı; yalnızca 24 saatlik pencere içinde gönderilir.
- **Şablon gönder**: onaylı bir şablon mesajı ve değişkenleri. Görsel, video ya da belge içeren şablonlarda şablonun kendi dosyası seçili gelir; [medya kütüphanesinden](/help/media-library) başka bir dosya seçebilirsiniz. Şablonlar için bkz. [Mesaj şablonları](/help/message-templates). Pazarlama şablonu yalnızca izin veren kişilere gider; diğerlerinde adım atlanır. **İzni bilinmeyenlere de gönder** seçeneği, şirket ayarlarınız izin veriyorsa izni bilinmeyen kişileri de dahil eder. Reddeden kişilere hiçbir zaman gönderilmez.
- **Etiket ekle**, **Etiketi kaldır**, **Gruba ekle**, **Alanı ayarla**: kişi bilgilerini günceller.
- **Görüşmeyi ata**, **Görüşmeyi kapat**, **Bir kişiye devret**, **İç not**: gelen kutusunda iş akışı. İç not müşteriye asla gönderilmez.
- **Bekle**: çalışmayı 1 saniye ile 30 gün arasında duraklatır. Beklemeler sunucu yeniden başlasa da kaldığı yerden devam eder.
- **Koşul**: akışı ikiye ayırır. **Evet** ve **Hayır** yollarından biri çalışır; **Sonra** çıkışına bağlı adımlar her iki durumda da ardından çalışır. Koşul; mesaj metni, mesajın çalışma saatleri dışında gelip gelmediği, kişi alanları, etiketler, pencerenin açık olup olmadığı gibi alanlara bakabilir.
- **Otomasyonları sustur**: kişi için belirli bir süre hiçbir otomasyon başlamaz.
- **HTTP isteği** ve **E-posta gönder**: dış sistemlere bildirim (e-posta için SMTP yapılandırılmış olmalıdır).

Metin alanlarındaki **Ekle** menüsü, metne eklenebilecek bilgileri adlarıyla listeler: müşterinin adı, telefon numarası, müşterinin mesajı gibi. Seçtiğiniz bilgi metne `{{name}}` ya da `{{message}}` gibi bir yer tutucu olarak yazılır ve gönderirken doldurulur.

Uygulanamayan bir adım (pencere kapalı, kişi abonelikten çıkmış, şablon değişkeni boş) **Atlandı** olarak kaydedilir ve çalışma devam eder. Hata veren bir adım çalışmayı **Başarısız** olarak durdurur.

### AI adımları

**AI** kategorisindeki adımlar yapay zekâyı akışa katar: **AI: mesaj yaz**, **AI: mesajı analiz et**, **AI: niyet tespit et** (ardından bir **Koşul** ile dallanabilirsiniz), **AI: bilgi topla**, **AI: segment belirle**, **AI: otomatik cevap**, **AI: temsilciye yönlendir** ve **AI: müşteri profili oluştur**. Ayrıca **AI’a devret** görüşmeyi numaranın AI profiline verir.

AI adımları için çalışma alanında yapay zekânın açık olması gerekir; kapalıyken tuval bu düğümleri uyarıyla işaretler. AI adımları AI kredisi harcar. Ayrıntılar için [AI ajanları](/help/ai-agents).

## Hazır otomasyonlar ve sektör önerileri

Hazır otomasyonlar, **Market**'te **Hazır otomasyonlar** kategorisindeki ücretsiz içerik paketleridir: yeni müşteri karşılama, çalışma saatleri dışında yanıt, abonelikten çıkma talebi, temsilciye devir, 24 saatlik pencere hatırlatması, cevapsız müşteriyi takip, kampanya sonrası takip, olumlu ve olumsuz müşteri dönüşü ve dahası. Kenar çubuğundan **Market**'i açın ve bu kategoriyi seçin. Birini açın, neler eklediğine bakın ve gizlilik beyanını onaylayarak istediğiniz dilde kurun (sahip ve yöneticiler). Otomasyon kapalı başlar ve tamamen düzenlenebilir. Bazı akışlarda sizin seçmeniz gereken değerler (örneğin hangi şablon) vardır; bu düğümler **Kurulum gerekli** olarak işaretlenir ve doldurulana kadar otomasyon açılamaz. Yapay zekâyla yanıt veren ya da bilgi okuyanlar için AI ajanları eklentisinin kurulu ve etkin olması gerekir.

Kurulum sihirbazında ya da genel bakış sayfasındaki **Sektörünüz için öneriler** kartında sektörünüzü seçtiyseniz, **Önerilen otomasyonlar** sektörünüze uyan hazır otomasyonları listeler; her biri Market sayfasını açar.

## Açma, kapatma ve kaydetme

Yeni bir otomasyon **Otomasyonu oluştur** ile, var olan bir otomasyon **Değişiklikleri kaydet** ile kaydedilir. Otomasyonu çalıştırmak için **Etkin** anahtarını açın; kapalı otomasyonlar hiç başlamaz. Aynı anda etkin olabilecek otomasyon sayısı planınıza bağlıdır ([Fiyatlandırma](/pricing)).

> **İpucu:** Tetikleyiciyi ya da adımları değiştirip kaydetmek, o otomasyonun süren çalışmalarını iptal eder. Yalnızca düğümlerin yerini değiştirmek çalışmaları etkilemez.

## Otomasyonu deneme

Otomasyonun yayına girmeden önce ne yapacağını görmek için tuvalin üstündeki **Dene**'ye tıklayın. Deneme, kaydedilmiş olsun olmasın, tuvaldeki akışı kullanır.

1. **Örnek veri**'yi (uydurma bir ad, etiketler ve izin durumu) ya da listenizden **Bir kişi**'yi seçin.
2. Tetikleyici bir mesajsa müşterinin yazdığını girin. Boş bırakırsanız otomasyonu başlatan bir mesaj varsayılır.
3. **Dene**'ye tıklayın.

İzlenen yol tuvalde numaralanır ve her adım sonucuyla listelenir: koşulun hangi yola gittiği, hangi mesajın gönderileceği ve bir adımın neden atlanacağı. Beklemeler geçilir. **Mesaj gönderilmez, kişilerde değişiklik yapılmaz, dış adresler çağrılmaz ve AI kredisi harcanmaz.**

Dışarıya bağlı adımlar (AI, HTTP isteği, e-posta) **Yapılmadı** olarak görünür; bunların yanıtına bağlı sonuçlar kesin değil diye işaretlenir. Bu adımlardan birini altındaki düğmeyle gerçekten çalıştırabilir ya da bir mesajı seçtiğiniz kişiye gerçekten gönderebilirsiniz. Önce ne olacağını söyleyen bir onay penceresi açılır.

## Çalışma geçmişi

Editördeki **Çalışma geçmişi** bağlantısı otomasyonun bütün çalışmalarını listeler: durum (**Sırada**, **Çalışıyor**, **Bekliyor**, **Tamamlandı**, **Başarısız**, **İptal edildi**), kişi, başlangıç ve bitiş zamanı, hata. **Ayrıntılar** her adımın sonucunu gösterir. Mesaj gönderen adımlarda mesajın şu anki durumu yazar: **Gönderiliyor**, **Gönderildi**, **İletildi**, **Okundu** ya da nedeniyle birlikte **Ulaşmadı**. Bir mesajı ulaşmayan çalışma listede **Mesaj müşteriye ulaşmadı** diye işaretlenir. **Tuvalde göster** ise çalışmanın izlediği yolu tuval üzerinde numaralandırır; ulaşılmayan adımlar soluk görünür, başarısız olunan ya da beklenen adım işaretlenir. Başarısız çalışmalar, açık bildirimleriniz varsa [bildirim merkezine](/help/notifications) de düşer.
