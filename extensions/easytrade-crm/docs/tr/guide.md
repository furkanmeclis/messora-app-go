# EasyTrade CRM eklentisi

EasyTrade CRM'inizi Messora'ya bağlayın. CRM'deki müşteriler, randevular ve teklifler WhatsApp otomasyonlarınızı başlatır; müşterinin CRM kaydı sohbetin yanında görünür ve oradan not, görev, randevu ekleyebilirsiniz.

## Başlamadan önce

- CRM'inize internetten **https** adresiyle girilebilmeli.
- CRM'de Messora bağlantısını onaylama yetkisi olan bir kullanıcı gerekir.
- Messora'da eklentileri yönetme yetkisi olan bir üye gerekir. Bağlantıyı kuran üyenin mesaj, şablon, kişi, kampanya taslağı, sohbet ve webhook yetkileri de olmalıdır; CRM'e verilen anahtar bu yetkileri kullanır.
- **API** ve **Webhook** eklentileri kurulu olmalı; Market ikisini de önerir.

## CRM'i bağlama

1. **Market → EasyTrade CRM → Kur**, veri beyanını kabul edin.
2. **Bağla**, CRM adresinizi yazın ve **Onaya devam et**'e tıklayın.
3. CRM'iniz giriş yapmanızı ister ve çalışma alanınızın adresini gösterir. Adres doğruysa **Onayla**'ya tıklayın.
4. Messora'ya dönersiniz; bağlantı birkaç saniye içinde **Bağlı** olur.

Onay ekranında vazgeçerseniz hiçbir şey bağlanmaz. Aynı anda tek CRM bağlanır.

CRM, bağlantıya özel bir anahtarla mesaj gönderebilir ve kampanya **taslağı** hazırlayabilir. Kampanyayı başlatamaz: her kampanyayı Messora'da bir kişi başlatır.

## Ayarlar

| Ayar | Ne yapar |
|---|---|
| **CRM müşterilerini kişi olarak ekle** | Telefonu olan müşteri, bir olay olduğunda kişi olarak açılır. Excel ile toplu aktarma kişi açmaz. |
| **Kişi bilgilerini CRM'den doldur** | Boş ad ve e-postayı doldurur, eşleştirdiğiniz alanları güncel tutar. |
| **CRM'de mesaj istemeyenleri burada da işaretle** | Kişi pazarlama mesajlarından çıkar. CRM'de verilen izin kişiyi geri almaz. |
| **Sohbeti müşterinin temsilcisine ata** | Kimseye atanmamış sohbet müşterinin temsilcisine gider. Temsilci CRM'de değişirse açık sohbetler yenisine geçer. |

**Alan eşleştirme** ile aşama, durum, temsilci gibi bilgileri kişi alanlarına yazdırıp mesajlarda ve segmentlerde kullanabilirsiniz.

**Temsilci eşleştirme**, CRM temsilcilerini e-posta adresiyle üyelerinizle eşler. Adresler farklıysa üyeyi elle seçin.

## Sohbetin yanındaki kart

Gelen kutusunda temsilci, aşama, durum, sonraki randevu, açık teklif, son satış, açık görev sayısı ve son not görünür. **CRM'de aç** müşterinin sayfasını açar. Yetkisi olan üyeler karttan not, görev ve randevu ekler; kişi CRM'de yoksa buradan eklenir.

Aynı telefonda birden çok müşteri varsa kart bunu yazar. Bu durumda yalnız not ve görev eklenebilir.

## Otomasyonlar

CRM olayları otomasyon başlatır: yeni müşteri, aşama, görüşme ve arama sonucu, randevu, teklif, satış, taksit, görev, temsilci ve mesaj izni. Messora'nın CRM'de yaptığı değişiklikler ve toplu aktarımlar otomasyon başlatmaz.

Adımlar: müşteri bul veya oluştur, not ekle, görev aç, görüşme veya randevu ekle, aşama değiştir, durum değiştir, bilgi güncelle, mesaj istemiyor olarak işaretle, temsilci devri iste. Aşama, sonuç ve temsilci listeleri CRM'inizden gelir; CRM kapalıyken son liste görünür.

Kurulumla gelen otomasyonlar **kapalıdır**:

- **Yeni aday**, **ulaşılamayan müşteri**, **teklif takibi** ve **randevu hatırlatma** bir şablon gönderir. Önce **Şablonlar**'da taslağı Meta'ya gönderin, onaylanınca otomasyonu açın.
- **Ulaşılamayan müşteri** için tetikleyicide CRM'inizin "ulaşılamadı" sonucunu seçin; seçmeden açılmaz.
- **Mesaj istemeyen**, WhatsApp'tan ayrılan müşteriyi CRM'de de işaretler.
- **AI ile müşteri oluştur**, **görüşme özetini CRM'e yaz** ve **sıcak müşteriye görev aç** AI eklentisini kullanır.

## AI

AI profilinde **CRM kaydı** açıksa AI, müşterinin randevu ve teklif sorusunu CRM'den okuyup yanıtlar. Yalnız yazıştığı kişinin kendi kaydını okur; notları ve aşamayı görmez.

## İşlem kayıtları ve sorunlar

Eklenti sayfasındaki **İşlem kayıtları**, CRM'den gelen olayları ve CRM'e yazılanları 30 gün gösterir. Hatalı satırda **Tekrar dene** vardır; aynı iş iki kez yapılmaz.

| Sorun | Çözüm |
|---|---|
| Bağlantı **CRM'de sonlandırıldı** | Bağlantıyı kaldırıp yeniden bağlayın. |
| Bağlantı **CRM'e ulaşılamıyor** | CRM'iniz açılınca kendiliğinden düzelir. Beş dakikada bir denenir. |
| "Birden çok müşteri" | CRM'de aynı telefonla kayıtlı müşterileri birleştirin. |
| Müşteri eklenmedi | CRM yalnız Türkiye cep numaralarını kabul eder. |

## Bağlantıyı kaldırma

**Kaldır**'a tıklayınca CRM'e verilen anahtar hemen geçersiz olur. Kişileriniz, sohbetleriniz ve CRM'deki müşteriler silinmez.
