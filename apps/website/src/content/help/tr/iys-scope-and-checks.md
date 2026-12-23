---
title: "İYS: neyin, ne zaman kontrol edildiği"
seoTitle: "İYS izin kontrolleri ve kapsamı | Messora"
description: "Messora'nın İYS eklentisi yalnızca Türkiye'deki müşterilerin +90 numaralarına giden pazarlama şablonlarında çalışır. Ne zaman İYS'ye sorulduğunu, retlerin nasıl bildirildiğini ve neyi yapmadığını öğrenin."
category: "messaging"
order: 6
updated: 2026-12-22
faq:
  - q: "İYS kontrolü yurt dışındaki müşterilerime de uygulanır mı?"
    a: "Hayır. Kontrol yalnızca Türkiye'deki müşterilerin +90 ile başlayan telefon numaralarına giden pazarlama şablonlarında yapılır. Diğer ülkelerdeki numaralar ve hizmet (bilgilendirme, doğrulama) mesajları etkilenmez."
  - q: "İYS'ye ulaşılamazsa ne olur?"
    a: "İYS'ye ulaşılamaması hiçbir zaman izin sayılmaz. Tekil gönderimler hata verir; kampanya göndermek yerine duraklar ve İYS'ye yeniden ulaşıldığında kaldığı yerden devam ettirilebilir."
  - q: "Messora iznin yasal olarak geçerli olduğunu garanti eder mi?"
    a: "Hayır. Messora kayıtlı izni ve İYS durumunu kontrol eder, retleri bildirmenize yardım eder. Müşterilerinizden izin almak ve bu izni saklamak işletmenizin sorumluluğundadır."
---

İYS (İleti Yönetim Sistemi), Türkiye'de ticari elektronik ileti izinlerinin kaydedildiği sistemdir. Messora'da İYS desteği Market'teki ücretsiz **İYS** eklentisiyle gelir. Bu eklenti **yalnızca Türkiye'de** ve **yalnızca Türkiye'deki müşterilerin telefon numaralarında (+90)** çalışır.

## Kapsam

İYS kuralı şu üç koşul birlikte sağlandığında uygulanır:

- Mesaj bir **pazarlama** şablonudur (kategorisi bilinmeyen şablonlar da pazarlama sayılır),
- Alıcının numarası **+90** ile başlar,
- Mesaj WhatsApp üzerinden bir kampanya, gelen kutusu, API, iş ortağı API'si ya da otomasyonla gönderilir.

Hizmet ve doğrulama şablonları, 24 saatlik pencere içindeki yanıtlar ve +90 dışındaki numaralar etkilenmez.

## Ne zaman kontrol edilir

- **Kampanya ön kontrolü:** Kitlede kaç Türkiye numarası olduğu, kaçının kayıtlı izni olmadığı ve eklenti kuruluysa İYS'de kaç numaranın ret, kaçının kayıtsız olduğu gösterilir.
- **Kampanya başlarken ve gönderirken:** Eklenti kuruluysa her numara İYS'ye sorulur; sonuç bir gün saklanır. İYS'de **RET** olan numaralar atlanır, kaydı olmayanlar uyarıyla gönderilir.
- **Tekil gönderimler:** Gelen kutusu, API ve otomasyonlardaki pazarlama şablonları da aynı kurala tabidir.

Platform İYS'yi zorunlu tuttuğunda, eklentisi olmayan bir şirket +90 numaralara pazarlama şablonunu yalnızca kayıtlı izni olanlara gönderebilir. Kampanya başlatırken iki seçenek sunulur: **İYS'yi kurun (ücretsiz)** ya da **yalnızca izin verenlere gönderin**. Seçiminiz denetim kaydına yazılır.

## Retlerin İYS'ye bildirilmesi

Bir müşteri WhatsApp'ta pazarlama mesajlarını durdurduğunda (örneğin durdurma kelimelerinizden birini yazdığında) ve numarası +90 ile başlıyorsa, Messora bir **ret bildirimi** hazırlar ve size haber verir. Bildirimin son günü, reddin üzerinden **üç iş günü** sonrasıdır.

**Ayarlar › İYS** sayfasında üç yol seçebilirsiniz:

- **Onayımdan sonra:** Her bildirim onayınızı bekler; süresi bir iş gününe inince size yeniden haber verilir.
- **Otomatik:** Bildirimler geldikçe entegratörünüze gönderilir.
- **Messora bildirmesin:** Bildirimi kendiniz yaparsınız; Messora yine de her reddi size bildirir.

Gönderilemeyen bir bildirim üç denemeden sonra **başarısız** olarak işaretlenir ve size haber verilir; ayarları düzeltip yeniden onaylayabilirsiniz.

## Şablon kontrolleri ve kanıtlar

**Ayarlar › İYS** sayfası pazarlama şablonlarınızda ticari unvan, MERSİS numarası, ret yolu (örneğin "İptal için RET yazın") ve iletişim bilgisi eksik görünüyorsa bunu ipucu olarak gösterir; hiçbir şablonu engellemez. Aynı sayfadan seçtiğiniz dönem için izin kanıtlarını CSV olarak indirebilirsiniz; dosyada bağlantı bilgileriniz yer almaz.

## Messora'nın yapmadıkları

- İzin toplamaz ya da sizin yerinize izin kaydetmez,
- E-posta veya SMS izinlerini yönetmez,
- İzin metinlerinizin hukuken yeterli olduğunu doğrulamaz.

Entegratörünüzü bağlamak için [İleti Merkezi ile İYS bağlama](/help/iys-iletimerkezi) ya da [NetGSM ile İYS kontrolü](/help/iys-netgsm) rehberine bakın.
