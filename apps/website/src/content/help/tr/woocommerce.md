---
title: "WooCommerce mağazanızı WhatsApp'a bağlama"
seoTitle: "WooCommerce WhatsApp entegrasyonu: kurulum | Messora"
description: "WooCommerce mağazanızı Messora'ya bağlayın: sipariş onayı, kargo, teslimat ve ödeme hatırlatması mesajlarını WhatsApp'tan otomatik gönderin."
category: "developers"
order: 3
updated: 2026-12-24
howto:
  name: "WooCommerce mağazası Messora'ya nasıl bağlanır"
  steps:
    - "Market'te WooCommerce'i açıp kurun ve gizlilik beyanını kabul edin."
    - "Bağla'ya tıklayın, mağaza adresinizi girin ve Onaya devam et'i seçin."
    - "Mağazanıza giriş yapıp erişimi onaylayın."
    - "Şablonlar sayfasındaki WooCommerce taslaklarını kontrol edip Meta onayına gönderin."
    - "Şablon onaylanınca ilgili otomasyonu açın."
faq:
  - q: "Birden fazla mağaza bağlayabilir miyim?"
    a: "Evet. Her mağaza için yeniden Bağla'ya tıklayın. Bir otomasyon tek bir mağaza için ya da bütün mağazalar için çalışabilir."
  - q: "Telefon numarası olmayan siparişlere mesaj gider mi?"
    a: "Hayır. Otomasyonlara yalnızca fatura telefonu olan siparişler ve müşteriler ulaşır."
  - q: "Yapay zekâ başka birinin siparişini söyleyebilir mi?"
    a: "Hayır. Sipariş bilgisi yalnızca siparişin verildiği telefon numarasından yazan müşteriye verilir. Diğer durumlarda yapay zekâ bilgiyi paylaşamayacağını söyler ve bir temsilci önerir."
  - q: "Mesajlar kurulumdan hemen sonra gitmeye başlar mı?"
    a: "Hayır. Otomasyonlar kapalı, şablonlar taslak gelir. Şablonu Meta onayladıktan ve siz otomasyonu açtıktan sonra mesaj gönderilir."
---

WooCommerce eklentisi mağazanızdaki siparişleri ve müşterileri WhatsApp otomasyonlarına bağlar. Yeni sipariş, durum değişikliği ya da ödenmemiş bir sipariş bir otomasyonu başlatabilir.

## Başlamadan önce

- Mağazanız **https** ile açılmalı ve WordPress'te **Ayarlar → Kalıcı bağlantılar** "Düz" dışında bir seçenekte olmalı.
- WordPress'te yönetici hesabınız olmalı.
- Bir güvenlik eklentiniz ya da güvenlik duvarınız varsa mağazanın `/wp-json/wc/v3/` adresine erişime ve `https://extensions.messora.tech` adresine webhook gönderimine izin vermeli.

## Mağazayı bağlama

1. **Market → WooCommerce** sayfasında **Kur**'a tıklayın.
2. **Bağla**'ya tıklayın, mağaza adresini yazın ve **Onaya devam et**'i seçin.
3. Mağazanız giriş yapmanızı ve Okuma/Yazma erişimini onaylamanızı ister.
4. Messora'ya dönersiniz; bağlantı birkaç saniye içinde **Bağlı** olur.

Onay sayfası açılmıyorsa **Bunun yerine anahtarları elle gir**'i seçin. Anahtarı WooCommerce'te **Ayarlar → Gelişmiş → REST API → Anahtar ekle** ile, **Okuma/Yazma** izniyle oluşturun.

## Ürünler ve siparişler

Mağaza bağlanınca Messora ürünlerinizi ve son 180 günün siparişlerini okur. Sonraki değişiklikleri mağazanızın webhook'ları ve 15 dakikada bir yapılan kontrol getirir.

