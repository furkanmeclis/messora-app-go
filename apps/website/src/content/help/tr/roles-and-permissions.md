---
title: "Ekip üyeleri, roller ve yetkiler"
seoTitle: "Ekip, roller ve yetkiler | Messora"
description: "Messora'da ekip üyelerini davet etme, Sahip, Yönetici, Müdür ve Temsilci rollerinin yetkileri, zorunlu iki adımlı doğrulama ve sahipliği devretme."
category: "workspace"
order: 2
updated: 2026-12-28
howto:
  name: "Messora çalışma alanına ekip üyesi davet etme"
  steps:
    - "Ayarlar menüsünde Ekip ve roller sayfasını açın."
    - "Kullanıcı davet et düğmesine tıklayın."
    - "Kişinin e-posta adresini yazın ve bir rol seçin."
    - "Davet gönder'e basın; e-posta gönderilemiyorsa gösterilen bağlantıyı kopyalayıp kişiyle paylaşın."
    - "Kişi bağlantıyı açıp hesabını oluşturduğunda kullanıcı listesinde görünür."
faq:
  - q: "Davet bağlantısı ne kadar geçerli?"
    a: "Davetlerin süresi 7 gün sonra dolar. Süresi dolan ya da yanlış gönderilen bir daveti bekleyen davetler listesinden iptal edip yenisini gönderebilirsiniz."
  - q: "Kendi rolümü değiştirebilir miyim?"
    a: "Hayır. Kimse kendi rolünü ya da durumunu değiştiremez; bunu sizin rolünüzden yetkili başka bir üye yapmalıdır."
  - q: "Çalışma alanında hiç sahip kalmayabilir mi?"
    a: "Hayır. Messora çalışma alanında her zaman en az bir etkin sahip bulunmasını şart koşar; son sahibin rolü düşürülemez ve devre dışı bırakılamaz."
---

Messora'da çalışma alanına giriş yapabilen herkes bir ekip üyesidir ve her üyenin bir rolü vardır. Rol, o kişinin panelde neleri görebileceğini ve yapabileceğini belirler. Bu yazıda üye davet etmeyi, dört rolün yetkilerini ve güvenlikle ilgili kuralları anlatıyoruz.

## Ekip sayfası

**Ayarlar** → **Ekip ve roller** sayfasını (kenar çubuğunda **Yönetim** → **Kullanıcılar**) yalnızca kullanıcı yönetme yetkisi olan roller açabilir. Sayfada üç bölüm vardır:

- **Kullanıcılar** tablosu: ad, rol, iki adımlı doğrulamanın açık olup olmadığı (**2FA**), son giriş ve durum.
- **Bekleyen davetler**: henüz kabul edilmemiş davetler, davet eden ve son geçerlilik tarihi.
- **Roller**: her rolün kaç yetkiye sahip olduğu ve hangi alanlara ulaştığı.

{{shot:roles|Ekip ve roller sayfası: kullanıcı tablosu ve altında dört rolün yetki kartları.}}

## Üye davet etme

1. **Kullanıcı davet et** düğmesine tıklayın.
2. Kişinin e-posta adresini yazın ve **Rol** seçin.
3. **Davet gönder**'e basın.

E-posta gönderimi yapılandırılmışsa kişiye bir davet e-postası gider ve bağlantıyı siz de paylaşabilirsiniz. Yapılandırılmamışsa bağlantı yalnızca bir kez gösterilir; **Bağlantıyı kopyala** ile alıp kişiye iletin. Davetler 7 gün geçerlidir.

Davet edilen kişinin başka bir Messora çalışma alanında zaten hesabı varsa, daveti kabul ettiğinde mevcut hesabına bu çalışma alanı eklenir; yeni hesap açması gerekmez.

> **Not:** Kullanıcı sayısı planınıza bağlıdır. Etkin üyeler ve bekleyen davetler birlikte sayılır; sınıra ulaştığınızda yeni davet gönderilemez. Kullanımınızı **Plan ve kullanım** sayfasında görebilirsiniz.

