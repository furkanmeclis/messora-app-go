---
title: "MCP ile Claude, ChatGPT ve Cursor'ı bağlama"
seoTitle: "MCP: Claude, ChatGPT, Cursor bağlama | Messora"
description: "Messora MCP adresiyle Claude, ChatGPT, Cursor ve VS Code'u çalışma alanınıza bağlayın: izin ekranı, araç paketleri, yetkiler ve bağlı uygulamaları yönetme."
category: "developers"
order: 2
updated: 2026-12-31
howto:
  name: "Bir yapay zekâ uygulamasını Messora MCP sunucusuna bağlama"
  steps:
    - "Ayarlar menüsünde Bağlantılar grubundan Bağlı uygulamalar (MCP) sayfasını açın ve MCP adresini kopyalayın."
    - "Yapay zekâ uygulamanızda uzak MCP sunucusu ya da özel bağlayıcı ekleme ekranını açın."
    - "Kopyaladığınız adresi yapıştırın; kimlik doğrulama istenirse OAuth seçin."
    - "Açılan Messora izin ekranında uygulamayı, çalışma alanını ve araç paketlerini kontrol edin."
    - "Erişime izin ver'e basın ve uygulamaya geri dönün."
faq:
  - q: "Bağlanan uygulama benim göremediğim verileri görebilir mi?"
    a: "Hayır. Uygulama sizin adınıza ve yalnızca rolünüzün yetkileriyle çalışır. Rolünüz değişirse uygulamanın erişimi de bir sonraki istekte değişir."
  - q: "Yapay zekâ uygulaması çalışma alanını silebilir ya da ödeme yapabilir mi?"
    a: "Hayır. Silme işlemleri, üye ve rol yönetimi, ödeme ve plan, API anahtarları, güvenlik ayarları ve veri dışa aktarma hiçbir zaman MCP aracı olarak sunulmaz."
  - q: "MCP hangi planlarda var?"
    a: "MCP sunucusu Büyüme ve üstü planlarda vardır. Büyüme planı kişiler, gelen kutusu, mesajlar, şablonlar, medya kütüphanesi ve arama paketlerini; Pro ve Kurumsal planlar bütün paketleri içerir."
---

Messora'nın MCP (Model Context Protocol) sunucusu, Claude, ChatGPT, Cursor gibi yapay zekâ uygulamalarının çalışma alanınızla çalışmasını sağlar. Bir uygulamayı bir kez bağlarsınız; o andan sonra uygulama sizin adınıza, yalnızca rolünüzün izin verdiği işleri yapar.

## MCP adresi

Adresi **Ayarlar** → **Bağlantılar** → **Bağlı uygulamalar (MCP)** sayfasındaki **MCP adresi** kartında bulursunuz. Bu sayfa her üyeye açıktır. Ortak adresi kullanan çalışma alanları için adres şudur:

```text
https://app.messora.tech/mcp
```

Kendi adresi olan Kurumsal çalışma alanlarında adres o adresin sonuna `/mcp` eklenmiş hâlidir; doğru değeri her zaman sayfadaki karttan **Kopyala** ile alın.

{{shot:connected-apps|Bağlı uygulamalar sayfası: MCP adresi, uygulama başına bağlanma adımları, araç paketleri ve bağlı uygulamalar listesi.}}

> **Not:** MCP sunucusu Büyüme ve üstü planlarda vardır. Planınız içermiyorsa sayfa kilitli görünür ve izin ekranı bunu belirtir.

## Parçaları seçme

MCP, Market'te bir pakettir. Sahip ya da Yönetici **Market → MCP** sayfasında uygulamaların kullanacağı parçaları (kişiler, gelen kutusu, kampanyalar gibi) işaretleyip **Seçilenleri kur**'a tıklar. Temel parça kendiliğinden seçilir. Kurulu olmayan bir parçanın araçları hiçbir uygulamada görünmez. Planınızda olmayan parçaların bazılarını ayrıca satın alabilirsiniz; ayrıntılar için bkz. [Market](/help/market).

## Uygulamanızı bağlama

Sayfadaki **Nasıl bağlanır** bölümü her uygulama için adımları gösterir:

| Uygulama | Nereden eklenir? |
|---|---|
| Claude (claude.ai ve masaüstü) | Ayarlar → Bağlayıcılar (Connectors) → Özel bağlayıcı ekle; adresi yapıştırın. |
| ChatGPT | Ayarlar → Uygulamalar ve Bağlayıcılar (Apps & Connectors) → Oluştur (geliştirici modu); adresi yapıştırın, kimlik doğrulama olarak OAuth seçin. |
| Cursor | Ayarlar → Tools & MCP → Yeni MCP sunucusu; adresi url olarak girin. |
| VS Code | Komut Paleti → "MCP: Add Server" → HTTP; adresi yapıştırın. |
| Claude Code | Terminalde `claude mcp add --transport http messora https://app.messora.tech/mcp` |

