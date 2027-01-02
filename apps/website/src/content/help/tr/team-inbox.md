---
title: "Ekip gelen kutusu: konuşmalar, atama, notlar ve şablonlar"
seoTitle: "Ekip gelen kutusu kullanımı"
description: "Messora gelen kutusunda konuşmaları atayın, kapatın, dahili notlarda ekip arkadaşlarınızı @ ile anın, 24 saat penceresi dışında şablon gönderin."
category: "inbox"
order: 1
updated: 2027-01-02
faq:
  - q: "Temsilciler hangi konuşmaları görür?"
    a: "Temsilci rolündeki kullanıcılar yalnızca kendilerine atanmış ya da kimseye atanmamış konuşmaları görür. Sahip, yönetici ve müdür rolleri bütün konuşmaları görür."
  - q: "Kimsenin üstlenmediği konuşmadan kim sorumlu olur?"
    a: "İlk yanıtı yazan kişi. Konuşma ona otomatik olarak atanır; sorumlusu olan bir konuşma o kişide kalır. Yapay zekânın, otomasyonların ve API anahtarlarının yanıtları kimseyi atamaz."
  - q: "Kapattığım konuşmaya müşteri yeniden yazarsa ne olur?"
    a: "Müşterinin yeni mesajı konuşmayı otomatik olarak yeniden açar ve bu değişiklik konuşmanın geçmişine yazılır. Sizin gönderdiğiniz mesajlar kapalı bir konuşmayı açmaz."
  - q: "24 saat geçtikten sonra müşteriye nasıl yazarım?"
    a: "Pencere kapandıktan sonra yalnızca Meta'nın onayladığı bir şablon gönderebilirsiniz. Yanıt kutusunda Şablon sekmesine geçin, şablonu seçin, değişkenleri doldurun ve Şablonu gönder'e tıklayın."
---

**Gelen kutusu**, müşterilerinizin WhatsApp mesajlarını ekibinizle birlikte yanıtladığınız yerdir. Her müşteri ve işletme numarası için bir konuşma vardır; konuşmaları atayabilir, kapatabilir, dahili not bırakabilir ve gerektiğinde şablon gönderebilirsiniz.

{{shot:inbox|Gelen kutusunda solda konuşma listesi, ortada açık bir konuşma ve sağda müşteri paneli.}}

## Konuşma listesi ve filtreler

Sol taraftaki liste en son hareket gören konuşmaları üstte gösterir. Üstteki arama kutusuyla ad ya da telefona göre arayabilirsiniz; arama kapalı konuşmaları da bulur. Kampanya mesajları listeyi değiştirmez: müşteri yanıt verince konuşma üste çıkar. Filtreler:

| Filtre | Seçenekler |
|---|---|
| **Durum** | **Açık**, **Kapalı**, **Tümü** |
| **Atanan kişi** | **Tümü**, **Bana atananlar**, **Atanmamış** sekmeleri; yanlarında görebildiğiniz açık konuşmaların sayısı yazar (99'dan çoksa 99+). Bütün konuşmaları görüyorsanız **Filtreler**'den tek bir ekip arkadaşınızı da seçebilirsiniz |
| **İnsan bekleyen** | Ora'nın ya da bir ekip arkadaşınızın devrettiği, henüz kimsenin almadığı açık konuşmalar; en uzun bekleyen en üstte. Düğmede sayıları, satırda 24 saatlik sürenin ne kadarının kaldığı yazar |
| **Yanıt bekleyen** | Son mesajı müşterinin yazdığı açık konuşmalar; en uzun bekleyen en üstte |
| **Geciken** | Müşterinin, çalışma alanınızda belirlenen süreden uzun beklediği açık konuşmalar |
| **Okunmamış** | Yalnızca okunmamış mesajı olan konuşmalar |
| **Ora** | **Ora'da** ya da **İnsan bekleyen** konuşmalar (yapay zekâ ajanları kullanıyorsanız) |

> **Not:** Temsilci rolündeki kullanıcılar yalnızca kendilerine atanmış ya da kimseye atanmamış konuşmaları görür. Sahip, yönetici ve müdür bütün konuşmaları görür. Roller için: [Roller ve izinler](/help/roles-and-permissions).

Çalışma alanınızda [departmanlar](/help/departments) açıksa sol tarafta departmanlarınız da listelenir. Bir departmana girince o ekibin görüşmelerini görürsünüz; havuzda bekleyen bir görüşmeyi **Üstlen** ile alır, yanlış ekibe geleni **Aktar** ile gönderirsiniz.

## Atama ve durum

Kimsenin üstlenmediği bir konuşmaya yanıt yazan kişi o konuşmanın sorumlusu olur. Sorumlusu olan bir konuşma, bir ekip arkadaşı yardımcı olup yanıt yazsa da aynı kişide kalır. Yanıt yazmadan önce de **Üstlen** ile konuşmayı kendinize alabilirsiniz. Konuşmanın üst kısmındaki listeden bir ekip arkadaşınıza devredebilirsiniz; adların yanında kaç açık konuşması olduğu yazar. **Atanmamış** seçeneği atamayı kaldırır. Atanan kişiye bildirim gider.

- **Kapat:** Konuşma tamamlandığında kapatın. Kapalı konuşmalar **Kapalı** filtresinde görünür.
- **Yeniden aç:** Kapalı bir konuşmayı elle yeniden açar.
- Müşteri kapalı bir konuşmaya yeniden yazarsa konuşma kendiliğinden açılır.

Bir konuşma açıkken, yazı yazmıyorken şu tuşlar çalışır:

| Tuş | Ne yapar |
|---|---|
| `D` | **Üstlen** ya da **Devral** |
| `K` | **Kapat** ya da **Yeniden aç** |
| `Y` | **Yanıt gerekmiyor** |
| `T` | **Talep aç** |
| `E` | Ora'nın önerisini **Düzenle** |
| `J` / `P` | Listede sonraki / önceki konuşma |

Her atama, kapatma ve yeniden açma konuşmanın **Geçmiş** bölümüne ve denetim kaydına yazılır. Bir temsilci konuşmayı başkasına devrederse o konuşma kendi listesinden çıkar.

### Yanıt gerekmiyor

Her mesaj yanıt gerektirmez, örneğin bir "teşekkürler". **Yanıt gerekmiyor**, konuşmayı müşteri yeniden yazana kadar yanıt bekleyenler listesinden çıkarır; konuşma açık kalır. Düğme konuşmanın üst kısmında ve listede bekleyen konuşmaların yanındadır; klavye kısayolu `Y` tuşudur. **Yanıt gerekiyor** ile geri alabilirsiniz.

Birçok konuşma için tek seferde: listenin üstündeki **Konuşma seç** düğmesine basın, konuşmaları işaretleyin ve **Yanıt gerekmiyor**'u seçin. Yalnız okundu işaretlemek için zarf düğmesini kullanın. Üç nokta menüsünde görünenlerin tümünü seçme ve filtrelerinizle eşleşen bütün konuşmalara uygulama seçenekleri vardır; bunlar önce kaç konuşma olduğunu gösterir ve onayınızı ister. Ora'nın ekibe devrettiği ve kimsenin almadığı konuşmalar ayrıca yazılır ve siz işaretlemedikçe listede kalır. Müşterilere hiçbir şey gönderilmez. Vazgeçerseniz bildirimdeki **Geri al** yalnız bu işlemi geri alır; bu arada yeniden yazan müşteriler zaten listeye dönmüştür.

**Yanıt bekleyen** filtresi açıkken **Yalnız otomatik yanıtlar**, beklemeye başladığından beri yalnızca [otomatik yanıt](/help/automatic-replies) gelen konuşmaları gösterir. Böylece bunları gerçek müşterilerle karıştırmadan seçebilirsiniz.

### Geciken konuşmalar

Müşteri, **Ayarlar → Bildirim varsayılanları → Bekleyen müşteriler** bölümündeki süreden (başlangıçta 30 dakika) uzun beklediğinde konuşma **Gecikti** olarak işaretlenir. Yanıt hedefi (SLA) olan departmanlarda bunun yerine departmanın hedefi geçerlidir. Ekibinize bildirim de gidebilir: [Bildirimler](/help/notifications).

### Ekibin iş yükü ve toplu devir

Listenin üstündeki kişiler düğmesi **Ekibin iş yükü** panelini açar: kimde kaç açık konuşma ve talep olduğunu, kaçının geciktiğini gösterir. Bir ada tıklayınca o kişinin konuşmalarını görürsünüz.

Bir ekip arkadaşınız izinli ya da hastaysa bütün açık konuşmalarını tek seferde devredin:

1. Kişinin yanındaki **Devret**'e tıklayın.
2. Konuşmaların nereye gideceğini seçin: bir kişiye, bir departmana (departman kullanıyorsanız) ya da kimsenin sorumlu olmadığı havuza.
3. Sayıyı kontrol edip onaylayın.

Kapalı konuşmalar ve talepler olduğu gibi kalır. Yeni sorumluya tek bir bildirim gider, işlem denetim kaydına yazılır. Kendi konuşmalarınızı her zaman devredebilirsiniz; başkasınınkiler için bütün konuşmaları görme yetkisi gerekir.

## Yanıt verme

Yanıt kutusunun üç sekmesi vardır: **Mesaj**, **Şablon** ve **Not**.

**Mesaj** sekmesinde serbest metin yazıp **Gönder**'e tıklayın ya da Enter'a basın; Shift+Enter yeni satır açar. Yarım kalan yanıt, konuşmadan çıksanız da **Taslak** olarak durur. Şimşek düğmesi ya da `/` hazır yanıtları açar. Ataç simgesiyle (**Dosya ekle**) görsel, video, belge ya da ses ekleyebilirsiniz:

- **Yükle** sekmesinden bilgisayarınızdaki bir dosyayı seçin.
- **Kütüphane** sekmesinden ekibinizin medya kütüphanesindeki bir dosyayı seçin. Kütüphane için: [Medya kütüphanesi](/help/media-library).
- İsterseniz dosyaya bir açıklama ekleyin.

Mesajların durumu (Sırada, Gönderildi, İletildi, Okundu, Gönderilemedi) her balonun altında görünür.

## 24 saatlik müşteri hizmeti penceresi

WhatsApp kuralları gereği müşteri size yazdıktan sonraki 24 saat içinde serbest metinli mesaj gönderebilirsiniz. Konuşmanın üst kısmı pencerenin durumunu gösterir:

- **24 saatlik pencere … tarihine kadar açık:** Serbest metin ve medya gönderebilirsiniz.
- **24 saatlik pencere kapandı:** **Mesaj** sekmesi yerine onaylı bir şablon göndermeniz gerekir. Müşteri yanıt verdiğinde pencere yeniden açılır.

### Gelen kutusundan şablon gönderme

1. Yanıt kutusunda **Şablon** sekmesine geçin.
2. **Şablon seçin**'e tıklayıp onaylı bir şablon seçin. Yazarak arayın, ok tuşlarıyla gezin, Enter ile seçin; mesajın tamamı listenin yanında görünür.
3. Şablonun değişkenlerini doldurun. Şablonda görsel, video ya da belge varsa kendi dosyası seçili gelir; başka bir dosya yükleyebilir ya da kütüphaneden seçebilirsiniz.
4. Önizlemeyi kontrol edip **Şablonu gönder**'e tıklayın.

{{shot:inbox-template|Gelen kutusunun yanıt alanında şablon seçici ve değişken alanları.}}

Gönderilen şablon, müşterinin gördüğü hâliyle konuşmada gösterilir. Şablon oluşturma için: [Mesaj şablonları](/help/message-templates).

> **Önemli:** Abonelikten çıkmış bir kişiye şablon gönderilemez. İzin kuralları için: [Kişiler ve içe aktarma](/help/contacts-and-import).

## Dahili notlar ve @anmalar

**Not** sekmesinde yazdıklarınız müşteriye asla gönderilmez; yalnızca ekibiniz görür.

Bir ekip arkadaşınızın dikkatini çekmek için notta **@** yazıp açılan listeden seçin. Elle yazarken kişiyi şu biçimlerden biriyle anabilirsiniz:

- e-posta adresinin @ işaretinden önceki kısmı (ör. `@ayse` için `ayse@firma.com`),
- adı (ör. `@Ayşe`),
- ad ve soyadı bitişik (ör. `@AyşeYılmaz`).

Büyük/küçük harf fark etmez. Yalnızca bu konuşmayı açabilen üyeler bildirim alır; kendinizi anmanız bildirim üretmez.

{{shot:inbox-note|Bir konuşmada ekip arkadaşını @ ile anan dahili not.}}

Anılan kişi bildirim merkezinde, varsayılan olarak web push ve e-postayla da haber alır. Bildirim tercihleri için: [Bildirimler](/help/notifications).

Yapay zekâ ajanı kullanıyorsanız not yazarken **Ora'ya not** seçeneğini açabilirsiniz: Ora bu notu talimat olarak okur, müşteriye asla aktarmaz.

## Müşteri paneli ve etiketler

Sağdaki **Müşteri** panelinde kişinin adı, telefonu, izin durumu ve **Etiketler**'i görünür. Etiketleri burada düzenleyebilir, **Kişiyi aç** ile kişinin sayfasına gidip grup ve özel alanlarını değiştirebilirsiniz. **Geçmiş** bölümü atama, kapatma ve abonelik değişikliklerini sırasıyla listeler.

Bağlı bir internet mağazanız varsa **Siparişler** sekmesi müşterinin son siparişlerini, ödemesini ve kargo takibini gösterir ([WooCommerce](/help/woocommerce)).

Müşteri "İPTAL" ya da "STOP" gibi bir durdurma kelimesi yazarsa pazarlama izni kapanır ve bu, konuşmanın geçmişinde görünür.

## Ora ile birlikte çalışma

Planınıza bağlı olarak konuşmaları Ora (yapay zekâ) da yanıtlayabilir. Konuşmanın üst kısmında:

- **Ora modu:** **Kapalı**, **Öneri** (Ora yanıt önerir, siz gönderirsiniz), **Otomatik yanıt** ya da **Yanıtları siz onaylayın** (Ora yazar, bir temsilci onaylar).
- **Ora'ya devret** konuşmayı Ora'ya verir; **Devral** konuşmayı sizin üstünüze alır.
- Ora bir öneri yazdığında yanıt kutusunun üstünde **Ora önerisi** kartı çıkar: **Kabul et**, **Düzenle** ya da **Reddet**.

Ora konuşmayı ekibe devrettiğinde mesajların üstünde bir kutu sebebi (örneğin **Müşteri bir temsilci istedi**), kısa bir özeti ve önerilen sonraki adımı gösterir. Kutudaki **Devral** konuşmayı size verir. Ayrıntılar: [Yapay zekâ ajanları](/help/ai-agents).

## İlgili rehberler

- [Kişiler ve içe aktarma](/help/contacts-and-import)
- [Mesaj şablonları](/help/message-templates)
- [Bildirimler](/help/notifications)
