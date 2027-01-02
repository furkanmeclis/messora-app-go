---
title: "Kampanyalar: toplu WhatsApp gönderimi, zamanlama ve analiz"
seoTitle: "WhatsApp kampanyası oluşturma"
description: "Messora'da kampanya sihirbazıyla onaylı bir şablonu bir segmente, gruba ya da etikete gönderin, zamanlayın, kampanya korumasını ayarlayın ve sonuçları izleyin."
category: "messaging"
order: 2
updated: 2027-01-02
howto:
  name: "Messora'da WhatsApp kampanyası nasıl oluşturulur"
  steps:
    - "Kampanyalar sayfasında Yeni kampanya'ya tıklayın."
    - "Temel bilgiler adımında kampanyaya bir ad verin ve gönderen numarayı seçin."
    - "Şablon adımında onaylı bir şablon seçin."
    - "Değişkenler adımında her değişkeni kişi bilgisiyle ya da sabit bir metinle doldurun ve yedek değerleri belirleyin."
    - "Hedef kitle adımında bir segment, grup, etiket ya da tüm kişileri seçin."
    - "Kontrol adımında izin özetini ve ön analizi inceleyin; kendinize bir test gönderin."
    - "Hemen başlat'ı ya da Zamanla'yı seçip kampanyayı başlatın, zamanlayın veya taslak olarak kaydedin."
faq:
  - q: "Abonelikten çıkan kişilere kampanya gider mi?"
    a: "Hayır. Pazarlama iznini kapatmış, WhatsApp'ta sizi durdurmuş ya da ulaşılamayan kişiler her zaman atlanır. Kontrol adımı, kaç kişinin gönderime uygun olduğunu ve kaçının neden engellendiğini gösterir."
  - q: "Çalışan bir kampanyayı durdurabilir miyim?"
    a: "Evet. Duraklat ile yeni mesaj gönderimi durur; Meta'ya iletilmiş mesajlar yine ulaşır. Devam ettir ile kalan alıcılara gönderim sürer. İptal et ise henüz gönderilmemiş alıcıları kalıcı olarak iptal eder."
  - q: "Kampanya mesajlarının ücretini kim öder?"
    a: "Mesaj ücretlerini Meta belirler. Meta bunları doğrudan WhatsApp Business hesabınıza faturalar. Kontrol adımındaki tahmini Meta maliyeti fiyat kartına göre hesaplanır."
---

Kampanya, Meta'nın onayladığı bir şablonu kişilerinizden oluşan bir segmente, gruba ya da etikete, numaranızın izin verdiği hızda gönderir. Messora her kişiye bir kez gönderir, reddeden kişileri her zaman dışarıda bırakır ve gönderimi canlı olarak izlemenizi sağlar.

## Kampanyalar sayfası

Kenar çubuğunda **Kampanyalar**'ı açın. Liste her kampanyanın durumunu, ilerlemesini, teslim, okunma ve yanıt oranlarını ve zamanını, en son hareket görenden başlayarak gösterir; durum filtresiyle daraltabilirsiniz.

{{shot:campaigns|Kampanyalar listesinde durum, ilerleme, şablon ve zaman bilgileri.}}

| Durum | Anlamı |
|---|---|
| **Taslak** | Kaydedildi, başlatılmadı. |
| **Zamanlandı** | Seçilen tarih ve saatte başlayacak. |
| **Hazırlanıyor** | Alıcılar toplanıyor. |
| **Gönderiliyor** | Gönderim sürüyor. |
| **Duraklatıldı** | Bir kullanıcı ya da Messora durdurdu. |
| **Limit bekleniyor** | Mesajlaşma limiti doldu; limit açılınca kendiliğinden devam eder. |
| **Tamamlandı**, **İptal edildi**, **Başarısız** | Kampanya sona erdi. |

## Başlamadan önce

