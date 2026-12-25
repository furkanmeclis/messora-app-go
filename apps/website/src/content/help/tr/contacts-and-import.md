---
title: "Kişiler, etiketler, izinler ve CSV/Excel ile içe aktarma"
seoTitle: "Kişiler ve CSV/Excel içe aktarma"
description: "Messora'da kişileri, etiket, grup ve segmentleri yönetin, izin ve abonelikten çıkmayı izleyin, CSV ya da Excel'den kişi aktarın ve kişi kotasını öğrenin."
category: "inbox"
order: 2
updated: 2026-12-25
howto:
  name: "CSV ya da Excel dosyasından kişiler nasıl içe aktarılır"
  steps:
    - "Kişiler sayfasında İçe aktar'a tıklayın."
    - "İlk satırında sütun adları olan bir CSV ya da Excel (.xlsx) dosyası seçip Yükle ve devam et'e tıklayın."
    - "Her sütunun ne olduğunu seçin; telefon numarası sütunu zorunludur."
    - "Kayıtlı bir numara gelirse satırın atlanacağını ya da kişinin güncelleneceğini seçin."
    - "İsterseniz aktarılan kişilere etiket ekleyin ya da onları bir gruba koyun."
    - "İçe aktarmayı başlat'a tıklayın ve sonunda hatalı satırları indirip kontrol edin."
faq:
  - q: "Sildiğim bir kişiyi geri getirebilir miyim?"
    a: "Evet, 30 gün boyunca: Kişiler → Çöp kutusu sayfasında Geri yükle'ye tıklayın. Kişi konuşmaları, mesajları ve notlarıyla geri gelir. 30 gün sonra kalıcı olarak silinir."
  - q: "Kişi sildiğimde kotadan düşer mi?"
    a: "Hayır. Kota, fatura dönemindeki tekil kişileri sayar: dönem başında var olan kişiler ve dönem içinde eklenen her kişi, sonradan silinse bile o dönem sayılır. Yeni dönem, o anda var olan kişilerle başlar."
  - q: "Kişi kotam dolarsa size yazan müşteriler kaybolur mu?"
    a: "Hayır. Size yazan müşteriler her zaman kaydedilir. Kota dolduğunda yalnızca panelden, API'den ya da içe aktarmayla yeni kişi eklenemez; kota aşılmışsa kampanya başlatılamaz."
  - q: "Dosyamda izin bilgisi var, içe aktarabilir miyim?"
    a: "İçe aktarma izin durumunu değiştirmez; kişiler bilinmeyen izinle başlar. İzni olanları kişi sayfasından ya da toplu işlemlerle, nasıl izin verdiklerini yazarak kaydedebilirsiniz. Pazarlama mesajlarını reddetmiş kişiler toplu işlemle değiştirilmez."
---

**Kişiler**, mesaj gönderebileceğiniz herkesin listesidir: etiketleri, grupları, özel alanları ve izin durumlarıyla. Size WhatsApp'tan yazan müşteriler otomatik olarak eklenir; diğerlerini elle ekleyebilir ya da bir dosyadan içe aktarabilirsiniz.

## Kişiler sayfası

Kenar çubuğunda **Kişiler**'i açın. Sayfanın üstünde altı bölüm vardır: **Kişiler**, **Gruplar**, **Etiketler**, **Segmentler**, **İçe aktarımlar** ve **Çöp kutusu**.

{{shot:contacts|Kişiler listesinde arama, filtreler ve kişilerin etiket ve izin durumları.}}

Listede ad, telefon veya e-postayla arayabilirsiniz; sonuçlar siz yazarken gelir, büyük/küçük harf ve Türkçe karakter farkı gözetilmez. **Filtreler** düğmesinde etiket, grup, segment, pazarlama ve hizmet izni gibi filtreler bulunur; seçtikleriniz listenin üstünde görünür ve oradan kaldırılabilir. Kişileri seçtiğinizde toplu işlemler açılır: **Etiket ekle**, **Gruba ekle** ve **Diğer** menüsünde **Etiket kaldır**, **Gruptan çıkar**, **Pazarlama izni kaydet**, **Tüm mesajlardan çıkar** ve **Sil**. **Dışa aktar** ile filtrelediğiniz listeyi dosya olarak indirebilirsiniz; dosyada izinler, gruplar ve özel alanlar da bulunur.

Aynı müşteri iki kez kayıtlıysa ikisini seçip **Diğer → Birleştir**'e ya da kişinin sayfasında **Başka bir kişiyle birleştir**'e tıklayın ve hangisinin kalacağını seçin. Mesajlar, etiketler, gruplar ve notlar kalan kişide toplanır, daha kısıtlayıcı olan izin geçerli olur. Mesajlar bundan sonra yalnızca kalan kişinin numarasına gider. Birleştirme geri alınamaz.

### Silme ve geri yükleme

