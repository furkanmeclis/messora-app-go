---
title: "WhatsApp 24 saat kuralı: müşteri hizmeti penceresi nasıl çalışır?"
seoTitle: "WhatsApp 24 saat kuralı nedir?"
description: "WhatsApp Business API'de 24 saat kuralı: pencere ne zaman açılır, ne gönderebilirsiniz, kapanınca ne yapmalı, hangi mesaj ücretli ve ekip nasıl düzenlenir?"
date: 2026-12-23
updated: 2026-12-23
translationKey: "service-window"
tags: ["24 saat kuralı", "Müşteri hizmetleri", "WhatsApp Business API"]
faq:
  - q: "24 saatlik pencere ne zaman başlar?"
    a: "Müşteri size mesaj gönderdiğinde. Müşterinin her yeni mesajı süreyi baştan başlatır; sizin gönderdiğiniz mesajlar uzatmaz."
  - q: "Pencere kapandıktan sonra müşteriye yazabilir miyim?"
    a: "Evet, ama yalnızca Meta'nın onayladığı bir şablonla. Müşteri şablona cevap verirse yeni bir pencere açılır."
  - q: "Şablon göndermek pencereyi açar mı?"
    a: "Hayır. Pencereyi yalnızca müşterinin mesajı açar."
  - q: "Pencere içindeki cevaplar ücretsiz mi?"
    a: "1 Ekim 2026'dan beri her işletme numarasının ayda ilk 1.000 servis mesajı ücretsiz. Bunun üzerindekiler ücretlendirilir."
---

WhatsApp Business API kullanan ekiplerin en sık sorduğu sorulardan biri: "Neden bu müşteriye yazamıyorum?" Cevap neredeyse her zaman **24 saatlik müşteri hizmeti penceresidir**. Kural basittir, ama günlük işinizi nasıl düzenlediğinizi doğrudan etkiler.

## Kural tek cümlede

Müşteri size yazdığında 24 saatlik bir pencere açılır. Bu süre içinde serbestçe cevap verebilirsiniz; süre dolduğunda yalnızca **onaylı şablon** gönderebilirsiniz.

Müşteri her yazdığında süre baştan başlar. Pazartesi 10.00'da yazan bir müşteri aynı gün 16.00'da bir mesaj daha gönderirse pencere salı 16.00'ya kadar açık kalır. Sizin gönderdiğiniz mesajların süreye etkisi yoktur.

## Ne zaman ne gönderebilirsiniz?

| Mesaj | Pencere açık | Pencere kapalı |
|---|---|---|
| Serbest metin | Evet | Hayır |
| Görsel, video, belge, ses | Evet | Yalnızca bir şablonun başlığında (ses hariç) |
| Fayda şablonu (sipariş, randevu) | Evet | Evet |
| Pazarlama şablonu | Evet | Evet, izin varsa |

Bu kural WhatsApp Business **uygulamasında** yoktur; yalnızca API kullananlar için geçerlidir. Farkları [WhatsApp Business uygulaması mı, API mi?](/blog/whatsapp-business-app-vs-api) yazısında anlattık.

## Pencere içindeki mesajlar ücretli mi?

Serbest cevaplarınız Meta'da **servis mesajı** sayılır. 1 Ekim 2026'dan beri:

- Her işletme numarasının ayda ilk **1.000 servis mesajı ücretsizdir**. Kullanılmayan hak sonraki aya geçmez.
- Bunun üzerindeki servis mesajları ücretlidir.
- Açık pencere içinde gönderilen fayda şablonları da ücretlidir.

Rakamlar ve örnek hesaplar için [Meta WhatsApp ücretleri 2026](/blog/whatsapp-pricing-2026-guide) rehberine bakın.

## Reklamdan gelen müşterilerde fark

