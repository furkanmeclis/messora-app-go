---
title: "AI bilgi bankası: web sitenizi, dosyalarınızı ve yanıtlarınızı ekleyin"
seoTitle: "AI bilgi bankası nasıl kurulur | Messora"
description: "Messora AI bilgi bankasına web sitenizi, PDF, Word ve metin dosyalarınızı, soru ve yanıtlarınızı ekleyin; okunan metni görün, yenileyin, sorunları giderin."
category: "ai"
order: 3
updated: 2026-12-24
howto:
  name: "AI bilgi bankasına nasıl kaynak eklenir"
  steps:
    - "Market'ten AI bilgi bankası eklentisini kurun."
    - "Kenar çubuğunda Bilgi bankası'nı açıp Kaynak ekle'ye tıklayın."
    - "Web sitesi, Dosya ya da Sorular ve yanıtlar türünü seçin."
    - "Web sitesi için adresi yazın ve okunacak sayfaları görmek için Önizle'ye tıklayın."
    - "Ekle ve oku'ya tıklayın, ardından kaynağı açıp okunan metni kontrol edin."
faq:
  - q: "Taranmış bir PDF ekleyebilir miyim?"
    a: "Hayır. Taranmış belgede metin değil, metnin resmi bulunur. Messora okunabilir metin bulunamadığını söyler; gerçek metin içeren bir sürüm ekleyin ya da içeriği soru ve yanıt olarak yazın."
  - q: "Yenileme sırasında web sitem kapalıydı. İçeriğim silindi mi?"
    a: "Hayır. Site yanıt vermediğinde daha önce okunan metin kalır. Metin, yalnızca site bir sayfanın kaldırıldığını ya da okunamayacağını açıkça bildirdiğinde silinir."
  - q: "İçeriğim bir AI sağlayıcısına gönderiliyor mu?"
    a: "Bu sürümde gönderilmiyor: içerik yalnızca toplanır ve okunur. Eklentinin Market'teki gizlilik bilgileri, neyin nereye gönderildiğini her zaman gösterir."
---

Bilgi bankası, yapay zekânızın bilmesi gerekenleri tek yerde toplar: web siteniz, dosyalarınız ve müşterilerinizin sorduğu sorular ile verilmesini istediğiniz yanıtlar.

> **Not:** Bu sürüm içeriğinizi toplar ve okur. AI profilleriniz bir sonraki sürümle bu içerikten yanıt vermeye başlar. O zamana kadar önemli bilgileri profilin talimatlarında tutun; bkz. [AI ajanları](/help/ai-agents).

## Başlamadan önce

Bilgi bankası, **AI ajanları** eklentisini gerektiren ücretsiz bir eklentidir. **Market → AI bilgi bankası** sayfasından kurun. **Sahip**, **Yönetici** ve **Müdür** rolleri görebilir ve değiştirebilir.

## Kaynak ekleme

Kenar çubuğunda **Bilgi bankası**'nı açın ve **Kaynak ekle**'ye tıklayın.

### Web sitesi

1. Adresi yazın; örneğin yardım ya da kargo sayfanızın adresi.
2. **Sitenin tamamı** ya da **Yalnızca bu sayfa** seçeneğini belirleyin. Sitenin tamamı, bu adresteki ve altındaki sayfalardır; site haritasından ya da bağlantılardan bulunur.
3. **En fazla sayfa** sayısını ve sitenin ne sıklıkta yeniden okunacağını ayarlayın: **Her gün**, **Her hafta**, **Her ay** ya da **Yalnızca ben yenileyince**.
4. **Önizle**'ye tıklayın: kaç sayfanın okunacağını, hangileri olduğunu ve ilk sayfanın nasıl okunduğunu görürsünüz.
5. **Ekle ve oku**'ya tıklayın.

### Dosya

En fazla 20 MB boyutunda bir PDF, Word (DOCX), TXT ya da Markdown dosyası bırakın. Dosya değiştiğinde eski kaynağı silip yeni dosyayı ekleyin.

### Sorular ve yanıtlar

Listeye bir ad verip **Listeyi oluştur**'a tıklayın. Ardından soruları **Soru ekle** ile tek tek ya da **CSV içe aktar** ile toplu ekleyin: ilk sütun soru, ikinci sütun yanıttır. Listede zaten olan bir sorunun yanıtı güncellenir.

> **İpucu:** Soruları müşterilerinizin sorduğu gibi yazın. Her soru için kısa ve net tek bir yanıt en iyi sonucu verir.

## Okunan metni kontrol etme

Messora'nın her sayfadan okuduğu metni görmek için kaynağı açın. Önemli bir bilgi eksikse büyük olasılıkla bir görselin içindedir ya da sayfaya bir betikle eklenmiştir; onu soru ve yanıt olarak ekleyin.

| Durum | Anlamı |
|---|---|
| **Bekliyor** | Kaynak sırada |
| **Okunuyor** | Messora kaynağı okuyor; sayfa kendiliğinden güncellenir |
| **Hazır** | Okundu; okunamayan sayfalar **Sorunlu olanlar** altında listelenir |
| **Başarısız** | Hiçbir şey okunamadı; nedeni yanında yazar |

## Sık karşılaşılan sorunlar

- **Site otomatik okumaya izin vermiyor (robots.txt).** Site sizinse robots.txt dosyasında `MessoraBot`'a izin verin.
- **Okunabilir metin bulunamadı.** Dosya taranmış bir belgedir ya da sayfa yalnızca betiklerle oluşturulur.
- **Dosya parola korumalı.** Parolasız hâlini yükleyin.
- **Planınızın sayfa ya da metin sınırına ulaşıldı.** Kullanımınızı sayfanın üst kısmında görürsünüz. Artık gerekmeyen kaynakları silin ya da daha büyük bir plan seçin; bkz. [Faturalama ve planlar](/help/billing-and-plans).

## Ne eklemeli, ne eklememeli

Yalnızca kullanma hakkınız olan ve müşterilerin görebileceği içeriği ekleyin; kişisel veri, parola ya da şirket içi belge eklemeyin. Eski fiyatlar ve süresi dolmuş kampanyalar yanlış yanıtlara yol açar; bunları silin.

## Silme

Bir kaynağı silmek, ondan okunan her şeyi ve saklanan dosyasını siler. Eklentiyi duraklatmak içeriğinizi korur; kaldırmak ise tamamını siler. Silinen içerik geri getirilemez.
