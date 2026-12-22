---
title: "WhatsApp'ta yapay zeka ile müşteri hizmetleri: nereden başlamalı?"
seoTitle: "WhatsApp yapay zeka ile müşteri hizmetleri"
description: "WhatsApp yapay zeka ile müşteri hizmetleri: hangi işler devredilir, insana devir, sınırlar, veri gizliliği, 2026 servis ücretleri ve küçük başlama planı."
date: 2026-11-24
updated: 2026-12-04
translationKey: "ai-support"
tags: ["WhatsApp yapay zeka", "WhatsApp chatbot", "Müşteri hizmetleri"]
faq:
  - q: "WhatsApp'ta yapay zeka müşteri temsilcisinin yerini alır mı?"
    a: "Hayır. Yapay zeka tekrar eden soruları ve bilgi toplamayı üstlenir; emin olmadığı, hassas veya müşterinin insan istediği durumlarda konuşmayı bir temsilciye devreder. Meta da otomatik cevap kullanan işletmelerden insana hızlı ve açık bir yol sunmasını istiyor."
  - q: "Müşteri mesajları yapay zeka modellerinin eğitiminde kullanılır mı?"
    a: "Meta, WhatsApp platform verisinin model eğitiminde kullanılmasını yasaklıyor. OpenAI ve Anthropic, ticari API koşullarında API verisiyle model eğitmediklerini belirtiyor; Gemini'de bu güvence ücretli projeler için geçerli. Kullandığınız sağlayıcının güncel koşullarını okuyun."
  - q: "Yapay zekanın gönderdiği cevaplar Meta tarafında ücretli mi?"
    a: "Yapay zeka cevapları servis mesajıdır. 1 Ekim 2026'dan itibaren her numara için ayda 1.000 servis mesajı ücretsiz, aşan kısım ücretli. Buna ek olarak yapay zeka sağlayıcısının kendi kullanım maliyeti de vardır."
  - q: "Yapay zeka 24 saatlik pencere kapandıktan sonra yazabilir mi?"
    a: "Hayır. Pencere kapandıktan sonra serbest metin gönderilemez; yalnızca onaylı şablonlar kullanılabilir. Yapay zeka pencere içinde cevap verir, pencere kapanmışsa konuşma bir temsilciye veya şablonlu bir akışa devredilmelidir."
---

WhatsApp'ta yapay zeka denince akla iki uç geliyor: her şeyi çözen dijital çalışan ya da müşteriyi döngüye sokan bot. Gerçek, ikisinin arasında. İyi kurulmuş bir yapay zeka ajanı tekrar eden soruların büyük kısmını cevaplar, müşteriden gerekli bilgiyi toplar ve emin olmadığında konuşmayı ekibinize devreder.

Bu yazıda WhatsApp yapay zeka kullanımında neyin işe yaradığını, nerede sınır çizmeniz gerektiğini, veri gizliliğini, 2026 itibarıyla maliyetleri ve küçük başlamak için somut bir planı anlatıyoruz. Temel kavramlar için: [WhatsApp Business API nedir?](/what-is-whatsapp-business-api)

## Klasik chatbot ile yapay zeka ajanı arasındaki fark

| | Kural tabanlı chatbot | Yapay zeka ajanı |
|---|---|---|
| Nasıl çalışır? | Önceden tanımlı butonlar ve anahtar kelimeler | Müşterinin serbest metnini anlayıp cevap üretir |
| Güçlü yanı | Öngörülebilir, ucuz, hata yapmaz | Farklı ifadeleri anlar, doğal konuşur |
| Zayıf yanı | Menü dışındaki soruda tıkanır | Yanlış veya uydurma cevap riski; kontrol gerektirir |
| En uygun iş | Sabit akışlar: menü, randevu, sipariş sorgulama | Sık sorulan sorular, bilgi toplama, ilk karşılama |

Çoğu işletme için doğru cevap ikisinin birlikte kullanılması. Kesin akışlar (abonelikten çıkma, randevu iptali) kurallarla, serbest sorular yapay zekayla karşılanır.

## Yapay zekanın iyi yaptığı işler

### Sık sorulan sorular