Müşteri bir tıkla-WhatsApp reklamından Android ya da iOS telefonuyla geldiyse ve siz ona müşteri hizmeti penceresi içinde cevap verdiyseniz, ayrıca bir **ücretsiz giriş noktası** penceresi açılır. Bu, ücretle ilgili bir ayrıcalıktır. Serbest metin için 24 saat kuralı yine geçerlidir. Ayrıntılar: [Tıkla-WhatsApp reklamları](/blog/click-to-whatsapp-ads).

## Pencere kapandıysa ne yapmalı?

### 1. Doğru şablonu kullanın

Yarım kalan bir konuşmaya dönmek için kısa ve net bir şablon yeterlidir:

> Merhaba {{1}}, {{2}} hakkındaki sorunuza yanıtımız hazır. Devam etmek için bu mesaja cevap verebilirsiniz.

Müşteri cevap verdiğinde yeni bir pencere açılır ve serbestçe yazabilirsiniz. Şablona indirim ya da öneri eklemeyin; eklerseniz Meta onu pazarlama olarak sınıflandırır. Kurallar için [şablon mesajları ve onay süreci](/blog/whatsapp-template-message-approval).

### 2. Şablonu önceden hazırlayın

Onay 24 saate kadar sürebilir. Konuşma kapandıktan sonra şablon yazmaya başlamak geç kalmaktır. En az bir "yanıtımız hazır" ve bir "ek bilgi gerekiyor" şablonunuz onaylı olsun.

### 3. Israr etmeyin

Müşteri şablona cevap vermediyse aynı mesajı her gün göndermeyin. Engellenmek ve şikayet almak şablonun [kalite puanını](/blog/whatsapp-messaging-limits-and-quality-rating) düşürür.

## Pencereyi kaçırmamak için ekip düzeni

**Süresi azalanı öne alın.** Sırayı yalnızca geliş saatine göre değil, pencerenin kapanmasına kalan süreye göre de kontrol edin.

**Her konuşmanın bir sahibi olsun.** Kimsenin üstlenmediği konuşma, penceresi en sık kaçan konuşmadır.

**Eksik bilgiyi tek seferde isteyin.** "Sipariş numaranız?" diye sorup iki saat sonra "Peki adresiniz?" demek yerine ikisini birlikte sorun.

**Cuma akşamını planlayın.** Cuma 18.00'de yazan bir müşterinin penceresi cumartesi 18.00'de kapanır. Hafta sonu kapalıysanız pazartesi sabahı bir şablona ihtiyacınız olacak. Mesai dışında kısa bir otomatik yanıt, müşteriye ne zaman döneceğinizi söyler.

**Pencereyi yapay olarak açık tutmayın.** Yalnızca müşterinin mesajı süreyi uzatır. "Orada mısınız?" gibi bir mesaj süreyi uzatmaz, müşteriyi de yorar.

## Sık yapılan üç yanlış

1. **"Şablon gönderdim, artık 24 saat yazabilirim."** Hayır. Müşterinin cevap vermesi gerekir.
2. **"Pencere gün sonunda kapanır."** Hayır. Müşterinin son mesajından tam 24 saat sonra kapanır.
3. **"Pencere açıkken kampanya göndermek serbest."** Pencere, pazarlama izninin yerine geçmez. Müşterinin bir soru sorması kampanya almak istediği anlamına gelmez.

## Messora'da pencere

Messora'nın [ekip gelen kutusu](/features/team-inbox) her konuşmanın üstünde pencerenin ne zamana kadar açık olduğunu gösterir. Pencere kapandığında yanıt kutusu şablona yönlendirir. **Pencere kapanıyor** tetikleyicisiyle, cevapsız bir müşterinin süresi dolmadan ekibinizi uyaran bir otomasyon kurabilirsiniz.

## Kaynaklar

- [Meta: Sending messages, customer service windows](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages)
- [Meta: Pricing on the WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

Bu yazıdaki kurallar 23 Aralık 2026'da Meta'nın belgelerinden kontrol edildi. Meta bu kuralları değiştirebilir.