Bağlantıdaki **Mağaza sayfası** düğmesi aktarımın durumunu gösterir: son güncelleme, ürün ve sipariş sayıları, varsa hata ve nedeni. **Yeniden eşitle** bütün ürünleri ve son siparişleri baştan okur. Sayfayı herkes görebilir; yeniden eşitlemek eklenti yönetme yetkisi ister.

Bir konuşmayı açtığınızda sağdaki panelin **Siparişler** sekmesinde o müşterinin son 20 siparişi, ürünleri, ödemesi ve kargo takibi görünür.

### Yapay zekâ mağazanıza bakabilir

[AI profilinizde](/help/ai-agents) **Aramalar → İnternet mağazası** anahtarını açarsanız yapay zekâ "Siparişim nerede?" ya da "Bu ürünün L bedeni var mı?" gibi soruları mağazanızdaki bilgiyle yanıtlar.

- Sipariş bilgisi yalnızca siparişin verildiği telefon numarasıyla paylaşılır.
- Yapay zekâ yalnızca okur; sipariş iptal edemez, iade edemez ve değiştiremez.
- Bilgiye ulaşamazsa tahmin yürütmez; konuşmayı ekibinize devreder.

## Hazır mesajlar

Kurulumla birlikte dört şablon taslağı ve kapalı dört otomasyon gelir:

| Otomasyon | Ne zaman |
|---|---|
| Sipariş onayı | Yeni sipariş geldiğinde |
| Kargoya verildi | Sipariş "Kargoya verildi" durumuna geçtiğinde |
| Teslim edildi | Sipariş "Teslim edildi" durumuna geçtiğinde |
| Ödeme hatırlatması | Bir saat sonra hâlâ ödenmemişse |

Taslakları **Şablonlar** sayfasında açın, metni kontrol edin ve onaya gönderin ([Mesaj şablonları](/help/message-templates)). Onaylanan şablonun otomasyonunu açıp **Etkin** yapın ([Otomasyonlar](/help/automations)).

> **Not:** "Kargoya verildi" ve "Teslim edildi" WooCommerce'in kendi durumları değildir; bir kargo ya da sipariş durumu eklentisi ekler. Mağazanız başka durumlar kullanıyorsa tetikleyicide onları seçin.

## Kendi otomasyonunuz

Tetikleyiciler: **Sipariş oluşturuldu**, **Sipariş durumu değişti**, **Ödeme hâlâ bekleniyor** ve **Müşteri oluşturuldu**. Mesajlarda sipariş bilgilerini kullanabilirsiniz: `{{event:order_number}}`, `{{event:total}}`, `{{event:items}}`, `{{event:payment_url}}` gibi. Adımlar mağazaya da yazabilir: **Siparişe not ekle** ve **Sipariş durumunu değiştir**.

Pazarlama mesajları için müşterinin izni gerekir. Sipariş ve kargo bildirimi ile kampanya mesajını aynı şablonda birleştirmeyin; Meta böyle bir şablonu pazarlama olarak sınıflandırır.

## Sorun giderme

Messora her mağazayı beş dakikada bir kontrol eder. Bağlantı **Sorun var** gösteriyorsa nedeni yanında yazar: iptal edilmiş anahtar, ulaşılamayan mağaza ya da mağazanın döndürdüğü hata. Sorunu giderip **Kontrol et**'e tıklayın; eksik webhook'lar da yeniden oluşturulur. Ürün ya da sipariş aktarımıyla ilgili hatalar mağaza sayfasında yazar; Messora aktarımı kendiliğinden yeniden dener.

## Kaldırma

Bağlantıyı kaldırınca Messora'nın webhook'ları mağazadan, saklanan anahtarlar, ürünler ve siparişler Messora'dan silinir. WooCommerce anahtarı kendiniz silmelisiniz: **WooCommerce → Ayarlar → Gelişmiş → REST API**, adı "Messora" ile başlar. Siparişlerden oluşan kişiler çalışma alanınızda kalır.

## İlgili yazılar

- [Market](/help/market)
- [Online mağazalar için sipariş ve sepet bildirimleri](/blog/whatsapp-order-and-cart-notifications)