Çalışma saatleri, şube adresleri, iade koşulları, kargo süreleri, fiyat listesi, ödeme seçenekleri. Bu soruların cevabı bellidir ve sizin yazdığınız bir bilgi metnine dayanır. Yapay zeka aynı soruyu yirmi farklı şekilde sorulduğunda da tanır.

### Sipariş ve randevu durumu

Müşteri "siparişim nerede?" diye sorduğunda yapay zeka sipariş numarasını ister, sisteminizden durumu sorgulayan bir otomasyonu tetikler ve cevabı iletir. Bunun için yapay zekanın sizin sisteminize bağlanan bir aksiyon çalıştırabilmesi gerekir; yalnızca metin üretmesi yetmez.

### Bilgi ve talep toplama (lead capture)

Emlak ofisine "satılık daire bakıyorum" yazan bir müşteriden bütçeyi, semti, oda sayısını ve iletişim bilgisini toplamak; kliniğe yazan birinden adını, şikayetini ve uygun gününü almak. Yapay zeka bu bilgileri sohbet içinde doğal şekilde sorar ve müşteri kartına kaydeder. Temsilci konuşmayı devraldığında baştan sormak zorunda kalmaz.

### Mesai dışı karşılama

Gece gelen mesaja "Sabah 9'da size dönüyoruz" demek yerine sorunun büyük kısmını cevaplamak ya da sabah temsilcinin işini kolaylaştıracak bilgiyi toplamak.

### Temsilciye öneri

Yapay zekanın doğrudan cevap vermesini istemediğiniz konularda, temsilciye cevap taslağı önermesi de değerli bir başlangıç. Temsilci taslağı düzenleyip gönderir; son karar insanda kalır.

## Yapay zekaya vermemeniz gereken işler

- **Tıbbi, hukuki ve finansal tavsiye.** Bir klinikte yapay zeka randevu alabilir, adres verebilir, hazırlık talimatı paylaşabilir. Teşhis veya tedavi önerisi vermemelidir.
- **Bilgi metninizde olmayan konular.** Kampanya koşulu, fiyat, stok gibi bilgileri yapay zekanın "tahmin etmesine" izin vermeyin.
- **Para iadesi, tazminat, istisna kararları.** Bu kararlar bir yetkiliye aittir.
- **Öfkeli veya hassas durumlar.** Şikayet, kayıp, sağlık sorunu, hukuki tehdit içeren konuşmalar insana gitmeli.
- **Hassas kimlik bilgisi toplamak.** Kart numarası, şifre gibi bilgileri WhatsApp'ta istemeyin.

## İnsana devretme: en önemli tasarım kararı

Meta'nın Business Messaging Policy'si, otomatik cevap kullanan işletmelerden müşteriye **hızlı, açık ve doğrudan** bir insana ulaşma yolu sunmasını istiyor. Bu hem kural hem de iyi müşteri deneyiminin temeli.

İyi bir devir sistemi şu durumlarda konuşmayı temsilciye aktarır:

1. **Müşteri insan istediğinde.** "Temsilciyle görüşmek istiyorum", "canlı destek", "gerçek biri var mı" gibi ifadeler. Bu kural kapatılamamalı.
2. **Yapay zeka emin olmadığında.** Cevabın güven düzeyi belirlediğiniz eşiğin altındaysa.
3. **Kritik bir konu algılandığında.** Şikayet, iade, iptal, sağlık sorunu gibi sizin tanımladığınız konular.
4. **Cevap bulunamadığında.** Bilgi metninde karşılığı yoksa.
5. **İzin verilmeyen bir eylem gerektiğinde.** Yapay zekanın yetkisi dışında kalan bir işlem.
6. **Teknik bir hata olduğunda.** Sağlayıcıya ulaşılamadığında konuşma sessizce kalmamalı.

Devir anında temsilcinin şunları görmesi işini hızlandırır: konuşmanın kısa özeti, müşterinin ne istediği, yapay zekanın topladığı bilgiler ve önerilen sonraki adım. Müşteriye de kısa bir mesajla durumu söylemek iyi olur: "Sizi bir temsilcimize aktarıyorum, en kısa sürede dönecek."

