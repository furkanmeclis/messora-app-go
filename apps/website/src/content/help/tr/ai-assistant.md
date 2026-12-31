---
title: "AI asistanı: çalışma alanınıza doğal dille sorun"
seoTitle: "Panel içi AI asistanı nasıl kullanılır | Messora"
description: "Messora AI asistanını üst çubuk, ⌘J ya da ⌘K ile açın; verileri sorgulayın, değişiklikleri onay kartıyla çalıştırın. Rol, plan ve AI kredisi kuralları."
category: "ai"
order: 2
updated: 2026-12-31
howto:
  name: "Messora AI asistanı nasıl kullanılır"
  steps:
    - "Üst çubuktaki asistan düğmesine tıklayın ya da ⌘J (Windows'ta Ctrl+J) tuşlarına basın."
    - "Sorunuzu ya da yapmak istediğiniz işi yazıp gönderin."
    - "Asistanın bulduğu bilgileri ve kullandığı araçları yanıtın içinde inceleyin."
    - "Bir değişiklik önerildiğinde onay kartındaki parametreleri kontrol edin."
    - "Uygunsa Onayla ve çalıştır'a, değilse Reddet'e tıklayın."
faq:
  - q: "Asistan benim onayım olmadan bir şey değiştirebilir mi?"
    a: "Hayır. Okuma yapan araçlar hemen çalışır, ama veri değiştiren her işlem önce bir onay kartı olarak gösterilir ve yalnızca Onayla ve çalıştır'a tıkladığınızda yapılır."
  - q: "Asistan hangi planlarda var?"
    a: "AI asistanı Büyüme, Pro ve Kurumsal planlarla gelir; Başlangıç planında yoktur. Büyüme planında kampanya, otomasyon ve webhook araçları bulunmaz."
  - q: "Sohbetlerimi yöneticiler görebilir mi?"
    a: "Hayır. Asistan sohbetleri kişiye özeldir; çalışma alanının yöneticileri de dahil kimse başkasının sohbetini göremez."
---

AI asistanı, panelin içinde çalışan bir yardımcıdır: ona doğal dille sorarsınız, o çalışma alanınızda bilgileri bulur ve sizin onayınıza sunulacak değişiklikler hazırlar. Sizin rolünüzün yetkileriyle çalışır; hiçbir değişiklik onayınız olmadan yapılmaz.

## Asistanı açma

Asistana dört yoldan ulaşırsınız:

- **Üst çubuk**: ✨ (**Asistana sor**) düğmesi asistanı yan panelde açar. Telefonda panel tam ekran açılır.
- **⌘J** (Windows ve Linux'ta **Ctrl+J**): yan paneli açar ya da kapatır.
- **⌘K / Ctrl+K komut paleti**: bir şey yazıp **Asistana sor: “…”** satırını seçerseniz yazdığınız soru doğrudan asistana sorulur. Bkz. [Arama ve komut paleti](/help/search-command-palette).
- **Tam sayfa**: kenar çubuğundaki **AI asistanı** (ya da **G** ardından **J**) sohbetlerinizi yan yana gösteren `/assistant` sayfasını açar. Yan paneldeki **Sayfada aç** da aynı sayfaya götürür.

{{shot:assistant|AI asistanı yan paneli: bir soru, asistanın kullandığı araçlar ve tablo halinde yanıt.}}

İlk açılışta, rolünüzün kullanabildiği araçlara göre önerilen sorular görünür: **Bekleyen konuşmalar**, **Yeni kişiler**, **Onaylı şablonlar**, **Kampanya sonuçları**, **Eklentiler**, **AI profilleri**, **Destek talepleri** gibi.

## Sohbetler

Her sohbet yalnızca size aittir; çalışma alanının yöneticileri de başkasının sohbetini göremez. **Yeni sohbet** ile yeni bir konu açın; ilk mesajınız sohbetin başlığı olur. Sohbetleri **Yeniden adlandır** ve **Sil** ile düzenleyebilirsiniz. Kişi başına en fazla 200 sohbet saklanır; daha fazlası olunca en eskiler silinir.

Asistan çalışırken **Durdur** ile yanıtı kesebilirsiniz; o ana kadar yazılan kısım saklanır.

## Asistan neler yapabilir?

Asistan, dış yapay zekâ uygulamalarının bağlandığı MCP sunucusuyla **aynı araçları** kullanır ([MCP ve bağlı uygulamalar](/help/mcp-connected-apps)). Araçlar konulara göre gruplanmıştır:

| Konu | Örnekler |
|---|---|
| Kişiler | Kişi arama, kişi ayrıntısı, kişi oluşturma ve güncelleme, etiket, grup ve segment işlemleri, kişi notları |
| Gelen kutusu | Konuşmaları listeleme ve okuma, yanıt yazma, atama, kapatma, yeniden açma, iç not, hazır yanıtlar |
| Mesajlaşma | Numaraları listeleme, mesaj gönderme |
| Şablonlar ve teklifler | Şablonları listeleme, şablon taslağı oluşturma ve değiştirme, teklifleri listeleme, oluşturma ve güncelleme |
| Kampanyalar | Kampanya taslağı oluşturma, ön kontrol, planlama, duraklatma, devam ettirme, istatistikler |
| Otomasyonlar | Otomasyon oluşturma ve güncelleme, açma/kapatma, çalışmaları listeleme |
| Webhook'lar | Uç noktaları listeleme, oluşturma, güncelleme, test etme, teslimatlar |
| Kütüphane | Medya dosyalarını listeleme ve görüntüleme |
| İçgörüler | Çalışma alanında arama, genel bakış, etiket, segment ve grup içgörüleri, bildirimleriniz, sessiz saatler, Meta'nın mesaj fiyatları, davet programı, veri taleplerinizin durumu ve sağlayıcılar için müşterilerinizin kullanımı |
| Bilgi bankası ve İYS | Yapay zekânızın kaynakları ve cevapları; İYS'ye bildirilecek retler ve şablonlardaki eksikler |
| Mağazalar | Bağlı mağazalar, konuşmadaki müşterinin siparişleri |
| Çalışma alanı ve ekip | Ayarları, üyeleri ve rolleri, yapay zekâ kullanımını ve kredisini, kimin neyi değiştirdiğini, başarısız arka plan işlerini görme |

Size sunulan araçlar iki şeyle sınırlıdır:

- **Rolünüz**: asistan sizin adınıza, panelde sahip olduğunuz izinlerle çalışır. Örneğin kampanya başlatma izniniz yoksa asistan da kampanya başlatamaz. Bkz. [Roller ve izinler](/help/roles-and-permissions).
- **Planınız**: araç grupları plana bağlıdır. Büyüme planında kampanya, otomasyon ve webhook araçları yoktur; Pro ve Kurumsal planlarda hepsi vardır.

## Değişiklikler için onay kartı

Okuma yapan araçlar (listeleme, arama, ayrıntı getirme) hemen çalışır ve sonuçları yanıtın içinde görünür. Veri değiştiren her araç ise çalıştırılmadan önce bir **onay kartı** olarak gösterilir:

1. Kartta **Bu işlem onaylansın mı?** başlığı, aracın adı ve gönderilecek parametreler yer alır.
2. Parametreleri kontrol edin.
3. **Onayla ve çalıştır** işlemi sizin adınıza yapar; **Reddet** işlemi iptal eder ve asistana reddettiğinizi bildirir.

Asistan bir eklenti kurmayı önerdiğinde kartta eklentinin gizlilik beyanı da görünür: onaylarsanız eklenti kurulur ve beyan, Market'teki kur düğmesinde olduğu gibi çalışma alanı adına kabul edilir. Kartta beyanın tamamına giden Market bağlantısı da vardır. Asistan yalnızca ücretsiz eklentileri kurar; ücretli bir eklenti için kart yerine Market bağlantısını verir. Mobil uygulama eklenti kurulumunu 1.0.2 sürümünden itibaren onaylar; eski sürümler güncellemenizi ya da eklentiyi Market'ten kurmanızı ister.

Onaylanan her değişiklik denetim kaydına sizin adınıza ve "AI asistanı üzerinden" notuyla yazılır. Onay beklerken yeni bir mesaj yazarsanız bekleyen işlem hiç çalıştırılmaz. Bir parametreyi değiştirmek istiyorsanız reddedip asistana düzeltmesini söyleyin.

> **Önemli:** Asistan bir hata yapabilir; önemli yanıtları kontrol edin ve onay kartını okumadan onaylamayın.

## Asistanın yapamadıkları

Kritik işlemler asistanda hiç yoktur, onayla bile yapılamaz:

- herhangi bir şeyi silmek (kişi, kampanya, çalışma alanı…),
- üye, rol ve davet işlemleri ile sahiplik devri,
- API anahtarı ve oturum yönetimi,
- ödeme, fatura ve plan işlemleri, kredi satın alma, ücretli eklenti kurma,
- güvenlik ve iki adımlı doğrulama ayarları, ekibin iki adımlı doğrulama kuralları,
- veri dışa ve içe aktarma.

Bunları panelden kendiniz yaparsınız. Asistan şimdilik dosya eki ve sesli mesaj kabul etmez ve yardım merkezindeki makalelere dayanarak yanıt vermez.

## AI kredisi ve kullanılabilirlik

Asistan Messora'nın AI anahtarlarıyla çalışır; her yanıt çalışma alanınızın **AI kredisinden** düşer ve harcanan kredi yanıtın altında görünür. Kullanımı **Ayarlar → Kullanım** sayfasında "AI asistanı" olarak izleyebilirsiniz. Asistan şu durumlarda kullanılamaz ve panel sizi ilgili ayara yönlendirir:

- çalışma alanında yapay zekâ kapalıysa (**Ayarlar → Yapay zekâ ayarları**),
- ayın AI kredisi bittiyse (**Plan ve kredi**),
- aylık AI bütçesi dolduysa.

Kişi başına dakikada 10 soru sınırı vardır. Messora destek ekibi, destek erişimiyle panelinize girdiğinde asistanı kullanamaz.

## Hangi planlarda var?

AI asistanı **Büyüme**, **Pro** ve **Kurumsal** planlarla gelir; **Başlangıç** planında yoktur. Planınızda yoksa kenar çubuğunda kilitli görünür ve **Planları gör** ile seçenekleri inceleyebilirsiniz. Daha önceki sohbetleriniz okunabilir ve silinebilir kalır. Bkz. [Plan ve faturalama](/help/billing-and-plans) ve [Fiyatlandırma](/pricing).
