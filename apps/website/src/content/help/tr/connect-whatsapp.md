---
title: "WhatsApp Business hesabını Messora'ya bağlama"
seoTitle: "WhatsApp Business hesabını bağlama"
description: "WhatsApp Business hesabınızı Meta ile bağlan ya da kendi Meta uygulamanızla Messora'ya bağlayın: Meta'nın istedikleri, PIN, test ve bağlantıyı kesme."
category: "whatsapp"
order: 1
updated: 2026-12-24
howto:
  name: "WhatsApp Business hesabı Meta ile bağlan yöntemiyle nasıl bağlanır"
  steps:
    - "Ayarlar → Kanallar → WhatsApp bağlantısı sayfasını açın."
    - "Verdiğiniz izinleri okuyun ve iki adımlı doğrulama PIN'i için bir seçenek belirleyin."
    - "Meta ile bağlan düğmesine tıklayın ve açılan Meta penceresinde Facebook ile giriş yapın."
    - "İşletme portföyünüzü, WhatsApp Business hesabınızı ve numaranızı seçin ya da oluşturun."
    - "Numarayı SMS ya da sesli aramayla gelen kodla doğrulayıp pencereyi tamamlayın."
    - "Messora'nın bağlantı adımlarını bitirmesini bekleyin ve gösterilen PIN'i güvenli bir yere kaydedin."
faq:
  - q: "Meta ile bağlan seçeneği neden Yakında görünüyor?"
    a: "Bu yöntem Messora'nın Meta uygulaması üzerinden çalışır ve platformda açık olduğunda kullanılabilir. Kapalıysa kendi Meta uygulamanızla bağlanabilirsiniz; bu yöntem her zaman kullanılabilir."
  - q: "Numaram şu an WhatsApp Business uygulamasında. Bağlayabilir miyim?"
    a: "Evet, ama numara artık telefonunuzdaki uygulamada çalışmaz: bir numara yalnızca tek yerde kullanılır. Numarayı Messora'ya bağlamak için önce telefonunuzdaki WhatsApp uygulamasında o numaranın hesabını silmeniz gerekir. Bundan sonra numara uygulamada çalışmaz; WhatsApp telefonunuzdaki sohbetleri ve yedeğini de siler. Size gereken sohbetleri önce dışa aktarın. Uygulamayı kullanmaya devam etmek istiyorsanız ikinci bir numara bağlayın: SMS ya da arama alabilen bir sabit hat veya yeni bir SIM yeterlidir. Aynı numarayı uygulamada ve Messora'da birlikte kullanma seçeneğini henüz sunmuyoruz."
  - q: "Bağlantıyı kesersem konuşmalarım silinir mi?"
    a: "Hayır. Meta ile bağlan yöntemiyle bağlı bir hesabın bağlantısını kestiğinizde konuşmalar ve geçmiş kalır; hesap yalnızca gönderim yapmaz ve olay almaz."
---

Messora, WhatsApp Business Platform (Cloud API) üzerinde çalışır. Mesaj gönderip alabilmek için Meta'daki WhatsApp Business hesabınızı (WABA) çalışma alanınıza bağlarsınız. İki yöntem vardır: **Meta ile bağlan** (önerilen) ve **Kendi Meta uygulamanız**.

Bağlantı ayarları **Ayarlar → Kanallar → WhatsApp bağlantısı** sayfasındadır. Bu sayfayı açmak için kanalları yönetme yetkisi gerekir (sahip ve yönetici). Aynı adıma kurulum sihirbazının **WhatsApp** adımından da ulaşabilirsiniz.

{{shot:meta-connect|WhatsApp bağlantısı sayfasında bağlantı yöntemleri ve Meta ile bağlan kartı.}}

## Hangi yöntemi seçmeliyim?

| | Meta ile bağlan | Kendi Meta uygulamanız |
|---|---|---|
| Meta uygulaması gerekir mi? | Hayır | Evet, siz oluşturursunuz |
| App ID, App secret, token | Gerekmez | Siz girersiniz |
| Webhook ayarı | Gerekmez | Uygulamanızda siz yaparsınız |
| Ne zaman kullanılır | Çalışma alanınızda açık olduğunda | Her zaman |

**Bağlantı yöntemi** kartında Messora Tech Provider seçeneği **Yakında** olarak görünüyorsa bu yöntem henüz açık değildir; kendi Meta uygulamanızla bağlanın.

## Başlamadan önce gerekenler