## Sınırlar ve kalite kuralları

### Tek doğruluk kaynağı

Yapay zekanın bilgisi, ona verdiğiniz talimat ve bilgi metniyle sınırlı olmalı. Talimata şunu açıkça yazın: "Yalnızca aşağıdaki bilgilere dayanarak cevap ver. Bilmediğin bir konuda tahmin yürütme, bir temsilciye aktar." Fiyat, kampanya ve stok gibi sık değişen bilgileri güncel tutmak sizin sorumluluğunuzda; yapay zeka eski bilgiyi aynı güvenle tekrarlar.

### Ton

Markanızın dilini tarif edin: "Siz diye hitap et, kısa cümleler kur, emoji kullanma, en fazla üç cümleyle cevap ver." WhatsApp'ta uzun paragraflar okunmaz.

### Yapay zeka olduğunu söyleyin

Müşterinin bir yapay zekayla konuştuğunu bilmesi güveni artırır. İlk mesajda kısa bir açıklama yeterli: "Merhaba, ben Kaya Mobilya'nın dijital asistanıyım. Bir temsilciyle görüşmek isterseniz yazmanız yeterli." Müşteri sorarsa dürüst cevap verilmeli.

### Test edin

Canlıya almadan önce gerçek müşteri sorularından oluşan bir listeyle deneyin: sık sorular, tuzak sorular ("bana indirim yapar mısın?"), kızgın bir müşteri, insan isteyen bir müşteri, konu dışı bir soru. Her sürüm değişikliğinde aynı listeyi tekrar çalıştırın.

## İyi bir talimat metni nasıl yazılır?

Yapay zeka ajanının kalitesini en çok etkileyen şey, model seçimi değil talimat metnidir. İyi bir talimat beş bölümden oluşur.

**1. Rol ve kapsam.** "Kaya Mobilya'nın WhatsApp müşteri asistanısın. Ürünler, teslimat, montaj, iade ve şube bilgileri hakkında soruları cevaplarsın."

**2. Bilgi.** Çalışma saatleri, şube adresleri, teslimat süreleri, iade koşulları, sık sorulan soruların cevapları. Madde madde ve güncel.

**3. Yasaklar.** "Fiyat pazarlığı yapma, indirim sözü verme. Stokta olup olmadığını bilmediğin ürün için 'var' deme. Bilgi metninde olmayan bir konuda tahmin yürütme."

**4. Devir koşulları.** "Müşteri şikayetçiyse, iade veya iptal istiyorsa, ödeme sorunu yaşıyorsa ya da bir temsilci istiyorsa konuşmayı devret."

**5. Üslup.** "Siz diye hitap et. Kısa cevap ver, en fazla üç cümle. Emoji kullanma. Bir seferde tek soru sor."

Bir örnek konuşma, talimatın nasıl işlediğini gösterir:

> Müşteri: Merhaba, köşe takımını Ankara'ya gönderiyor musunuz?
>
> Asistan: Merhaba, evet, Ankara'ya teslimat yapıyoruz. Köşe takımlarında teslimat genellikle 7-10 iş günü sürüyor ve montaj ücretsiz. Hangi modelle ilgileniyorsunuz?
>
> Müşteri: Bir de taksit var mı, bana özel indirim yapabilir misiniz?
>
> Asistan: Kredi kartına taksit seçeneklerimiz var. Özel indirim konusunda bir satış temsilcimiz size yardımcı olabilir; sizi şimdi aktarıyorum.

İkinci cevapta asistan bildiği bilgiyi verdi, yetkisi dışındaki konuyu (indirim) insana bıraktı. Temsilci konuşmayı devraldığında müşterinin Ankara'da olduğunu ve köşe takımıyla ilgilendiğini zaten görür.

### Bilgi metnini güncel tutmak

Kampanya değiştiğinde, yeni şube açıldığında veya teslimat süresi uzadığında bilgi metnini aynı gün güncelleyin. Bunu bir kişinin sorumluluğuna verin. Haftalık devir nedenlerini okurken "bilgi eksikti" diye devredilen konuşmalar, metne neyin eklenmesi gerektiğini doğrudan gösterir.