Cursor'da yapılandırma dosyasını tercih ederseniz `.cursor/mcp.json` içine şunu ekleyebilirsiniz:

```json
{"mcpServers": {"messora": {"url": "https://app.messora.tech/mcp"}}}
```

Adresi ekledikten sonra uygulama gerisini kendisi halleder: Messora'yı tarayıcıda açar, gerekiyorsa giriş yapmanızı ister ve izin ekranını gösterir.

## İzin ekranı

İzin ekranında uygulama ve çalışma alanı yan yana görünür:

- **Uygulama**: Messora'nın tanıdığı uygulamalar (Claude, ChatGPT, Cursor, VS Code ve diğerleri) logolarıyla ve **Tanınan uygulama** etiketiyle gösterilir. Tanınmayan bir uygulama **Doğrulanmamış uygulama** uyarısıyla gelir. Kendini tanınan bir marka gibi tanıtıp kodlarını başka bir adrese gönderen uygulamalar için ayrıca uyarı görürsünüz.
- **Çalışma alanı**: birden fazla çalışma alanınız varsa **Başka bir çalışma alanı kullan** ile değiştirebilirsiniz.
- **Yapabilecekleri**: istenen araç paketleri ve her pakette rolünüze açık araç sayısı. Paketler **Yalnızca okuma**, **Planınızda yok** ya da **Rolünüze kapalı** olarak işaretlenebilir; istemediğiniz paketleri dışarıda bırakabilirsiniz.

Kontrol ettikten sonra **Erişime izin ver**'e basın; vazgeçmek için **Vazgeç**. Aynı uygulamayı daha önce bağladıysanız yeniden izin vermek erişimini günceller.

> **Önemli:** Bağlantıyı yalnızca kendiniz başlattıysanız ve uygulamaya güveniyorsanız onaylayın. Destek oturumlarıyla uygulama bağlanamaz.

## Yetkiler: rolünüz ve planınız

Bağlı bir uygulama hiçbir zaman sizden fazlasını yapamaz. Bir araç yalnızca şu üç koşul birlikte sağlandığında kullanılabilir:

1. Planınız MCP sunucusunu ve aracın paketini içerir.
2. Bağlantıya o paket için izin verdiniz.
3. Rolünüz aracın gerektirdiği yetkiye sahiptir.

Rolünüz her istekte yeniden okunur; rolünüz değişirse uygulamanın erişimi de hemen değişir. Uygulamanın yaptığı her değişiklik denetim kaydına sizin adınıza, "Claude üzerinden (MCP)" gibi bir notla yazılır. Her bağlantının kendi dakikalık istek bütçesi vardır ve araç çağrıları planınızın aylık API kotasına sayılır.

### Araç paketleri

| Paket | Neler yapılabilir? |
|---|---|
| **Kişiler** | Kişi arama, ekleme, güncelleme ve silinenleri geri alma; mesaj izinlerini değiştirme; etiketler, gruplar, segmentler, notlar. |
| **Gelen kutusu** | Konuşmaları okuma, yanıtlama, atama, devretme, kapatma; yapay zekâ taslağını gönderme; iç notlar, hazır yanıtlar. |
| **Mesajlar** | WhatsApp mesajı ve onaylı şablon gönderme. |
| **Şablonlar ve teklifler** | Şablonları listeleme, şablon taslağı ve teklif oluşturma ve değiştirme. |
| **Kampanyalar** | Kampanya taslağı, ön kontrol, deneme mesajı, başlatma ve zamanlama, duraklatma, iptal; sonuçlar. |
| **Otomasyonlar** | Otomasyon oluşturma, açıp kapatma. |
| **Webhook'lar** | Webhook uç noktalarını yapılandırma ve test etme. |
| **Medya kütüphanesi** | Çalışma alanının dosyalarını görme; dosyaları adlandırma, taşıma ve paylaşma; klasörler. |
| **Arama ve analiz** | Çalışma alanında arama, genel bakış ve içgörüler, bildirimleriniz, sessiz saatler, Meta'nın mesaj fiyatları, davet programı, veri taleplerinizin durumu (Veri ve gizlilik; talep etmek, iptal etmek ve indirmek panelde sizde kalır) ve sağlayıcılar için müşterilerinizin kullanım raporu. Etiket, segment ve grup içgörüleri kampanyaları ve kişileri gösterdiği için yalnızca Kişiler ve Kampanyalar paketleriyle birlikte gelir. |
| **Market** | Market'teki eklentileri, kurulu eklentileri ve bağlantılarını görme. Uygulama size gizlilik beyanını gösteremediği için hiçbir zaman eklenti kurmaz: eklentiyi Market'ten ya da paneldeki AI asistanından kurun. |
| **AI profilleri** | AI profillerini görme ve değiştirme (planınızda AI ajanları varsa); bir konuşmayı yapay zekâya devretme veya geri alma, bunun için Gelen kutusu paketi de gerekir. |
| **Destek** | Çalışma alanınızın Messora'ya açtığı destek talepleri: okuma, açma ve yanıtlama. |
| **Bilgi bankası** | Yapay zekânızın cevap verirken kullandığı kaynaklar, sayfalar ve cevaplar: okuma, ekleme ve değiştirme. |
| **İYS** | İYS'nin sizin için geçerli olup olmadığını, bildirilecek retleri ve şablonlarınızdaki eksikleri görme (İYS eklentisiyle). Kimlik bilgileri hiç gösterilmez. |
| **Mağazalar** | Bağlı mağazalarınızı görme; bir konuşmadaki müşterinin siparişleri için Gelen kutusu paketi de gerekir. |
| **Çalışma alanı ve ekip** | Rolünüzün izin verdiği kadarıyla çalışma alanı ayarlarını, üyeleri ve rolleri, yapay zekâ kullanımını ve başarısız arka plan işlerini görme. E-posta adresleri gösterilmez, buradan hiçbir şey değiştirilemez. Denetim kaydı uygulamalara hiç gitmez; onu sizin için paneldeki asistan okuyabilir. |