**Sil**, kişileri konuşmaları, mesajları ve notlarıyla birlikte **Çöp kutusu**'na taşır. Geri yüklenene kadar başka hiçbir yerde görünmezler: listelerde, aramada, segmentlerde, kampanyalarda, dışa aktarımlarda ve API'de. **Çöp kutusu**'nda kişiyi kimin, ne zaman sildiğini ve ne zaman kalıcı olarak silineceğini görürsünüz.

- **Geri yükle**, kişileri 30 gün boyunca eski hâliyle geri getirir.
- **Kalıcı olarak sil**, kişileri hemen siler. 30 gün sonra bu kendiliğinden olur.
- Kişi bu sırada size yeniden yazarsa geçmişiyle birlikte geri gelir. Aynı numarayı yeniden eklediğinizde de öyle olur.

Biri verilerinin silinmesini isterse silerken **Hemen kalıcı olarak sil**'i işaretleyin: [Veri silme ve KVKK başvuruları](/help/data-deletion-kvkk).

### Kişi bilgileri

**Yeni kişi** ile bir kişi eklerken telefon numarasını ülkenizde aradığınız gibi (0532…) ya da ülke koduyla (+90…) girin. Kişinin sayfasında şunları düzenleyebilirsiniz:

| Alan | Açıklama |
|---|---|
| **Ad**, **Telefon numarası**, **E-posta** | Temel bilgiler. Yanlış yazılmış bir numarayı buradan düzeltebilirsiniz. |
| **Kişi tipi** | Ör. bireysel, kurumsal; kampanya kırılımlarında kullanılır. |
| **Değişken 1–5** | Kişiye özel bilgiler, ör. randevu tarihi; kampanyalarda şablondaki yer tutucuları doldurur. |
| **Özel alanlar** | Ad ve değer olarak ek bilgiler, en fazla 50 adet. |
| **Etiketler** ve **Gruplar** | Kişiyi sınıflandırmak ve kampanya hedeflemek için. |
| **Notlar** | Yalnızca ekibinizin gördüğü notlar. |