## Veri gizliliği

Yapay zeka kullandığınızda müşterinin mesajları seçtiğiniz yapay zeka sağlayıcısına gönderilir. Bu yüzden üç soruyu cevaplamanız gerekir.

**1. Veriler model eğitiminde kullanılıyor mu?**

- Meta, WhatsApp Business koşullarında WhatsApp platform verisinin herhangi bir modeli eğitmek için kullanılmasını yasaklıyor.
- **OpenAI**, API verisiyle varsayılan olarak model eğitmediğini belirtiyor; istekler `store: false` ile gönderildiğinde cevap sonradan erişim için saklanmıyor.
- **Anthropic**, ticari koşulları kapsamında API verisiyle model eğitmediğini belirtiyor.
- **Google Gemini**, faturalandırması açık (ücretli) projelerin istemlerini model geliştirmede kullanmadığını belirtiyor; ücretsiz katmandaki anahtarlar için bu güvence yok. Ücretli bir projenin anahtarını kullanın.
- **DeepSeek** için istek başına bir saklama ayarı yok; bağlamadan önce koşullarını inceleyin.

Bu koşullar sağlayıcılar tarafından değiştirilebilir; kullandığınız sağlayıcının güncel veri politikasını kontrol edin.

**2. Müşteriyi bilgilendirdiniz mi?**

KVKK aydınlatma metninizde, mesajların bir yapay zeka sağlayıcısı tarafından işlendiğini ve bu verilerin yurt dışına aktarılabileceğini belirtin. Yasal çerçeve için [WhatsApp toplu mesaj ve yasal çerçeve](/blog/whatsapp-bulk-messaging-legal-framework) yazımızdaki KVKK bölümüne bakabilirsiniz.

**3. Yapay zeka ne kadar bilgi topluyor?**

Yalnızca ihtiyacınız olan alanları toplayın: ad, e-posta, şehir, talep türü. Sağlık bilgisi gibi özel nitelikli verileri yapay zekaya toplatmayın.

## Maliyet: iki ayrı kalem

### Meta tarafı: servis mesajları

Yapay zekanın müşteriye gönderdiği cevaplar **servis mesajı** sayılır ve yalnızca müşterinin son mesajından sonraki 24 saat içinde gönderilebilir. 1 Ekim 2026'dan itibaren:

- Her işletme numarası ayda 1.000 servis mesajını ücretsiz gönderebiliyor.
- Bu kotayı aşan servis mesajları ücretli. Türkiye'de bu ücret fayda mesajı fiyatından, yaklaşık 0,0009 USD (Meta'nın güncel fiyat sayfasından doğrulayın).

Örneğin bir numaradan ayda 6.000 yapay zeka cevabı gönderiliyorsa, 5.000 mesaj ücretli olur: 5.000 × 0,0009 = 4,5 USD. 1 USD = 50,5 TL varsayımıyla yaklaşık 227 TL. Tutar küçük ama sıfır değil; yapay zekanın gereksiz uzun konuşmalar yapmaması bu yüzden de önemli. Ayrıntılar için [Meta WhatsApp ücretleri 2026 rehberi](/blog/whatsapp-pricing-2026-guide).

### Yapay zeka sağlayıcısı tarafı

Her cevap, sağlayıcıya gönderilen ve alınan metin miktarına (token) göre ücretlendirilir. Uzun talimatlar, uzun konuşma geçmişi ve büyük modeller maliyeti artırır. Aylık bir bütçe sınırı koymak ve sınıra ulaşıldığında konuşmaları insana devretmek, sürpriz faturayı önler.

### 24 saatlik pencere

Müşteri son mesajını 24 saatten önce yazdıysa yapay zeka serbest metinle cevap veremez. Bu durumda konuşma bir temsilciye devredilmeli veya onaylı bir şablonla yeniden başlatılmalı. Pencere kapanmadan önce müşteriye hatırlatma göndermek de bir seçenek.

## Küçük başlayın: 30 günlük plan

**1. hafta: Kapsamı seçin.** Tek bir numara ve tek bir yapay zeka profiliyle başlayın. En sık gelen 20 soruyu çıkarın, cevaplarını yazın. Kapsam dışı konuları ve kritik konuları listeleyin.

