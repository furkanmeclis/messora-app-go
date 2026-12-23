---
title: "Departmanlar: görüşmeleri doğru ekibe yönlendirin"
seoTitle: "WhatsApp departmanları: yönlendirme ve aktarım | Messora"
description: "Messora'da satış, destek ve muhasebe departmanları kurun: görüşmeleri numaraya, etikete ya da yapay zekâya göre yönlendirin, ekipler arasında aktarın."
category: "inbox"
order: 3
updated: 2026-12-23
howto:
  name: "Messora'da departmanlar nasıl kurulur"
  steps:
    - "Market'te Departmanlar paketini açın, istediğiniz parçaları seçip kurun."
    - "Departmanlar sayfasında Kurulumu aç'a tıklayın."
    - "Departmanlarınızı, üyelerini ve liderlerini ekleyin."
    - "Varsayılan departmanı ve yönlendirme yöntemlerini seçin."
    - "Bitir ve açık görüşmeleri yerleştir'e tıklayın."
faq:
  - q: "Departman üyeleri diğer departmanların görüşmelerini görür mü?"
    a: "Hayır. Üyeler kendi departmanlarının ve kendilerine atanan görüşmeleri görür. Bütün görüşmeleri okuma yetkisi olan roller hepsini görmeye devam eder."
  - q: "Hiçbir kural eşleşmezse görüşme nereye gider?"
    a: "Varsayılan departmana. Bu departmanı kurulumda seçer, sonra Departmanlar sayfasındaki Şirket ayarları bölümünden değiştirirsiniz."
  - q: "Departmanlar eklentisini kaldırırsam verilerim silinir mi?"
    a: "Hayır. Departmanlar, üyeler, kurallar, talepler ve notlar saklanır. Gelen kutusu eskisi gibi çalışır; yeniden kurduğunuzda her şey kaldığı yerden devam eder."
---

Departmanlar, ortak gelen kutusunu ekiplere böler: satış, destek, muhasebe gibi. Her görüşme en fazla bir departmanda olur, o departmanın üyeleri yanıtlar ve başka ekipler görmez. Departmanlar her planda ücretsizdir.

## Paketi kurma

**Market → Departmanlar** sayfasını açın. Paketin dört parçası vardır; **Departmanlar** temel parçadır, diğerlerini ihtiyacınıza göre seçersiniz:

| Parça | Ne ekler |
|---|---|
| **Departmanlar** | Departmanlar, üyeler, yönlendirme, aktarım ve kişi durumu |
| **Talepler** | Takip gerektiren işler için numaralı talepler. Bkz. [Talepler](/help/tickets) |
| **Notlar** | Departmana özel notlar ve `@kod` ile departmandan bahsetme |
| **SLA** | Yanıt ve çözüm hedefleri, süre dolmadan uyarılar |

Kurulum için eklenti yönetme yetkisi gerekir ([Market](/help/market)). Kurmak tek başına hiçbir şeyi değiştirmez: gelen kutusu, aşağıdaki sihirbaz bitene kadar eskisi gibi çalışır.

## Kurulum sihirbazı

**Departmanlar** sayfasında **Kurulumu aç**'a tıklayın:

1. **Yapay zekâ yanıtı**: yapay zekâ departmanlarda yanıt versin mi, yoksa yalnızca kişiler mi yanıtlasın?
2. **Departmanlar**: her departmana bir ad ve kısa bir kod verin. Açıklamayı boş bırakmayın; yapay zekâ ile yönlendirme departman seçerken bunu okur.
3. **Üyeler**: her departmanda kimlerin çalıştığını seçin. Her departmanın en az bir **Lider**'i olmalıdır. Bir kişi birden fazla departmanda olabilir.
4. **Varsayılan**: hiçbir kural eşleşmediğinde görüşmelerin gideceği departman.
5. **Yönlendirme**: yeni görüşmelerin departmanını nasıl bulacağı.
6. **Gözden geçir**: **Bitir ve açık görüşmeleri yerleştir** ile departmanları açın.

Açık görüşmeler numara ve etiket kurallarınıza göre, kalanlar varsayılan departmana yerleştirilir. Kapalı görüşmelere dokunulmaz.

## Yönlendirme nasıl çalışır?

Yeni bir görüşme açık yöntemlerden sırayla geçer. İlk eşleşme onu yerleştirir. Sırayı ve yöntemleri **Departmanlar** sayfasındaki **Yönlendirme** bölümünden değiştirirsiniz.

- **Yazılan numaraya göre**: her numaranız bir departmana gidebilir.
- **Kişinin etiketlerine göre**: listede eşleşen ilk etiket kazanır.
- **Yapay zekâ ile**: mesaj ve departman açıklamaları okunur. Güven, seçtiğiniz eşiğin altındaysa sıradaki yöntem karar verir.
- **Kendi sınıflandırıcınızla**: sizin servisiniz bir departman koduyla yanıt verir. Teknik ayrıntılar [API dokümantasyonundadır](/help/api-keys-and-webhooks).

Bir kampanyaya gelen yanıtı da doğrudan bir departmana gönderebilirsiniz. Yönlendirme sürerken görüşmede **Yönlendiriliyor…** yazar.

## Görüşmeyi kim yanıtlar?

Departmanın **Atama** ayarı bunu belirler:

- **Ortak havuz**: üyeler görüşmeyi **Üstlen** ile kendileri alır.
- **Sırayla**: sıradaki müsait üyeye verilir.
- **En az meşgul olana**: açık görüşmesi en az olan müsait üyeye verilir.

**Üye başına açık görüşme** ile bir sınır koyabilirsiniz. Üst çubuktaki **Durumum** da önemlidir: **Meşgul** ya da **Molada** olan üyelere otomatik atama yapılmaz. Kimse müsait değilse görüşme havuzda bekler ve biri müsait olunca atanır.

## Başka departmana aktarma

Görüşmede **Aktar**'ı seçin, departmanı ve isterseniz kişiyi belirleyin, yeni ekibin okuyacağı kısa bir not yazın. Aktarımdan sonra eski tarafın ne göreceğini **Şirket ayarları → Aktarımdan sonra** belirler: hiçbir şey, aktaran kişiye salt okunur erişim ya da eski departmana salt okunur erişim.

## Şablonlar ve departmanlar

Departmanlar açıkken bir şablonu hangi departmanların kullanabileceğini siz seçersiniz. Yeni şablon oluştururken **Departmanlar** alanını doldurun ya da var olan bir şablonu açıp departmanlarını değiştirin. Departman seçilmemiş bir şablonu yalnızca sahip ve yöneticiler görür. Sahip ya da yönetici olmayan, şablon oluşturma yetkili üyelerin şablonları önce şirket içi onaya gider; onaylanmadan Meta'ya gönderilmez. Bkz. [Mesaj şablonları](/help/message-templates).

## Departmanı arşivleme

Kapanan bir ekibi silmek yerine **Departmanı arşivle**'yi kullanın: açık görüşmeleri ve talepleri seçtiğiniz departmana taşınır, geçmiş ve raporlar korunur. Yalnızca hiç görüşme ya da talep barındırmamış bir departman silinebilir. Varsayılan departmanı arşivlerken varsayılanlık, seçtiğiniz departmana geçer.

## İlgili yazılar

- [Ekip gelen kutusu](/help/team-inbox)
- [Talepler](/help/tickets)
- [Roller ve yetkiler](/help/roles-and-permissions)
