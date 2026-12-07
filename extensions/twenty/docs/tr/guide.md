# Twenty CRM eklentisi

Twenty, açık kaynak bir CRM'dir. Bu eklenti Twenty çalışma alanınızı Messora'ya bağlar: kişiler ve şirketler iki yönde eşit kalır, WhatsApp konuşmaları CRM'de görünür, Twenty'deki listeler kampanya kitlesi olur.

> Durum: tasarım. Bu kılavuz eklenti geliştirilirken güncellenecek.

## Neye bağlanır

- **Twenty Cloud** ya da **kendi sunucunuzdaki Twenty**. Kendi sunucunuz için Messora'nın internetten ulaşabileceği bir `https` adresi gerekir.
- Bağlantı, Twenty'de oluşturduğunuz bir **API anahtarı** ile kurulur (Ayarlar → API & Webhooks). Anahtar Messora'da şifreli saklanır ve hiçbir ekranda tekrar gösterilmez.
- Twenty'den Messora'ya anlık bilgi için Messora, Twenty'de bir **webhook** tanımlamanızı ister. Adres ve gizli anahtar kurulum sırasında verilir.

## Messora'da nerede görünür

| Yer | Ne değişir |
|---|---|
| **Kampanya oluşturma → Kitle** | Segment, grup ve etiketin yanında **Twenty** seçeneği. Twenty'deki görünümlerinizden birini seçersiniz; kampanya başlarken liste Twenty'den okunur. |
| **Gelen kutusu → konuşmanın yanı** | Kişinin Twenty kartı: şirket, fırsat aşaması, tutar, sorumlu. Son eşitleme zamanı yazar. |
| **Kişi sayfası → zaman akışı** | Twenty olayları: fırsat aşaması değişti, görev oluşturuldu, not eklendi. |
| **Otomasyonlar → tetikleyiciler** | "Twenty: kişi oluşturuldu", "Twenty: fırsat aşaması değişti". |
| **Otomasyonlar → adımlar** | "Twenty: görev oluştur", "Twenty: fırsatı taşı", "Twenty: not ekle". |
| **Şablon ve kampanya değişkenleri** | `{{twenty.company_name}}`, `{{twenty.owner_name}}`. |
| **Market → Kurduklarım → Twenty** | Bağlantı ayarları, alan eşleme, eşitleme durumu, hatalar. |

## Twenty'de neyi değiştirebilir

- Kişileri (Person) oluşturur ve günceller: ad, telefon, e-posta ve eşlediğiniz alanlar.
- Etiketleri ve onay durumunu eşlediğiniz alanlara yazar.
- Görev ve not ekler, fırsatın aşamasını değiştirir (yalnızca sizin kurduğunuz otomasyon adımlarıyla).
- **İsterseniz** konuşma özetlerini ya da konuşmaların tamamını kişinin zaman akışına yazar. İkisi de varsayılan olarak kapalıdır.
- Twenty'de hiçbir kaydı **silmez**.

## Messora'da neyi değiştirebilir

- Kişi oluşturur ve günceller; telefon numarası (yoksa e-posta) ile eşleştirir.
- Etiket ve grup ekler.
- Kişilerin **pazarlama ve hizmet onaylarını değiştirmez.** Onaysız kişiye kampanya mesajı gitmez, Twenty ne derse desin.
- Mesaj göndermez; tek istisna sizin kurduğunuz "şablon gönder" otomasyon adımıdır.

## Kurulum

1. Twenty'de Ayarlar → API & Webhooks'tan bir API anahtarı oluşturun.
2. Messora'da Market → Twenty CRM → **Kur**. Veri beyanını okuyup onaylayın.
3. Twenty adresinizi ve API anahtarını girin, **Bağlantıyı test et**.
4. Eşitleme yönünü, çakışma kuralını ve alan eşlemesini seçin. İlk eşitlemenin önizlemesini kontrol edin.
5. Gösterilen webhook adresini ve gizli anahtarı Twenty'de tanımlayın.
6. İlk eşitleme bitince durum **Etkin** olur.

## Eşitleme kuralları

- **Eşleşme:** Telefon numarası uluslararası biçimde (+90…). Bulunamazsa e-posta.
- **Çakışma:** Varsayılan "son değişiklik geçerli". Alan bazında "Twenty geçerli" ya da "Messora geçerli" seçilebilir.
- **Kaçan değişiklikler:** Webhook ulaşmazsa her gece bir kontrol eşitlemesi yapılır.
- **Silme:** Bir taraftan silinen kayıt diğer taraftan silinmez; bağlantısı kopar ve raporda görünür.

## Durum ve hatalar

Kurduklarım → Twenty sayfasında son eşitleme zamanı, son 24 saatteki hatalar ve son 30 günün erişilebilirlik oranı görünür. Durumlar:

- **Etkin:** sorun yok.
- **Sorunlu:** son bir saatte hata oldu, eşitleme sürüyor.
- **Çalışmıyor:** API anahtarı geçersiz ya da Twenty'ye ulaşılamıyor. Size bildirim gelir.
- **Duraklatıldı:** siz durdurdunuz.

Twenty'ye ulaşılamadığında Twenty kitlesi seçili kampanya başlamaz ve nedeni ön kontrolde yazar. Diğer kampanyalarınız etkilenmez.

## Kaldırma

Market → Kurduklarım → Twenty → **Kaldır**. API anahtarı ve bağlantı bilgileri hemen silinir, eşitleme durur. Eşitlenmiş kişiler iki tarafta da kalır. Twenty'deki webhook'u kendiniz silebilirsiniz.

## Veri beyanı

Kurulumdan önce onayladığınız beyan: hangi veri hangi yöne, ne amaçla ve ne zaman gider; Messora neyi, ne kadar süre saklar. Beyanın son sürümü market sayfasında yayımlanır.