**2. hafta: Öneri modunda çalıştırın.** Yapay zeka müşteriye doğrudan yazmasın; temsilciye taslak önersin. Temsilcilerin taslakları ne sıklıkla değiştirmeden gönderdiğine bakın.

**3. hafta: Sınırlı otomatik cevap.** Mesai dışı saatlerde veya belirli konularda otomatik cevabı açın. Devir kurallarını sıkı tutun.

**4. hafta: Ölçün ve karar verin.** Şu metriklere bakın:

| Metrik | Ne anlatır? |
|---|---|
| Devir oranı (insana aktarılan / yapay zekanın yürüttüğü konuşma) | Yapay zekanın kapsamı ne kadar karşıladığı |
| Devir nedenleri | Hangi bilgilerin eksik olduğu |
| İlk cevap süresi | Müşterinin ne kadar beklediği |
| Müşterinin insan isteme sıklığı | Güvenin ve cevap kalitesinin işareti |
| Yapay zeka maliyeti | Konuşma başına harcama |

Hedef rakam koymadan önce kendi başlangıç değerlerinizi ölçün; sektörünüze ve soru tiplerinize göre makul devir oranı çok değişir. İlk ayın sonunda karar vermeniz gereken asıl soru şu: yapay zeka, temsilcilerinizin zamanını müşteri deneyimini bozmadan geri kazandırıyor mu?

Devir nedenlerini haftalık okuyun ve bilgi metnini güncelleyin. Devir oranının zamanla düşmesi, ama "müşteri insan istedi" devirlerinin hızla cevaplanması iyi bir işarettir.

## Sık yapılan hatalar

- **İlk günden her şeyi otomatik açmak.** Öneri modunda birkaç hafta geçirmeden müşteriye doğrudan cevap veren bir ajan, hataları müşteriye ilk siz fark etmeden gösterir.
- **Devri zorlaştırmak.** "Temsilci" yazan müşteriyi tekrar menüye döndürmek güveni en hızlı kaybettiren davranıştır.
- **Bilgi metnini bir kez yazıp unutmak.** Fiyat ve kampanya değiştiğinde yapay zeka eski bilgiyi aynı özgüvenle tekrarlar.
- **Uzun cevaplar.** WhatsApp'ta kısa ve tek konulu mesajlar okunur; uzun paragraflar hem okunmaz hem de maliyeti artırır.
- **Ölçmemek.** Devir oranı, devir nedenleri ve maliyet izlenmezse ajanın işe yarayıp yaramadığı bilinmez.
- **Yapay zekayı pazarlama için kullanmak.** Servis penceresi müşterinin sorusuna cevap vermek içindir; yapay zekanın pencere içinde kendiliğinden kampanya önermesi müşteriyi rahatsız edebilir ve onay kurallarıyla çelişebilir.

## Messora'nın yaklaşımı

Messora'da [yapay zeka ajanları](/features/ai-agents) her WhatsApp numarası için bir **yapay zeka profili** ile çalışır. Yapay zeka hazır gelen Messora AI ile çalışır; Kurumsal planda kendi OpenAI, Anthropic, Google Gemini veya DeepSeek anahtarınızı bağlayıp sağlayıcıyı siz seçebilirsiniz. Profilde talimatları, otomatik cevap ya da yalnızca öneri modunu, devir kurallarını, toplanacak bilgileri ve yapay zekanın yapabileceği işlemleri belirlersiniz. Müşteri insan istediğinde devir her zaman açıktır ve kapatılamaz; temsilci, konuşmanın özetini ve toplanan bilgileri görerek devralır. "Sen bakarken AI cevapladı; emin olmadığında sana devretti."

Kullanım ekranında devir oranını, maliyeti ve cevaplanan konuşmaları görürsünüz; böylece yapay zekanın işe yarayıp yaramadığını tahminle değil, rakamla değerlendirirsiniz. [Ekip gelen kutusu](/features/team-inbox) ile birlikte nasıl çalıştığını görmek için [demo talep edebilirsiniz](/demo).
