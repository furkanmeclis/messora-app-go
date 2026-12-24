---
title: "Telefon numaraları, kalite, mesajlaşma limiti ve görünen ad"
seoTitle: "Telefon numaraları, kalite ve görünen ad"
description: "Messora'daki Kanallar sayfasında numaralarınızı, kalite puanını, mesajlaşma limitini ve gönderim hızını izleyin; görünen adın Meta onayını öğrenin."
category: "whatsapp"
order: 2
updated: 2026-12-16
faq:
  - q: "Mesajlaşma limiti dolarsa ne olur?"
    a: "Limit, 24 saatlik pencere dışında mesaj başlatabileceğiniz tekil müşteri sayısıdır. Dolduğunda kampanyalar Limit bekleniyor durumuna geçer ve limit açıldığında kendiliğinden devam eder. Size yazan müşterilere pencere içinde yanıt vermeye devam edebilirsiniz."
  - q: "Görünen adımı Messora'dan değiştirebilir miyim?"
    a: "Hayır. Görünen ad ve işletme profili Meta'da, WhatsApp Manager üzerinden yönetilir ve ad değişiklikleri Meta tarafından incelenir. Onaylanan ad Messora'da Doğrulanmış ad sütununda görünür."
  - q: "Kalite puanı neden düşer?"
    a: "Kalite puanı, müşterilerin son günlerde mesajlarınıza verdiği tepkilere göre Meta tarafından belirlenir. Engellemeler ve şikâyetler artınca puan düşer. İstenmeyen ya da sık pazarlama mesajlarından kaçının."
---

WhatsApp Business hesabınızı bağladığınızda numaralarınız Messora'ya otomatik olarak gelir. **Kanallar** sayfası her numaranın kalite puanını, mesajlaşma limitini ve gönderim hızını gösterir; görünen adınız ise Meta'nın onayından geçer.

## Kanallar sayfası

Kenar çubuğunda **Kanallar**'a ya da **Ayarlar → Kanallar → Numaralar**'a gidin. Sayfada üç bölüm vardır:

- **WhatsApp hesapları:** Bağlı hesaplarınız, durumları (**Etkin**, **Hata**, **Devre dışı**), WABA ID, son eşitleme zamanı ve token sağlığı.
- **Telefon numaraları:** Hesaplarınızdaki bütün numaralar.
- **Webhook kurulumu:** Webhook ayarlarının artık **WhatsApp bağlantısı** sayfasında olduğunu gösteren kısa yol.

{{shot:phone-numbers|Kanallar sayfasında WhatsApp hesapları ve kalite, mesajlaşma limiti ile hız sütunlarıyla telefon numaraları tablosu.}}

### Telefon numaraları tablosu

| Sütun | Anlamı |
|---|---|
| **Numara** | Numaranın görünen biçimi. |
| **Doğrulanmış ad** | Meta'nın onayladığı görünen ad. |
| **Hesap** | Numaranın bağlı olduğu WhatsApp hesabı. |
| **Kalite** | Meta'nın kalite puanı: **Yüksek**, **Orta**, **Düşük** ya da **Bilinmiyor**. |
| **Mesajlaşma limiti** | Portföyünüzün mesajlaşma limiti ve numaranın hız seviyesi. |
| **Gönderim hızı** | Numaranın saniyede gönderebileceği mesaj sayısı ve Meta'dan en son ne zaman okunduğu. |

Bir numaranın yanındaki **Varsayılan** işareti, gönderen belirtilmeyen istek ve kampanyalarda kullanılan numarayı gösterir. Başka bir numarayı **Varsayılan yap** ile varsayılan yapabilirsiniz.

### Bilgiler nasıl güncellenir?

Messora kalite puanını, mesajlaşma limitini ve hız seviyesini Meta'dan düzenli olarak okur; Meta'nın gönderdiği değişiklik bildirimleri de bu değerleri arada günceller. Hemen yenilemek için hesabın yanındaki **Eşitle** düğmesini kullanın: numaralar ve şablonlar Meta'dan yeniden alınır.

**Bağlantıyı kontrol et** ise hesabın erişim token'ını Meta ile yeniden doğrular. Meta hesabı reddederse **Son hata** kutusu çıkar; token değiştirilene ya da kontrol başarılı olana kadar gönderimler başarısız olur.

## Kalite puanı