- Meta'da bir **işletme portföyü** (Business Manager) ve içinde yönetici yetkiniz. Yoksa Meta penceresinde oluşturabilirsiniz.
- WhatsApp ile kullanılacak bir **telefon numarası**. Numara SMS ya da sesli arama ile doğrulama kodu alabilmelidir; sabit hat da olur.
- Müşterilerinizin göreceği bir **görünen ad**. Meta görünen adı ayrıca inceler; bkz. [Telefon numaraları ve görünen ad](/help/phone-numbers-and-display-name).

> **Numaranız şu an WhatsApp uygulamasında mı?** Bir numara yalnızca tek yerde çalışır. Messora'ya bağlamak için önce uygulamadaki hesabı silmeniz gerekir; numara uygulamada artık çalışmaz, WhatsApp sohbetleri ve yedeğini de siler. Size gereken sohbetleri önce dışa aktarın (sohbette menü → **Sohbeti dışa aktar**); dışa aktarılan sohbet okunabilir ama geri yüklenemez. Uygulamayı kullanmaya devam etmek istiyorsanız ikinci bir numara bağlayın.

## Meta ile bağlan

1. **Ayarlar → Kanallar → WhatsApp bağlantısı** sayfasında **Meta ile bağlan** kartını bulun.
2. **Messora'ya verdiğiniz izinler** bölümünü okuyun: seçtiğiniz WhatsApp Business hesabını yönetmek (numaralar, şablonlar, ayarlar ve webhook'lar), numaralarından mesaj gönderip almak ve pencerede seçtiğiniz işletme portföyünü yalnızca paylaştığınız varlıklarla sınırlı olarak okumak.
3. **İki adımlı doğrulama PIN'i** için seçim yapın. Meta numarayı 6 haneli bir PIN ile kaydeder:
   - Numaranın zaten bir PIN'i varsa **Kendi PIN'imi kullanayım** deyip onu girin.
   - Yoksa **Messora seçsin (sonrasında bir kez gösterilir)** seçeneğini bırakın.