Büyüme planı Kişiler, Gelen kutusu, Mesajlar, Şablonlar ve teklifler, Medya kütüphanesi ile Arama ve analiz paketlerini içerir; Pro ve Kurumsal planlar bütün paketleri içerir. Market ve Destek paketleri AI asistanını içeren her planda, AI profilleri paketi AI ajanlarını içeren her planda vardır.

### Arama neleri bulur?

Uygulamanın araması yalnızca izin verdiğiniz paketlerin kayıtlarını getirir: kişiler, gruplar, segmentler ve etiketler için Kişiler, konuşmalar ve mesajlar için Gelen kutusu, kampanyalar için Kampanyalar paketi gerekir. Eklentiler için Market, AI profilleri için AI profilleri, destek talepleri için Destek paketi gerekir. Yalnızca Arama ve analiz paketine izin verirseniz uygulama sadece yardım yazılarını bulur. Ekip üyeleri bağlı uygulamaların aramasında hiç çıkmaz.

Uygulamayı bu kuraldan önce bağladıysanız eskisinden daha az sonuç bulabilir. Uygulamayı yeniden bağlayıp gereken paketlere izin verin.

Bildirimleriniz için de aynı kural geçerlidir: uygulama bir konuşmayla ilgili bildirimi yalnızca Gelen kutusu, bir kampanyayla ilgili bildirimi yalnızca Kampanyalar, bir destek talebiyle ilgili bildirimi yalnızca Destek paketiyle okur. Ödeme, plan ve oturum açma bildirimleri uygulamalara hiç gösterilmez.

Messora bir pakete yeni araç eklediğinde, daha önce bağladığınız uygulamalar bu aracı kendiliğinden almaz. Yeni araçları vermek için uygulamayı yeniden bağlayıp pakete izin verin; uygulama yine yalnızca rolünüzün izin verdiği kadarını yapar.

### Hiçbir zaman açılmayan işlemler

Kritik işlemler uygulamalara kapalıdır: herhangi bir şeyi silme (çalışma alanı, kişiler, kampanyalar…), sahiplik, üye, rol ve davet yönetimi, API anahtarları ve oturumlar, faturalama, ödeme ve plan, güvenlik ve iki adımlı doğrulama ayarları, çalışma alanı ayarlarını değiştirme, veri dışa ve içe aktarma ve gizli anahtar yenileme.

## Bağlı uygulamaları görme ve bağlantıyı kesme

**Bağlı uygulamalar** listesi, **Uygulamalarım** sekmesinde sizin bağladığınız uygulamaları gösterir: uygulama, erişim, son kullanım, çağrı sayısı ve bağlanma tarihi. API anahtarı yönetme yetkisi olan üyeler **Tüm üyeler** sekmesinde bütün ekibin bağlantılarını da görür.

Bir uygulamanın erişimini kaldırmak için satırındaki **Bağlantıyı kes**'i seçip onaylayın. Uygulama erişimini hemen kaybeder; yeniden bağlanması için birinin tekrar izin vermesi gerekir.

## İlgili yazılar

- [API anahtarları ve webhook'lar](/help/api-keys-and-webhooks)
- [Roller ve yetkiler](/help/roles-and-permissions)
- [Yapay zekâ asistanı](/help/ai-assistant): panelin içinde aynı araçlarla çalışan asistan.
