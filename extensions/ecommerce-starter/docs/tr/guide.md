# E-ticaret başlangıç paketi

Online mağazalar için hazır etiketler, kitleler, mesaj şablonları ve gelen kutusu otomasyonları. Bir kez kurun, metinleri mağazanıza göre uyarlayın; siz karar verene kadar kimseye bir şey gönderilmez.

## Neler ekler

| Tür | Öğeler | Nerede bulursunuz |
|---|---|---|
| **Etiketler** | Yeni müşteri, Düzenli müşteri, VIP, Sepette bıraktı, Ödeme bekleniyor, Kargoya verildi, İade talebi | Kişiler → Etiketler |
| **Grup** | Kampanya test listesi | Kişiler → Gruplar |
| **Segmentler** | Düzenli ve VIP müşteriler, Sepet hatırlatması alacaklar, Geri kazanılacak müşteriler | Kişiler → Segmentler |
| **Şablon taslakları** | Sipariş onayı, Ödeme hatırlatma, Kargoya verildi, Teslimat ve değerlendirme isteği, Sepet hatırlatma, Stoğa geri geldi | Şablonlar → Taslaklar |
| **Otomasyonlar** | Yeni müşteriyi karşıla, İade ve değişim talebi, Sipariş durumu sorusu | Otomasyonlar (kapalı) |

Metinler çalışma alanınızın dilinde eklenir (Ayarlar → Çalışma alanı). Aynı adla zaten bir etiketiniz, grubunuz ya da segmentiniz varsa olduğu gibi kalır ve o kullanılır.

## Şablonlar: inceleyip kendiniz gönderin

WhatsApp yalnızca Meta'nın onayladığı şablonları iletir; bu yüzden paket onları **taslak** olarak ekler. Her taslak için:

1. **Şablonlar → Taslaklar**'ı açın ve taslağa tıklayın.
2. Metni mağazanıza göre düzenleyin. `{{1}}` gibi değişkenler gönderirken doldurulur: müşterinin adı, sipariş numarası, bir bağlantı …
3. Meta'nın istediği örnek değerleri gerçekçi tutun, kategoriyi değiştirmeyin: sipariş ve kargo mesajları **Hizmet (Utility)**, değerlendirme isteği, sepet hatırlatma ve stok haberleri **Pazarlama (Marketing)** kategorisindedir.
4. Gönderin. Meta genellikle dakikalar içinde, bazen bir gün içinde yanıt verir.

Pazarlama şablonları yalnızca pazarlama mesajlarını kabul eden kişilere gider; paketin segmentleri izni geri çekenleri zaten dışarıda bırakır.

## Otomasyonlar: hazır olduğunuzda açın

Üç otomasyon **kapalı** başlar. Her birini **Otomasyonlar** altında açın, yanıt metinlerini okuyun, uymayanı değiştirin ve açın:

- **Yeni müşteriyi karşıla**, ilk kez yazan kişiyi *Yeni müşteri* olarak etiketler ve bir karşılama mesajı gönderir.
- **İade ve değişim talebi**, "iade", "değişim", "return" … geçen mesajlarda kişiyi etiketler, sipariş numarasını ister ve ekibinize iç not bırakır.
- **Sipariş durumu sorusu**, "kargom nerede?" gibi sorulara sipariş numarasını isteyerek yanıt verir.

## Etiketleri nasıl kullanırsınız

Ekibiniz (ya da mağazanızın API üzerinden çalışan entegrasyonu) kişiye *Ödeme bekleniyor*, *Kargoya verildi* ya da *Sepette bıraktı* etiketini koyar; segmentler etiketleri kendiliğinden izler. Örnek bir hafta: paketi kargoya verince *Kargoya verildi*, birkaç gün sonra *Teslimat ve değerlendirme isteği* gönderin; **Sepet hatırlatması alacaklar** kitlesine *Sepet hatırlatma* gönderin. Her kampanyayı önce **Kampanya test listesi**'nde deneyin.

## Paketi kaldırmak

**Market → Kurulu → Kaldır**, paketin eklediği ve sizin o günden beri değiştirmediğiniz ya da kullanmadığınız öğeleri siler:

- hiçbir kişide olmayan etiketler, boş kaldığı sürece test grubu, düzenlemediğiniz ve hiçbir kampanyanın kullanmadığı segmentler,
- Meta'ya göndermediğiniz şablon taslakları,
- hâlâ kapalı ve değiştirilmemiş otomasyonlar.

Geri kalan her şey yerinde kalır; kaldırma penceresi neyin neden kaldığını listeler. Meta'ya gönderilmiş şablonlara hiç dokunulmaz.

## Veri ve gizlilik

Paket hiçbir yere bağlanmaz. Hiçbir veri Messora dışına çıkmaz, kurduğunuzda kimseye bir şey gönderilmez ve kurulduktan sonra çalışma alanınıza hiç erişmez.
