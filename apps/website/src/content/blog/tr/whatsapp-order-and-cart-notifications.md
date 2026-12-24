---
title: "Online mağazalar için WhatsApp sipariş ve sepet bildirimleri"
seoTitle: "WhatsApp sipariş ve sepet bildirimleri"
description: "Online mağazanız için WhatsApp sipariş onayı, kargo ve terk edilmiş sepet mesajları: doğru kategori, izin, zamanlama, örnek şablonlar ve WooCommerce kurulumu."
date: 2026-12-23
updated: 2026-12-23
translationKey: "ecommerce-notifications"
tags: ["E-ticaret", "Sipariş bildirimi", "Terk edilmiş sepet"]
faq:
  - q: "Terk edilmiş sepet mesajı hangi kategoride?"
    a: "Pazarlama. Meta, sepet hatırlatmasını fayda olarak gönderseniz bile pazarlama sayar. Bu yüzden müşterinin pazarlama izni gerekir."
  - q: "Sipariş onayı için ayrıca izin gerekir mi?"
    a: "Sipariş ve kargo bildirimi bir işleme bağlıdır, pazarlama değildir. Yine de müşteriye WhatsApp'tan bilgi vereceğinizi ödeme sayfasında açıkça söyleyin ve bunu istemeyenlere saygı gösterin."
  - q: "Kargo mesajına indirim kodu ekleyebilir miyim?"
    a: "Eklerseniz şablon pazarlama olur: daha pahalıya gönderilir ve pazarlama izni ister. Bildirimi ve kampanyayı ayrı tutun."
  - q: "Kapıda ödeme siparişlerini WhatsApp'tan onaylatabilir miyim?"
    a: "Evet. Onay ve iptal için iki hızlı yanıt butonu olan bir fayda şablonu bu iş için uygundur."
---

Müşteri siparişini verdikten sonra iki şeyi merak eder: siparişim alındı mı, ne zaman gelecek? Bu soruların cevabını müşteri sormadan vermek, destek ekibinizin yükünü azaltır. WhatsApp bunun için uygun bir kanal, ama her mesajın doğru kategoride ve doğru zamanda gitmesi gerekir.

## Hangi mesaj hangi kategoride?

Meta her şablonu bir kategoriye koyar. Kategori hem ücreti hem de gereken izni belirler.

| Mesaj | Kategori | Pazarlama izni |
|---|---|---|
| Sipariş onayı | Fayda | Gerekmez |
| Kargoya verildi, teslim edildi | Fayda | Gerekmez |
| Ödeme bekleniyor (verilmiş sipariş) | Fayda | Gerekmez |
| İade durumu | Fayda | Gerekmez |
| Terk edilmiş sepet | **Pazarlama** | Gerekir |
| "Bunları da beğenebilirsiniz" | **Pazarlama** | Gerekir |
| İndirim, yeni koleksiyon | **Pazarlama** | Gerekir |

Fayda şablonu tanıtım içermemeli ve müşterinin kendi işlemiyle ilgili olmalıdır. İkisini karıştıran bir şablon pazarlama sayılır. Türkiye'de pazarlama mesajı fayda mesajının yaklaşık on iki katı fiyatındadır, yani kargo mesajının sonuna eklenen bir indirim cümlesi pahalıya gelir. Güncel fiyatlar: [Meta WhatsApp ücretleri 2026](/blog/whatsapp-pricing-2026-guide).

## Beş temel bildirim

### 1. Sipariş onayı

Sipariş verildikten hemen sonra gönderin. Sipariş numarası ve tutar yeterlidir.

> Merhaba {{1}}, {{2}} numaralı siparişinizi aldık. Toplam: {{3}}. Kargoya verdiğimizde size buradan haber vereceğiz.

### 2. Kargoya verildi

Takip numarası ve bağlantısı olmadan göndermeyin; müşteri aynı soruyu size sorar.

> {{1}}, {{2}} numaralı siparişiniz kargoya verildi. Takip numaranız: {{3}}. Aşağıdaki butondan takip edebilirsiniz.

### 3. Teslim edildi

Kısa tutun ve sorun olursa ne yapılacağını yazın. Buraya "yeni ürünlerimize bakın" eklemeyin.

> {{1}}, {{2}} numaralı siparişiniz teslim edildi. Bir sorun varsa bu mesaja yanıt verin, yardımcı olalım.

### 4. Ödeme hatırlatması

Havaleyle verilen ya da ödeme adımında kalan bir **sipariş** için geçerlidir. Bir kez, birkaç saat içinde gönderin.