Kişi sayfasında ayrıca kişinin nereden geldiği (WhatsApp'tan yazdı, panelden eklendi, dosyadan içe aktarıldı, API ile eklendi) ve kişiden gelen son mesaj görünür. **Konuşmayı aç** sizi gelen kutusuna götürür.

## Etiketler, gruplar ve segmentler

- **Etiketler:** Kişilere eklenen renkli etiketler. Bir etiketi yeniden adlandırmak, onu taşıyan bütün kişilerde değiştirir. İki etiketi satır menüsündeki **Başka bir etiketle birleştir** ile tek etiket yapabilirsiniz. Otomasyonlar ve segmentler de etiketleri kullanabilir.
- **Gruplar:** Elle seçilmiş kişi listeleri. Kişileri listeden, bir kişinin sayfasından ya da içe aktarırken gruba ekleyebilirsiniz. Grubu silmek kişileri silmez.
- **Segmentler:** Kişileri kurallara göre kendiliğinden seçen kayıtlı filtreler; örneğin "VIP etiketli ve son 30 günde yazmış". Kurallar pazarlama ve hizmet izni, etiket, grup, ad, telefon, e-posta, değişkenler, özel alanlar, eklenme tarihi ve son mesaja göre kurulabilir; kurallar iç içe gruplanabilir. Segment her zaman güncel kişilerinizi yansıtır.

## İzin ve abonelikten çıkma

Her kişinin iki kategori için ayrı izin durumu vardır:

| Kategori | Kapsar |
|---|---|
| **Pazarlama** | Kampanyalar, fırsatlar ve diğer pazarlama şablonları. |
| **Hizmet** | Sipariş bildirimi, doğrulama kodu gibi hizmet ve kimlik doğrulama şablonları ile pencere içindeki yanıtlar. |

Durumlar: **İzin verdi**, **Bilinmiyor** (her kişi böyle başlar), **Çıkmak istedi**, **Abonelikten çıktı**, **Yeniden abone oldu**.

- Müşteri "İPTAL", "STOP", "DUR" gibi bir durdurma kelimesi yazarsa pazarlama izni hemen kapanır. "BAŞLAT" ya da "START" gibi kelimeler yeniden abone yapar.
- "Mesaj istemiyorum" gibi kendi cümleleriyle çıkmak isteyen müşteriler **Çıkmak istedi** olarak işaretlenir; bir temsilci onaylayana kadar pazarlama mesajı gönderilmez.
- Müşteri WhatsApp'ta sizin için "Durdur"u seçerse kişide **WhatsApp'ta durdurdu** işareti görünür ve pazarlama mesajı gönderilmez.
- İzni kişi sayfasında **İzni değiştir** ile elle değiştirebilirsiniz. Her değişiklik bir izin kaydı olarak saklanır.

Durdurma kelimeleri, onay mesajları ve izni bilinmeyen kişilere pazarlama gönderilip gönderilmeyeceği **Ayarlar → Mesajlaşma → İzin ve abonelikten çıkma** sayfasından ayarlanır. Kampanya ve otomasyonlar pazarlama mesajını yalnızca izin verenlere gönderir. Varsayılan seçenek olan **Yalnızca bilinçli bir seçimle**'de izni bilinmeyen kişiler ancak bilerek dahil edilebilir ve kampanya kaç kişi olduklarını gösterir. **Hiçbir zaman** seçilirse kimse dahil edemez.

> **Önemli:** Abonelikten çıkmış kişilere hiçbir ayar ya da otomasyonla pazarlama mesajı gönderilemez. Pazarlama mesajı göndereceğiniz kişileri yalnızca izin aldığınız kanallardan ekleyin.

## CSV ya da Excel ile içe aktarma

**Kişiler** sayfasında **İçe aktar**'a tıklayın. **Kişileri içe aktar** ekranı üç adımdan oluşur.

{{shot:contacts-import|Kişileri içe aktar ekranında dosya yükleme ve sütun eşleştirme adımları.}}

1. **Dosya yükleyin:** CSV (.csv) ya da Excel (.xlsx) dosyası, en fazla 50 MB. İlk satırda sütun adları olmalı. Telefon numaraları 0532… ya da ülke koduyla +90… biçiminde yazılabilir. CSV dosyalarında virgül, noktalı virgül ya da sekmeyle ayrılmış sütunlar tanınır. **Yükle ve devam et**'e tıklayın.
2. **Her sütunun ne olduğunu seçin:** Her sütun için **Şu olarak aktar** listesinden Telefon numarası, Ad, E-posta, Değişken 1–5, Etiketler (; , veya | ile ayrılmış) ya da Özel alan seçin; istemediğiniz sütunlar için **Bu sütunu atla**'yı seçin. Telefon numarası sütunu zorunludur. Eşleştirmenin altında kaç yeni kişi ekleneceği, kaçının zaten kayıtlı olduğu ve hangi satırların hatalı olduğu görünür.
3. **Seçenekler:**
   - **Telefon numarası zaten kayıtlıysa:** **Satırı atla** (mevcut kişiler olduğu gibi kalır) ya da **Kişiyi güncelle** (dolu hücreler kayıtlı değerlerin yerine geçer; etiketler eklenir).
   - **Aktarılan tüm kişileri etiketle:** En fazla 10 etiket.
   - **Aktarılan tüm kişileri bir gruba ekle.**

**İçe aktarmayı başlat**'a tıklayın. Sayfadan ayrılabilirsiniz; içe aktarım arka planda çalışmaya devam eder ve bitince size bildirim gelir. Sonuçta **Oluşturulan**, **Güncellenen**, **Atlanan** ve **Hatalı** satır sayıları görünür. Numarası zaten kayıtlı olan ya da dosyada tekrar eden satırlar atlanır; **Atlanan satırları indir** ile hangileri olduğunu görebilirsiniz. **Hatalı satırları indir** ile sorunlu satırları kendi sütunlarınız ve nedenleriyle alabilir, düzeltip yeniden aktarabilirsiniz. Yanlış bir dosyayı geri almak için **Bu içe aktarmayla eklenen kişiler**'i açın, tümünü seçip silin. Geçmiş içe aktarımlar **İçe aktarımlar** bölümünde listelenir.

> **İpucu:** Hatalı satır sayısı beklediğinizden yüksekse başlatmadan önce telefon numarası sütununu ve eşleştirmeyi kontrol edin.

## Kişi kotası ve fatura dönemi

Planınızın kişi aralığı, bir fatura dönemi içinde kaç **tekil kişiyle** çalışabileceğinizi belirler. Sayılan, şu an kayıtlı kişiler değil, dönemin tekil kişileridir:

- Dönem başında var olan kişiler ile dönem içinde eklenen her kişi sayılır.
- **Silinen kişiler o dönem sayılmaya devam eder.** Örneğin bir listeyi aktarıp gönderdikten sonra silip yeni bir liste aktarmak kotayı yeniden açmaz.
- Silinip yeniden eklenen aynı numara bir kez sayılır.
- Yeni dönem, o anda var olan kişilerle başlar. Ücretli bir dönem sürerken dönem fatura dönemidir; değilse takvim ayıdır.

Kota dolduğunda panelden ya da API'den yeni kişi eklenemez; içe aktarmada yeni kişi oluşturacak satırlar hatalı sayılır (mevcut kişiler yine güncellenir). Size WhatsApp'tan yazan müşteriler ise her zaman kaydedilir; bu yüzden kota aşılabilir ve kota aşıldığında yeni kampanya başlatılamaz.

Dönemin kullanımını **Ayarlar → Çalışma alanı → Plan ve kullanım** sayfasında görebilirsiniz. Daha fazla kişiye ihtiyacınız varsa daha büyük bir kişi aralığı seçin: [Faturalama ve planlar](/help/billing-and-plans), [Fiyatlandırma](/pricing).

## İlgili rehberler

- [Ekip gelen kutusu](/help/team-inbox)
- [Kampanyalar](/help/campaigns)
- [Hesap ve veri silme (KVKK)](/help/data-deletion-kvkk)