## Dört hazır rol

| Rol | Kısaca |
|---|---|
| **Sahip** | Her şey: diğer sahipler dahil bütün üyeleri ve bütün ayarları yönetir. |
| **Yönetici** | Çalışma alanını yönetir: kullanıcılar, kanallar, ayarlar ve tüm özellikler. Diğer yöneticileri ve sahipleri yönetemez. |
| **Müdür** | Mesajlaşmayı yönetir: kişiler, segmentler, kampanyalar, otomasyonlar ve bütün konuşmalar. |
| **Temsilci** | Gelen kutusunda müşterilere yanıt verir. |

### Yetkiler alan alan

Aşağıdaki tablo, rollerin sahip olduğu yetkileri gösterir. Parantez içindeki anahtarlar API anahtarı oluştururken seçtiğiniz yetki kapsamlarıyla aynıdır.

| Alan | Yetki | Sahip, Yönetici | Müdür | Temsilci |
|---|---|---|---|---|
| Kişiler | Görüntüleme (`contacts.read`), düzenleme (`contacts.update`) | Evet | Evet | Evet |
| Kişiler | Ekleme, silme ve geri yükleme, içe aktarma, dışa aktarma (`contacts.create`, `contacts.delete`, `contacts.import`, `contacts.export`) | Evet | Evet | – |
| Segmentler | Görüntüleme ve yönetme (`segments.read`, `segments.manage`) | Evet | Evet | – |
| Kampanyalar | Görüntüleme, oluşturma, başlatma, duraklatma ve iptal, silme (`campaigns.*`) | Evet | Evet | – |
| Gelen kutusu | Kendine atanan ve atanmamış konuşmaları görme (`conversations.read`), yanıt verme (`conversations.reply`) | Evet | Evet | Evet |
| Gelen kutusu | Bir kişiye ilk mesajı şablonla gönderme (`messages.send`; API anahtarlarında mesaj gönderme) | Evet | Evet | – |
| Gelen kutusu | Gördüğü konuşmaları atama, kapatma ve yeniden açma (`conversations.assign`) | Evet | Evet | Evet |
| Gelen kutusu | Bütün konuşmaları görme, bir ekip arkadaşının açık konuşmalarını devretme (`conversations.read_all`) | Evet | Evet | – |
| Şablonlar | Görüntüleme (`templates.read`) | Evet | Evet | Evet |
| Şablonlar | Şablon hazırlayıp ya da düzenleyip onaya sunma (`templates.create`) | Evet | Evet | – |
| Şablonlar | Oluşturma, düzenleme, etiketleme, silme ve Meta ile eşitleme (`templates.manage`) | Evet | – | – |
| Otomasyonlar | Görüntüleme ve yönetme (`automations.read`, `automations.manage`) | Evet | Evet | – |
| Kanallar | WhatsApp hesaplarını ve numaraları görme (`channels.read`) | Evet | Evet | – |
| Kanallar | WhatsApp bağlama ve kimlik bilgilerini değiştirme (`channels.manage`) | Evet | – | – |
| Kütüphane | Görme, kullanma ve yükleme (`library.read`, `library.upload`) | Evet | Evet | Evet |
| Kütüphane | Ekibin bütün dosyalarını düzenleme, paylaşma ve silme (`library.manage`) | Evet | Evet | – |
| Departmanlar | Departmanları görme (`departments.read`), görüşme aktarma (`conversations.transfer`) | Evet | Evet | Evet |
| Departmanlar | Departmanları ve yönlendirmeyi yönetme (`departments.manage`) | Evet | – | – |
| Talepler | Görüntüleme ve yönetme (`tickets.read`, `tickets.manage`) | Evet | Evet | Evet |
| Mağazalar | Bağlı mağazaları ve müşteri siparişlerini görme (`commerce.read`) | Evet | Evet | Evet |
| Müşteri kayıtları | Müşterinin bağlı sistemdeki (CRM) kaydını görme; not, görev ve randevu ekleme (`contact_cards.read`, `contact_cards.write`) | Evet | Evet | Evet |
| Market | Eklenti kurma ve kaldırma (`extensions.manage`) | Evet | – | – |
| Yapay zekâ | Görüntüleme (`ai.read`) | Evet | Evet | – |
| Yapay zekâ | Ayar ve profil yönetimi (`ai.manage`) | Evet | – | – |
| AI bilgi bankası | Görüntüleme ve yönetme (`knowledge.read`, `knowledge.manage`) | Evet | Evet | – |
| AI bilgi bankası | Yanıtlanamayan soruları yanıtlama (`knowledge.answer`); Temsilcinin yanıtı onay bekler | Evet | Evet | Evet |
| Arama | Çalışma alanında arama (`search.read`) | Evet | Evet | Evet |
| Ayarlar | Görüntüleme (`settings.read`) | Evet | Evet | – |
| Ayarlar | Değiştirme (`settings.update`) | Evet | – | – |
| Denetim kaydı | Görüntüleme (`audit.read`) | Evet | Evet | – |
| Geliştirici | API anahtarları (`api_keys.manage`), webhook'lar (`webhooks.manage`) | Evet | – | – |
| Kullanıcılar | Davet, rol değiştirme, devre dışı bırakma (`users.manage`) | Evet | – | – |
| Destek | Çalışma alanının bütün destek taleplerini yanıtlama ve kapatma (`support.manage`) | Evet | – | – |

