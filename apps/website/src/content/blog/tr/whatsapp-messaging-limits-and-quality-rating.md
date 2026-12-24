---
title: "WhatsApp mesaj limitleri ve kalite puanı: nasıl yükselir, nasıl korunur?"
seoTitle: "WhatsApp mesaj limiti ve kalite puanı"
description: "WhatsApp mesaj limiti nedir, 250'den 2.000'e ve üstüne nasıl çıkılır? Şablon kalitesi, duraklatma, kişi başı pazarlama sınırı ve limiti koruma yolları."
date: 2026-12-23
updated: 2026-12-23
translationKey: "limits-quality"
tags: ["Mesaj limiti", "Kalite puanı", "WhatsApp Business API"]
faq:
  - q: "Yeni bir işletme günde kaç kişiye mesaj gönderebilir?"
    a: "Yeni bir işletme portföyü, hareketli 24 saatlik dönemde müşteri hizmeti penceresi dışında 250 farklı kişiye şablon gönderebilir. Pencere içinde verilen cevaplar bu sayıya girmez."
  - q: "İkinci bir numara eklersem limitim iki katına çıkar mı?"
    a: "Hayır. Limit işletme portföyüne aittir ve portföydeki bütün numaralar tarafından paylaşılır."
  - q: "Müşterilerime cevap vermek limitimi doldurur mu?"
    a: "Hayır. Limit yalnızca müşteri hizmeti penceresi dışında mesaj gönderdiğiniz farklı kişileri sayar."
  - q: "131049 hatası ne demek?"
    a: "Meta, kişinin aldığı pazarlama mesajı sayısı nedeniyle mesajı teslim etmemeyi seçmiştir. Aynı kişiye yeniden denemeden önce en az 24 saat bekleyin."
---

5.000 kişilik bir kampanya hazırladınız, ama mesajların yalnızca bir bölümü gitti. Bunun nedeni çoğu zaman bir arıza değil, Meta'nın **mesaj limitidir**. Bu yazıda limitin neyi saydığını, nasıl yükseldiğini ve şablon kalitesiyle ilişkisini anlatıyoruz.

API'ye yeni başladıysanız önce [WhatsApp Business API nedir?](/what-is-whatsapp-business-api) rehberine göz atın.

## Mesaj limiti neyi sayar?

Limit, **hareketli 24 saat** içinde, müşteri hizmeti penceresi **dışında** mesaj gönderebileceğiniz **farklı kişi** sayısıdır. Üç ayrıntı önemli:

- **Mesaj değil, kişi sayılır.** Aynı kişiye iki şablon göndermek limitten iki kişi düşmez.
- **Gün değil, son 24 saat sayılır.** Sayaç gece yarısı sıfırlanmaz.
- **Cevaplar sayılmaz.** Müşteri size yazdıysa açılan [24 saatlik pencerede](/blog/whatsapp-24-hour-customer-service-window) verdiğiniz cevaplar limite girmez.

Limit numaraya değil **işletme portföyüne** aittir. Portföydeki bütün numaralar aynı limiti paylaşır; yeni numara eklemek size ek kapasite kazandırmaz.

## Limit basamakları

| Basamak | 24 saatte ulaşılabilen farklı kişi |
|---|---|
| Başlangıç | 250 |
| 1 | 2.000 |
| 2 | 10.000 |
| 3 | 100.000 |
| 4 | Sınırsız |

### 250'den 2.000'e nasıl çıkılır?

Meta'nın belgelerine göre şu yollardan biri yeterli:

1. **İşletme doğrulaması.** Meta Business portföyünüzü şirket belgelerinizle doğrulatın.
2. **İş ortağı üzerinden doğrulama.** Bazı çözüm ortakları bu süreci sizin için yürütebilir.
3. **Kaliteli gönderim.** 30 gün içinde, pencere dışında, yüksek kaliteli şablonlarla 2.000 mesaj teslim edin.

Çoğu işletme için en öngörülebilir yol ilkidir. Kampanya tarihinden haftalar önce başlatın; belgelerle ilgili bir düzeltme istenirse zamanınız kalsın.

### 2.000'den sonrası

Sonraki basamaklarda artış otomatiktir ve kısmen mesajlarınızın kalitesine ve mevcut limitinizi ne kadar kullandığınıza bağlıdır. Yani haftada birkaç yüz kişiye yazan bir işletmenin limiti kendiliğinden 100.000'e çıkmaz. Limitinizi gerçekten kullanan, düzenli ve ilgili gönderimler yapmanız gerekir.

## Kalite puanı nedir?

Meta her şablona bir kalite durumu verir:

| Durum | Anlamı |
|---|---|
| Yeşil | Yüksek kalite |
| Sarı | Orta kalite; dikkat edin |
| Kırmızı | Düşük kalite; duraklatılma riski var |
| Bilinmiyor | Henüz yeterli veri yok |

Puanı müşterilerin tepkisi belirler: engellemeler, şikayetler ve ilgisizlik düşürür. Mesajın teknik olarak doğru olması yetmez, alıcının onu beklemesi gerekir.

### Kalite düşerse ne olur?

Olumsuz geri bildirim alan bir şablon **duraklatılır**: ilk seferde 3 saat, ikincisinde 6 saat. Üçüncüsünde şablon devre dışı kalır. Duraklatılmış bir şablonla yapılan denemeler ücretlendirilmez ve limitinize sayılmaz, ama kampanyanız yarıda kalır.

Yeni, yakın zamanda duraklatması kalkmış ya da kalitesi yeşil olmayan şablonlarda Meta mesajların bir kısmını önce **bekletebilir**. İlk alıcıların tepkisi iyiyse kalanlar gönderilir, kötüyse bekletilenler düşürülür. Bu yüzden yepyeni bir şablonla büyük bir kampanyayı son dakikaya bırakmayın.

## Kişi başı pazarlama sınırı

Limitiniz boş olsa bile bir pazarlama mesajı teslim edilmeyebilir. Meta, bir kişinin **bütün işletmelerden** aldığı pazarlama mesajlarını da sınırlar ve bu sayıyı açıklamaz. Böyle bir mesaj `131049` hatasıyla döner.

- Aynı kişiye yeniden denemeden önce en az 24 saat bekleyin. Hemen denemek sonucu değiştirmez.
- Açık bir müşteri hizmeti penceresi içinde gönderilen pazarlama mesajları bu sınıra girmez.
- ABD numaralarına (+1) pazarlama şablonları şu anda teslim edilmiyor.

## Limitinizi büyütmek ve korumak için

### İzinli listeyle başlayın

Satın alınmış ya da eski bir liste, kaliteyi en hızlı düşüren şeydir. Yalnızca sizden mesaj almayı kabul eden kişilere yazın. Türkiye'deki kurallar için [WhatsApp toplu mesaj ve yasal çerçeve](/blog/whatsapp-bulk-messaging-legal-framework) yazımıza bakın.

### Önce en ilgili kişilere gönderin

Yeni bir şablonu önce son dönemde sizden alışveriş yapan ya da size yazan kişilere gönderin. İyi tepki, geri kalan gönderimin önünü açar.

### Büyük listeyi günlere bölün

Limitiniz 2.000 ise ve 6.000 kişilik bir listeniz varsa, kampanyayı en az üç güne yayın. Aynı gün gidecek sipariş ve randevu bildirimleri için de pay bırakın; onlar da pencere dışında gönderildiğinde aynı limiti kullanır.

### Çıkışı kolaylaştırın

Mesajda görünür bir çıkış yolu olsun. Çıkmak isteyen biri kolayca çıkamazsa engeller, bu da kalitenizi düşürür.

### Sıklığı ölçün

Aynı kişiye haftada kaç pazarlama mesajı gönderdiğinizi bilin. Okunma ve cevap oranı düşerken çıkışlar artıyorsa sıklığı azaltın.

## Kampanya öncesi kısa kontrol listesi

1. Portföyünüzün güncel limitini WhatsApp Manager'da kontrol edin.
2. Son 24 saatte pencere dışında kaç kişiye yazdığınızı hesaplayın.
3. Şablonun kalitesine bakın; sarıysa metni ve hedef kitleyi gözden geçirin.
4. Çıkmış ve izni olmayan kişileri ayırın.
5. Küçük bir grupla başlayın, birkaç saat sonuçları izleyin.

## Messora bu konuda ne yapar?

Messora'da kampanyayı başlatmadan önce ön analiz, gönderimin mesaj limitinize sığıp sığmadığını ve ne kadar süreceğini gösterir. **Kampanya koruması** açıkken Meta bir şablonu duraklatırsa o şablonla çalışan kampanya da kendiliğinden durur. Ayrıntılar [kampanyalar](/features/campaigns) sayfasında.

## Kaynaklar

- [Meta: Messaging limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/messaging-limits)
- [Meta: Template quality, pausing and pacing](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-quality)
- [Meta: Per-user marketing template message limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits)

Bu yazıdaki kurallar 23 Aralık 2026'da Meta'nın belgelerinden kontrol edildi. Meta bu kuralları değiştirebilir.