- Bağlı bir WhatsApp numarası: [WhatsApp Business hesabını bağlama](/help/connect-whatsapp).
- Gönderen hesap için **Onaylandı** durumunda bir şablon: [Mesaj şablonları](/help/message-templates).
- Kişileriniz ve onları gruplayan etiket, grup ya da segmentler: [Kişiler ve içe aktarma](/help/contacts-and-import).

## Yeni kampanya oluşturma

**Yeni kampanya**'ya tıklayın. Sihirbaz beş adımdan oluşur.

{{shot:campaign-new|Kampanya sihirbazında adımlar ve şablonun önizlemesi.}}

### 1. Temel bilgiler

Kampanyaya bir **Ad** verin (ör. "Kasım bülteni") ve **Gönderen** numarayı seçin. Numaranın mesajlaşma limiti seçimin altında görünür. Meta limiti henüz bildirmediyse, bildirene kadar kampanya günde en fazla 250 kişiye gider; bkz. [Mesajlaşma limiti](/help/phone-numbers-and-display-name).

### 2. Şablon

Yalnızca gönderen numaranın hesabında Meta'nın onayladığı şablonlar listelenir. Seçim penceresinde arama, sıralama, kategori, dil ve etiket filtreleri ile büyük bir önizleme vardır: [Şablon seçme](/help/message-templates). Süreli teklif şablonlarında bir **Teklif** bağlayabilirsiniz: bağlı teklif geri sayım bitişini, kuponu ve görseli doldurur, teklif bitince kampanyayı duraklatır. Bkz. [Teklifler](/help/offers).

### 3. Değişkenler

Şablondaki her değişkeni kişi bilgileriyle ya da sabit bir metinle doldurun. Kişi bilgisi olarak ad (`{{name}}`, `{{first_name}}`), telefon, e-posta, kişinin **Değişken 1–5** alanları ya da bir özel alan kullanılabilir.

- **Yedek değerler:** Bir kişide değer yoksa kullanılacak metin. Meta boş değişkenleri reddettiği için yedek değer yoksa o kişi atlanır (**Kişiyi atla**).
- Şablonun başlığında ya da kartlarında görsel, video ya da belge varsa şablonun kendi dosyası seçili gelir. İsterseniz başka bir dosya yükleyin ya da medya kütüphanesinden seçin: [Medya kütüphanesi](/help/media-library).
- Dinamik adresli web sitesi butonları için adresin sonunu girin.

### 4. Hedef kitle

Kampanyayı kimlerin alacağını seçin: **Bir segment**, **Bir grup**, **Bir etiket**, **Tüm kişiler** ya da **Daha önce ulaşılamayanlar** (biten bir kampanyada ulaşılamayan kişileri sebebe göre yeniden hedefler). Yaklaşık kişi sayısı seçimin altında görünür. Yinelenen numaralar ve reddeden kişiler kampanya başladığında her zaman dışarıda bırakılır. Pazarlama kampanyaları yalnızca izin veren kişilere gider; kontrol adımı kaç kişinin izninin bilinmediğini gösterir ve isterseniz onları da bilerek dahil etmenizi sağlar.

### 5. Kontrol

Son adımda her şeyi birlikte görürsünüz:

- **İzin özeti:** Gönderime uygun, uyarılı ve engellenen kişi sayıları ve engelleme nedenleri.
- **Bu pazarlama mesajını kim alsın?** Pazarlama şablonlarında, bazı kişilerin izni bilinmiyorsa görünür. **Yalnızca izin verenler** seçili gelir. Diğer seçenek kaç kişi ekleyeceğini yazar; bunu yalnızca izinlerini başka bir yerde aldıysanız seçin. Reddeden kişilere hiçbir zaman gönderilmez; şirket ayarlarınız bu seçeneği tümüyle kapatabilir: [Kişiler ve içe aktarma](/help/contacts-and-import).
- **Ön analiz:** Tahmini süre ve bitiş, mesajlaşma limitine sığıp sığmadığı, **Tahmini Meta maliyeti** (bazı alıcılar için fiyat bilinmiyorsa panel bunu belirtir) ve yeterli geçmiş varsa beklenen teslim, okunma ve yanıt oranları. Tahmin kampanya başladığında sabitlenir.
- **Olumlu / olumsuz eşleme:** Şablonun hızlı yanıt butonlarını olumlu, olumsuz ya da nötr olarak etiketleyin; analizde alıcılar buna göre sayılır.
- **Meta'nın erteledikleri:** Pazarlama şablonlarında görünür; Meta'nın ertelediği kişilerin ne zaman yeniden deneneceğini seçersiniz, bkz. [Meta'nın ertelediği kişiler](#metanın-ertelediği-kişiler).
- **Öncelik:** Aynı numaradaki kampanyalar kapasiteyi önceliğe göre paylaşır (**Yüksek**, **Normal**, **Düşük**).
- **Gelişmiş:** İsteğe bağlı hız sınırı (mesaj/saniye) ve aynı anda gönderilen mesaj sayısı. Emin değilseniz boş bırakın.

**Zaman** bölümünde **Hemen başlat** ya da **Zamanla**'yı seçin. Zamanlarken tarih ve saat profilinizdeki saat dilimine göre girilir. Ardından **Taslağı kaydet**, **Kampanyayı zamanla** ya da **Kampanyayı başlat**'a tıklayın. Başlatmadan ya da zamanlamadan önce bir onay penceresi kaç kişinin mesajı alacağını ve tahmini maliyeti gösterir.

Şablonun butonlarına otomasyon atanmışsa pencere hangi butonun hangi otomasyonu çalıştıracağını yazar ve **Bu kampanyada çalışsın mı?** diye sorar; bkz. [Butonların çalıştırdığı otomasyonlar](#butonların-çalıştırdığı-otomasyonlar).

### Kendinize test gönderin

Kontrol adımında ya da henüz başlamamış bir kampanyanın sayfasında **Bana test gönder**'e tıklayın. WhatsApp numaranızı yazıp **Testi gönder**'e tıklayın: kampanyanın gerçek mesajı; görseli, videosu ya da belgesi, butonları ve kitledeki bir kişinin değerleriyle gelir. Numaranız bir sonraki test için hatırlanır.

- Göndermeden önce tahmini Meta ücreti gösterilir; Meta testi de diğer mesajlar gibi ücretlendirir.
- Testler listede **Test** olarak işaretlenir ve kampanya sonuçlarına dahil edilmez.
- Gönderim kuralları testte de geçerlidir: mesajlarınızı reddetmiş bir numaraya test gönderilmez.
- Kampanya başlatma yetkiniz olmalıdır; saatte en çok 20 test gönderebilirsiniz.

> **Not:** Kampanya başlatma yetkisi olmayan kullanıcılar taslağı kaydedebilir; kampanyayı başlatma yetkisi olan biri gönderir. Kişi kotanız aşılmışsa kampanya başlatılamaz; bkz. [Kişiler ve içe aktarma](/help/contacts-and-import).

### API ile gelen taslaklar

CRM'iniz ya da başka bir yazılım API anahtarıyla taslak kampanya bırakabilir. Kampanya başlatma yetkisi olanlara bildirim gider; listede ve kampanyanın sayfasında **API ile oluşturuldu** yazısı, sayfada ayrıca anahtarın adı görünür.

Taslakta **önerilen gönderim saati** olabilir. Kampanya bu saatte kendiliğinden başlamaz: taslağı kontrol edip **Zamanla**'ya tıkladığınızda (mobil uygulamada **Başlat**) önerilen saat seçili gelir, değiştirebilirsiniz. Saat geçmişse bu açıkça yazar ve seçili gelmez. Kurulum için bkz. [API anahtarları ve webhook'lar](/help/api-keys-and-webhooks).

## Gönderimi yönetme

Kampanyanın sayfası gönderimi canlı gösterir: alıcı sayısı; gönderilen, iletilen, okunan, başarısız ve bekleyen mesajlar, hız ve kalan süre.

- **Duraklat:** Yeni mesaj gönderilmez; Meta'ya iletilmiş mesajlar yine ulaşır, gönderilmemiş olanlar bekletilir.
- **Devam ettir:** Kalan alıcılar izin açısından yeniden kontrol edilir ve gönderim sürer. Devamı ileri bir zamana da planlayabilirsiniz. Gönderim yapılmış alıcılara asla tekrar gönderilmez.
- **Kampanyayı iptal et:** Henüz mesaj gönderilmemiş alıcılar iptal edilir; bu işlem geri alınamaz.
- **Taslağa al:** Henüz başlamamış bir kampanyanın zamanlamasını kaldırır; kampanyayı düzenleyip yeniden zamanlayabilirsiniz.

### Butonların çalıştırdığı otomasyonlar

Şablonun hızlı yanıt butonlarına birer otomasyon atayabilirsiniz: [Şablon butonuna otomasyon atama](/help/message-templates). Kampanyayı başlatırken ya da zamanlarken **Evet, çalışsın** derseniz, müşteri bu kampanyanın mesajındaki butona bastığında o otomasyon çalışır.

- Cevabınız ve o anki atamalar kampanyada saklanır. Şablondaki atamayı sonradan değiştirmeniz başlamış ya da zamanlanmış kampanyayı etkilemez.
- Her buton kişi başına bir kez çalışır. Aynı butona yeniden basılması normal bir mesaj sayılır.
- Otomasyon kapalıysa ya da silinmişse pencere uyarır; kampanya yine gönderilir, müşterinin mesajı gelen kutusuna düşer.
- Çalışan otomasyon müşteriye yazıyorsa Ora o mesaja ayrıca cevap vermez. **Mesaj alındı** gibi başka tetikleyicilerle çalışan diğer otomasyonlarınız yine çalışır.
- Kampanyanın sayfasındaki **Butonlar** bölümü her butona kaç kişinin bastığını ve kaç otomasyonun çalıştığını gösterir.

### Meta'nın ertelediği kişiler

Meta, bir kişinin alabileceği pazarlama mesajı sayısını sınırlar ve bazı mesajları erteler. Bu kişilere mesaj ulaşmaz; Messora onları daha sonra yeniden dener. Gönderim bitince kampanyanın sayfası kaç kişinin beklediğini ve sonraki denemenin zamanını gösterir. **Planı değiştir** ile siz karar verirsiniz:

- **Otomatik:** Her kişi, ertelendikten 24 saat sonra yeniden denenir. Başka bir şey seçmezseniz böyle olur.
- **Tarih ve saat seç:** Seçtiğiniz zamanda denenirler. İlk 24 saatin içi seçilemez.
- **Yeniden denenmesin:** Kimse yeniden denenmez. Bekleyen başka kimse yoksa kampanya hemen biter.
- **1 ya da 2 deneme daha:** Meta yine ertelerse ikinci deneme bir gün sonra yapılır.
- **Son tarih:** Bu tarihten sonra bu kampanyadan kimse mesaj almaz; ilk mesajını bekleyenler de.

Aynı seçimi kampanyayı oluştururken **Kontrol** adımında da yapabilirsiniz. Sessiz saatler, izinler, mesajlaşma limiti ve kampanya koruması sonraki denemelerde de geçerlidir. Mesajı almış birine ikinci kez gönderilmez.

### Meta şablonun kategorisini değiştirirse

Meta, bir şablonu sonradan başka bir kategoriye alabilir; örneğin **Hizmet** olan bir şablon **Pazarlama** olabilir ve mesaj ücreti artar. Messora, onayladığınız kategoriden başkasıyla kendiliğinden gönderim yapmaz:

- **Başlatırken:** Kategori Meta'dan yeniden okunur. Değiştiyse eski ve yeni kategoriyi, eski ve yeni tahmini maliyeti görür, yeniden onaylarsınız. Zamanlanmış kampanya bu durumda duraklar ve size bildirim gelir.
- **Gönderim sürerken:** Meta kategoriyi değiştirirse ya da mesajları daha pahalı bir kategoriden ücretlendirirse kampanya durur. Sayfasında sebep, şu ana kadarki maliyet, kalan kişi ve kalan tahmini maliyet yazar.
- **Devam ettir**, yeni kategoriyi onayladığınız anlamına gelir. Pazarlama olarak devam ederse kalan herkes için pazarlama izni ve İYS yeniden kontrol edilir; sırada bekleyen mesajlar da buna dahildir.
- **Kampanyayı iptal et**, kalan kişilere göndermeden bitirir.

Meta'ya ulaşılamazsa gönderim başlamaz. Zamanlanmış kampanya 15 dakika boyunca yeniden dener, sonra duraklar ve bildirim gönderir.

Duraklatma geçmişi, her duraklatmanın sebebini ve o andaki sayıları gösterir.

## Kampanya koruması

**Ayarlar → Mesajlaşma → Kampanya koruması**, kampanya gönderilirken Meta'nın verdiği işaretleri izler. Gerçek tehlike işaretleri kampanyayı durdurur. Meta'nın yalnızca sonraya bıraktığı mesajlar ise uyarıdır. Meta hangi müşterinin sizi engellediğini ya da şikâyet ettiğini bildirmez; bu yüzden ekranda böyle bir sayı görmezsiniz.

**Tehlike işaretleri.** Her biri kampanyayı tek başına durdurur:

| Ayar | Ne yapar |
|---|---|
| **Meta numaranın gönderimini sınırlarsa hemen durdur (kod 131048)** | Meta bu sınırı bildirdiği anda durdurur. |
| **Meta hesabı kısıtlarsa durdur** | Hesap kısıtlaması bildirildiğinde durdurur. |
| **Meta şablonu duraklatır veya kapatırsa durdur** | Şablonun durumu değişince durdurur. |
| **Numaranın ya da şablonun kalitesi şu seviyedeyse durdur** | **Kırmızı**, **Sarı veya kırmızı** ya da **Hiçbir zaman**. |
| **Kalite, kampanyanın başındakinden aşağı düşerse de durdur** | Örneğin yeşilden sarıya düşünce durdurur. |
| **Kampanyadan sonra abonelikten çıkanların oranı bunu aşarsa durdur (%)** | Panelden, çıkış kelimesiyle ya da WhatsApp'tan çıkanları sayar. |

**Meta'nın sonraya bıraktığı mesajlar (131049).** Meta, bir kişi çok fazla pazarlama mesajı almasın diye bazı mesajları bekletir. Bu bir ceza değildir ve oran listeden listeye çok değişir. Belirlediğiniz oran aşılınca kampanyanın sayfasında bir uyarı görürsünüz. **Bu oran aşılınca kampanyayı da durdur** ayarını açarsanız kampanya durur.

Pazarlamayı WhatsApp'ta daha önce kapatmış kişiler (131050) ayrı sayılır ve kampanyayı hiç durdurmaz. Bu kişiler işaretlenir, sonraki pazarlama kampanyalarında atlanır.

**Önceki kampanyalarınız.** Ayar sayfası, bitmiş kampanyalarınızın ortalama oranlarını ve bunlara göre bir öneri gösterir. Eşikler kendiliğinden değişmez. Yeterli kampanya yoksa bunu açıkça yazar.

**Önizleme.** **Önizle** düğmesi, ekrandaki ayarlarla son kampanyalarınızın nerede duracağını gösterir. Hiçbir şeyi değiştirmez.

### Kampanya durduğunda

Kampanyanın sayfası hangi kuralın durdurduğunu, kaç kişide kaç kişi olduğunu, eşiği ve ne yapmanız gerektiğini yazar. Kırmızı kutu tehlike işareti, sarı kutu uyarıdır. Tehlike işaretinden sonra devam ettirmek için sebebe baktığınızı onaylamanız gerekir. Devam ettirince sayım yeniden başlar.

Bütün işaretleri ve zaman içindeki değişimlerini **Analiz merkezi → Gönderim sağlığı** sekmesinde görürsünüz.

## Analiz merkezi

Kampanyanın sayfasındaki **Analiz merkezi**, Meta'nın bildirdikleriyle Messora'nın hesapladıklarını yan yana gösterir. Sekmeler: **Genel**, **Maliyet**, **Gönderim sağlığı**, **Kırılımlar**, **Tahmin vs gerçek** ve **Raporlar**.

- **Genel** sekmesi, mesajların gönderimden yanıta kadar hangi adımda azaldığını gösterir.
- Aynı sekmedeki zaman grafiği gönderilen, teslim edilen, okunan, yanıtlanan ve başarısız mesajları gösterir. Dönemi (**İlk saat**, **İlk 24 saat**, **Hepsi**, **Özel**) ve aralığı (1 dakikadan 1 güne kadar ya da **Otomatik**) siz seçersiniz; **Birikimli** görünüm toplamın nasıl büyüdüğünü gösterir. Bir ölçüyü adına tıklayarak gizleyebilir, aynı sayıları **Tablo olarak göster** ile okuyabilirsiniz. Saatler çalışma alanınızın saat dilimindedir. Mobil uygulamada grafik **Analitik** ekranındadır.
- Her rakamın kaynağı belirtilir: **Meta** (teslim durumları, hatalar, fiyat kategorisi) ya da **Sistem hesaplaması** (hedef kitle, yanıtlar, olumlu/olumsuz dönüşler, çıkışlar, tahminler).
- Bir yanıt ya da abonelikten çıkma, kişiye en son ulaşan kampanyaya, atama penceresi içinde yazılır (varsayılan 7 gün).
- Alıcılar tablosunu duruma, etikete ya da gruba göre süzebilir, seçtiğiniz alıcıları etiketleyebilir ya da onlarla bir takip kampanyası taslağı açabilirsiniz.
- Alıcı listesini CSV ya da Excel olarak dışa aktarabilir, kampanya raporunu Excel ya da yazdırmaya ve paylaşmaya hazır bir PDF olarak alabilirsiniz. Büyük dışa aktarımlar hazır olunca **Raporlar** sekmesinden indirilir.

Meta, hangi müşterinin sizi engellediğini ya da şikâyet ettiğini bildirmez; **Gönderim sağlığı** sekmesi bu yüzden yalnızca toplu sinyalleri gösterir.

## Meta ücretleri

Kampanya mesajlarının ücretini Meta, alıcının ülkesine ve şablonun kategorisine göre belirler. Kontrol adımındaki **Tahmini Meta maliyeti** **Ayarlar → WhatsApp → Meta ücretleri** sayfasındaki fiyat kartına göre hesaplanır; fiyat kartında olmayan ülkeler tahmin edilmez: panel, fiyatın kaç alıcı için bilinmediğini söyler. Gerçekleşen maliyet **Maliyet** sekmesinde görünür.

Hangi yöntemle bağlanmış olursanız olun Meta mesaj ücretlerini doğrudan sizden alır: ücretler WhatsApp Business hesabınıza ve Meta'daki ödeme yönteminize yansır. Messora bu ücretleri hiçbir bakiyeden düşmez; tahmin yalnızca planlama içindir. Güncel fiyatlar için: [Fiyatlandırma](/pricing), [WhatsApp fiyatlandırması 2026](/blog/whatsapp-pricing-2026-guide).

## İlgili rehberler

- [Kampanyaları etiketleme ve karşılaştırma](/help/compare-campaigns)
- [Mesaj şablonları](/help/message-templates)
- [Telefon numaraları ve görünen ad](/help/phone-numbers-and-display-name)
- [Otomasyonlar](/help/automations)