> **İpucu:** Arama, her kayıt türü için ayrıca o türün görüntüleme yetkisini ister. Örneğin bir temsilci aramada yalnızca görebildiği konuşmaları bulur.

## Rol değiştirme ve üyeyi devre dışı bırakma

Kullanıcılar tablosunda bir üyenin rolünü satırdaki seçimden değiştirebilir, **Devre dışı bırak** ile erişimini kapatabilirsiniz. Devre dışı bırakılan üyenin açık oturumları hemen sonlanır; **Etkinleştir** ile geri açabilirsiniz. Değişiklikler denetim kaydına yazılır.

Bu işlemlerde şu kurallar geçerlidir:

- Kimse kendi rolünü ya da durumunu değiştiremez.
- **Sahip** her rolü verebilir ve diğer sahipleri yönetebilir.
- Diğer roller yalnızca kendilerinden daha düşük rolleri verebilir ve yönetebilir. Örneğin bir **Yönetici**, **Müdür** ve **Temsilci** atayabilir; başka bir yöneticinin rolünü değiştiremez.
- Çalışma alanında her zaman en az bir etkin sahip kalmalıdır.

## Sahipliği devretme

Ayrı bir "sahipliği devret" düğmesi yoktur; devir iki adımda yapılır:

1. Mevcut sahip, yeni sahibi (önce üye değilse davet ederek) **Sahip** rolüne getirir.
2. Yeni sahip, isterse eski sahibin rolünü **Yönetici** ya da daha düşük bir role çevirir.

Çalışma alanı en az bir etkin sahip kalacak şekilde korunduğu için bu sırayı izlemeniz gerekir.

## Roller için zorunlu iki adımlı doğrulama

**Ayarlar** → **Firma ayarları** sayfasının **İki adımlı doğrulama** bölümünde, **Zorunlu olduğu roller** alanından iki adımlı doğrulamanın hangi roller için şart olduğunu seçebilirsiniz. Varsayılan olarak hiçbir rol için zorunlu değildir. Seçilen roldeki bir üye, paneli kullanmadan önce bir doğrulayıcı uygulama kurmaya yönlendirilir. Aynı sayfadaki **Oturumlar** bölümünde hareketsizlikte çıkış süresini ve en uzun oturum süresini de ayarlarsınız.

Üyelerin iki adımlı doğrulamayı nasıl açacağını [Hesap güvenliği](/help/account-security) yazısında anlatıyoruz. Ayar alanının genel düzeni için [Ayarlar turu](/help/settings-tour) yazısına bakabilirsiniz.