Kalite puanı, müşterilerinizin son dönemde mesajlarınıza verdiği tepkileri yansıtır. Müşteriler sizi engellediğinde ya da şikâyet ettiğinde puan düşer.

- **Yüksek:** Sorun yok.
- **Orta:** Dikkat edin; gönderdiğiniz içeriği ve sıklığı gözden geçirin.
- **Düşük:** Meta numaranın limitini kısıtlayabilir. Pazarlama gönderimlerini azaltın ve hedef kitlenizi daraltın.

Kalite orta ya da düşük seviyeye inerse **Genel bakış** panosundaki **Uyarılar** bölümünde bir uyarı görünür. **Kampanya koruması** ayarıyla, kalite belirli bir seviyeye düştüğünde çalışan kampanyaların kendiliğinden duraklatılmasını da sağlayabilirsiniz; bkz. [Kampanyalar](/help/campaigns).

> **İpucu:** Kaliteyi korumanın en iyi yolu, yalnızca izin veren müşterilere, beklediği türde ve sıklıkta mesaj göndermektir. İzin kayıtları için: [Kişiler ve içe aktarma](/help/contacts-and-import).

## Mesajlaşma limiti

Mesajlaşma limiti, 24 saatlik müşteri hizmeti penceresi dışında, kayan 24 saatlik süre içinde mesaj başlatabileceğiniz **tekil müşteri** sayısıdır. Limit Meta tarafından işletme portföyünüz için belirlenir; aynı portföydeki numaralar aynı limiti paylaşır.

- Size yazan bir müşteriye 24 saat içinde verdiğiniz yanıtlar bu limite sayılmaz.
- Meta, kaliteniz iyi kaldıkça ve gönderim hacminiz arttıkça limiti kademeli olarak yükseltir. Güncel kademeleri ve koşulları [Meta'nın mesajlaşma limitleri sayfasında](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits) bulabilirsiniz.
- Meta, yeni bağlanan bir numaranın limitini hemen bildirmeyebilir. Bildirene kadar kampanyalar günde en fazla **250 kişiye** gider; kalanlar bekler ve sonraki günlerde gönderilir. Size yazan müşterilere verdiğiniz yanıtlar bundan etkilenmez.
- Kampanya sihirbazının kontrol adımındaki **Ön analiz**, gönderimin kalan limite sığıp sığmadığını gösterir.
- Limit dolduğunda kampanya **Limit bekleniyor** durumuna geçer; kuyruktaki mesajlar yine gönderilir ve kampanya limit açıldığında kendiliğinden devam eder.

## Gönderim hızı

Her numaranın Meta tarafından belirlenen bir hız seviyesi vardır. Standart seviyede saniyede 80, yüksek seviyede saniyede 1.000 mesaja kadar gönderim yapılabilir. Messora gönderimleri bu sınıra göre ayarlar; aynı numaradan çalışan kampanyalar kapasiteyi önceliklerine göre paylaşır.

## Görünen ad

Görünen ad, müşterilerinizin WhatsApp'ta işletmeniz için gördüğü addır. Numarayı eklerken (örneğin **Meta ile bağlan** penceresinde) girersiniz ve Meta bu adı inceler.

- Ad, işletmenizle tutarlı olmalı ve Meta'nın görünen ad kurallarına uymalıdır; örneğin işletmenizle ilgisi olmayan genel kelimeler ya da başka bir markanın adı kabul edilmez.
- Onaylanan ad, **Kanallar** sayfasındaki **Doğrulanmış ad** sütununda görünür.
- Adı değiştirmek için Meta'da WhatsApp Manager'ı açın; yeni ad yeniden incelenir. Değişiklik onaylandıktan sonra **Eşitle** ile Messora'daki bilgiyi yenileyin.

Ayrıntılı kurallar için [Meta'nın telefon numaraları belgelerine](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/phone-numbers) bakın.

## İşletme profili

Profil fotoğrafı, açıklama, adres, web sitesi ve e-posta gibi işletme profili bilgileri şu an Messora panelinde düzenlenmez. Bunları Meta'da WhatsApp Manager üzerinden güncelleyebilirsiniz.

## İlgili rehberler

- [WhatsApp Business hesabını bağlama](/help/connect-whatsapp)
- [Kampanyalar](/help/campaigns)
- [Mesaj şablonları](/help/message-templates)