> Merhaba {{1}}, {{2}} numaralı siparişiniz ödeme bekliyor. Ödemeyi aşağıdaki bağlantıdan tamamlayabilirsiniz. Ödediyseniz bu mesajı dikkate almayın.

### 5. Kapıda ödeme onayı

İki hızlı yanıt butonu ekleyin: "Onaylıyorum" ve "İptal et". Böylece yanlış ya da vazgeçilmiş siparişleri kargoya vermeden ayıklarsınız.

## Terk edilmiş sepet mesajı nasıl gönderilir?

Sepet hatırlatması satış getirebilir, ama yanlış yapıldığında müşteriyi kaybettirir. Dört kurala uyun:

1. **Yalnızca izni olanlara gönderin.** Müşterinin sepete telefon numarası yazması pazarlama izni değildir. İzin kutusunu ayrı ve işaretsiz sunun. Ayrıntılar: [WhatsApp toplu mesaj ve yasal çerçeve](/blog/whatsapp-bulk-messaging-legal-framework).
2. **Biraz bekleyin.** Beş dakika sonra gelen mesaj takip edildiği hissini verir. Birkaç saat beklemek makul bir başlangıçtır; kendi sonuçlarınıza göre ayarlayın.
3. **Bir kez gönderin.** Cevap vermeyen müşteriye ikinci ve üçüncü hatırlatma, engellenme riskini artırır.
4. **Satın alanı çıkarın.** Göndermeden hemen önce siparişin tamamlanıp tamamlanmadığını kontrol edin.

> Merhaba {{1}}, sepetinizdeki {{2}} hâlâ sizi bekliyor. Tamamlamak isterseniz: aşağıdaki buton. Bu mesajları almak istemiyorsanız DUR yazın.

Meta, bir kişinin bütün işletmelerden aldığı pazarlama mesajı sayısını da sınırlar. Bu yüzden sepet mesajlarının bir kısmı teslim edilmeyebilir. Bkz. [mesaj limitleri ve kalite puanı](/blog/whatsapp-messaging-limits-and-quality-rating).

## Telefon numarasını doğru toplayın

Bildirimlerin çalışması için numaranın ülke koduyla ve eksiksiz olması gerekir.

- Ödeme sayfasında telefon alanını zorunlu yapın ve biçimini kontrol edin.
- "Sipariş bilgilerini WhatsApp'tan göndereceğiz" diye yazın.
- Pazarlama izni için ayrı bir kutu koyun. Sipariş vermek ile kampanya almak ayrı kararlardır.
- WhatsApp kullanmayan müşteriler için e-posta bildirimini açık tutun.

## Cevaplara hazır olun

Bildirim gönderdiğiniz numaraya müşteriler yazacaktır: "Adresi değiştirebilir miyim?", "Bir ürün eksik." Bu mesajlar 24 saatlik bir [müşteri hizmeti penceresi](/blog/whatsapp-24-hour-customer-service-window) açar ve serbestçe cevap verebilirsiniz. Kimsenin bakmadığı bir numaradan bildirim göndermek, hiç göndermemekten daha kötü bir izlenim bırakır.

## Neyi ölçmeli?

- **Teslim oranı:** düşükse numaralar hatalıdır.
- **"Siparişim nerede?" soruları:** bildirimler işe yarıyorsa azalır.
- **Sepet mesajından gelen siparişler:** mesaj gönderilmeyen benzer bir grupla karşılaştırın; bazı müşteriler zaten geri dönecekti.
- **Çıkışlar ve engellemeler:** artıyorsa sepet mesajlarını azaltın.

## WooCommerce ile Messora'da kurulum

Messora'nın [WooCommerce eklentisi](/market/woocommerce) mağazanızı bağlar ve sipariş onayı, kargo, teslimat ve ödeme hatırlatması için dört şablon taslağıyla dört otomasyon ekler. Otomasyonlar kapalı gelir: şablonları kontrol edip Meta onayına gönderirsiniz, onaylananı açarsınız. Adım adım anlatım yardım merkezinde: [WooCommerce mağazanızı bağlama](/help/woocommerce).

Eklenti şu anda tamamlanmamış **sepetleri** değil, verilmiş ama ödenmemiş **siparişleri** izler. Başka bir mağaza altyapısı kullanıyorsanız API ve webhook'larla aynı akışları kurabilirsiniz.

## Kaynaklar

- [Meta: Template categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization)
- [Meta: Per-user marketing template message limits](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/marketing-templates/per-user-limits)

Bu yazıdaki kurallar 23 Aralık 2026'da Meta'nın belgelerinden kontrol edildi. Meta bu kuralları değiştirebilir. Yazı hukuki danışmanlık değildir.