4. **Meta ile bağlan** düğmesine tıklayın. Meta'nın penceresi açılır; tarayıcınız açılır pencereleri engelliyorsa izin verin.
5. Meta penceresinde Facebook ile giriş yapın, ardından:
   - işletme portföyünüzü seçin ya da oluşturun,
   - WhatsApp Business hesabınızı seçin ya da oluşturun,
   - görünen adı ve numarayı girin ya da WhatsApp Business hesabınızda kayıtlı bir numarayı seçin (WhatsApp uygulamasında kullandığınız numarayı girmeden önce [yukarıdaki uyarıyı](#başlamadan-önce-gerekenler) okuyun),
   - numarayı SMS ya da sesli aramayla gelen kodla doğrulayın,
   - pencereyi tamamlayın.
6. Messora adımları sırayla yapar ve ilerlemeyi gösterir: **Meta'nın verdiği izinleri kontrol et**, **Hesabı bu çalışma alanına ayır**, **Hesabın webhook'larını almaya başla**, **Numarayı kaydet**, **Hesabı etkinleştir**.

{{shot:meta-connected|Meta ile bağlantı tamamlandıktan sonra bağlanan hesap ve tek seferlik gösterilen PIN.}}

Bitince "{hesap} bağlandı." mesajı çıkar ve hesap **Messora'nın Meta uygulamasıyla bağlı hesaplar** listesinde görünür. PIN'i Messora seçtiyse bu ekranda **bir kez** gösterilir: **PIN'i kopyala** ile alıp güvenli bir yere kaydedin. Numarayı ileride başka bir sağlayıcıya taşırken gerekir.

> **Önemli:** Bir WhatsApp Business hesabı yalnızca bir Messora çalışma alanına ve tek yöntemle bağlı olabilir. Başka bir çalışma alanına bağlı hesap reddedilir.

### Bir adım başarısız olursa

Bağlantı durduğu adımda bekler ve kart nedenini gösterir:

- **Tekrar dene** aynı adımı yeniden çalıştırır; önceki adımlar tekrarlanmaz.
- Meta penceresinden gelen kod kısa süre geçerli ve tek kullanımlıktır. Süresi dolduysa **Meta ile yeniden bağlan** yeterlidir.
- Numara kaydı PIN yüzünden reddedildiyse numaranın mevcut PIN'ini girip tekrar deneyin.
- **Vazgeç** yarım kalan bağlantıyı geri alır.

Kendi Meta uygulamanızla bağlı bir hesabı bu yönteme taşımak istiyorsanız önce o hesabı **Kanallar** sayfasında **Devre dışı bırak**'ın (geçmişi korunur), sonra Meta ile bağlanın; bağlantı aynı hesabı devralır.

## Kendi Meta uygulamanızla bağlanma

Bu yöntemde Meta for Developers'ta kendi uygulamanızı oluşturur ve bilgilerini Messora'ya girersiniz. Sayfadaki **Kendi Meta uygulamanızı bağlayın** adımları aynı sırayı izler:

1. **Meta uygulaması oluşturun:** [Meta for Developers](https://developers.facebook.com/apps) üzerinde Business türünde bir uygulama oluşturup WhatsApp ürününü ekleyin. App ID ve App secret, App settings → Basic sayfasındadır.
2. **System User token'ı oluşturun:** Meta İşletme Ayarları → Sistem kullanıcıları bölümünde Yönetici rolünde bir sistem kullanıcısı ekleyin, uygulamanızı ve WhatsApp hesabınızı atayın; `whatsapp_business_messaging` ve `whatsapp_business_management` izinleriyle, süresi "Hiçbir zaman" dolmayan bir token üretin.
3. **Bilgileri girin:** **Hesap bağla** ile ad, WhatsApp Business Hesap ID, erişim token'ı, App ID ve App secret'ı girin. Messora bunları kaydetmeden önce Meta ile doğrular; gizli bilgiler şifrelenerek saklanır ve bir daha gösterilmez.
4. **Uygulamanızda webhook'u ayarlayın:** Sayfadaki **Geri çağırma adresi (Callback URL)** ve **Doğrulama token'ı (Verify token)** değerlerini uygulamanızın WhatsApp → Configuration → Webhook bölümüne girip "Verify and save" deyin; listelenen alanlara (en az `messages`) abone olun.
5. **Bağlantıyı test edin:** **Bağlantıyı test et** token'ı, telefon numaralarını, webhook aboneliğini, Meta'nın numaraların mesajlarını nereye gönderdiğini ve webhook'ların gelip gelmediğini kontrol eder. Mesajlarınız iletildiği hâlde hiç müşteri mesajı gelmiyorsa Meta İşletme Ayarları → Hesaplar → WhatsApp hesapları → hesap → numara → **Konuşma yönlendirme** bölümünü kontrol etmenizi ister: numara, müşteri mesajlarını başka bir işletmeye ya da uygulamaya yönlendiriyor olabilir.

> **İpucu:** Uygulama panelinden kopyalanan geçici token'lar kısa sürede dolar ve gönderim durur. Her zaman süresi dolmayan bir System User token'ı kullanın. Token'ın süresi yaklaşırsa sahip ve yöneticiler uyarılır.

Kendi uygulamanızla bağlandığınızda Meta mesaj ücretlerini doğrudan sizden alır; WhatsApp Manager'da bir ödeme yöntemi tanımlı olmalıdır. Ücretler hakkında: [WhatsApp fiyatlandırması 2026](/blog/whatsapp-pricing-2026-guide).

## Bağlandıktan sonra

- Telefon numaralarınız ve Meta'daki onaylı şablonlarınız otomatik olarak içe aktarılır. Numaraları **Kanallar** sayfasında görürsünüz: [Telefon numaraları ve görünen ad](/help/phone-numbers-and-display-name).
- Kendi telefonunuzdan numaraya bir mesaj yazın; mesaj **Gelen kutusu**'nda görünmelidir.
- Şablonlarınızı oluşturmaya başlayın: [Mesaj şablonları](/help/message-templates).
- Sihirbazda sektör önerilerini seçtiyseniz artık **Bunları oluştur** ile oluşturabilirsiniz.

## Bağlantıyı kesme

- **Meta ile bağlan** yöntemiyle bağlı bir hesapta: **WhatsApp bağlantısı** sayfasındaki listede **Bağlantıyı kes**. Messora'nın uygulaması hesabın olaylarını almayı bırakır ve hesaptan artık gönderim yapılmaz; konuşmalar ve geçmiş kalır. Hesabı daha sonra yeniden Meta ile ya da kendi uygulamanızla bağlayabilirsiniz. Erişimi Meta İşletme Ayarları → Entegrasyonlar'dan da kaldırabilirsiniz.
- **Kendi uygulamanızla** bağlı bir hesapta: **Kanallar** sayfasında **Bağlantıyı kes**. Hesabın numaraları ve şablonları Messora'dan kaldırılır. Mesaj geçmişi olan hesaplar kaldırılamaz; bunun yerine **Devre dışı bırak**'ı kullanın. Devre dışı bir hesap hiçbir şey göndermez ve daha sonra yeniden etkinleştirilebilir.
