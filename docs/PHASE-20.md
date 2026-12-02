# Faz 20 — Bildirim sağlayıcıları (B2B2B)

Durum: başladı (2026-12-01). Temel: `main`. Dal: her paket kendi dalında, PR ile `main`'e. Paketler **sırayla** yürür; bir paket birleşmeden sonraki başlamaz.

Çıkış noktası: EasyTrade gibi bir yazılım, kendi müşterilerine (muhasebe müşterileri) SMS yerine WhatsApp bilgilendirmesi sunmak istiyor. Sağlayıcı kendi WhatsApp numarasından, kendi adıyla gönderir. Alt müşterilerine kredi dağıtır ve satar. Messora krediyi kontrol eder ve kullanımı raporlar.

## 1. Kararlar (sahip, kesin)

- **Sağlayıcı kendi numarasını kullanır** (ör. "EasyTrade Haberci") ve mesajlar onun adıyla gider. Meta ücretini **sağlayıcı kendi kartıyla Meta'ya öder**.
- **Gelen kutusu ve AI yok.** Altyapı yalnızca bildirim içindir. Alt müşterilerin sohbetlere erişimi yoktur.
- **Alt müşteri ayrı bir firma hesabı değildir.** Sağlayıcının firması içinde bir kayıttır: kimlik, görünen ad, kredi.
- **Sağlayıcı hesapları yalnızca başvuru formuyla açılır.** Platform yöneticisi onaylar.
- **Kredi:**
  - Gönderimde rezerve edilir; Meta "başarısız" derse iade edilir.
  - Kredi değeri **şablona göre** değişir ve sağlayıcı belirler; tanımsız şablonda 1.
  - **Her kredi yüklemesinde son kullanma tarihi zorunludur** (API ile verilir).
  - Önce süresi en erken dolan kredi harcanır.
- **Pazarlama şablonları açıktır**; kısıtlanmaz.
- **Ücret:** Messora sağlayıcıdan **aylık sabit** ücret alır. Planlara "sağlayıcı" özelliği eklenir. Sağlayıcılara özel planlar (alt müşteri başına ücret, limitler) Faz 2'de ayrıca tasarlanır.
- **Gelen cevaplar:** otomatik yanıt yok. Cevaplar webhook'la gider ve **her webhook olayı alt müşteri bilgisini taşır** (`customer.id`, `external_id`, `display_name`).
- **Cevap atama kuralı:**
  - Alıcı bir mesajı alıntılayarak cevap verdiyse, cevap o mesajın alt müşterisine atanır (`attribution: "quoted"`).
  - Alıntı yoksa bu alıcıya son mesajı gönderen alt müşteriye atanır (`"last_sent"`).
  - Son 30 günde aynı alıcıya yazan diğer alt müşteriler `other_customers` alanında gelir.
- **Tam beyaz etiket:**
  - Alt müşterinin görünen adı API ile ayarlanır ve şablondaki firma adı değişkenini doldurur.
  - Alıcı ve alt müşteri Messora'yı hiçbir yerde görmez. Alt müşteriye Messora'dan e-posta ya da bildirim gitmez.
- **Kapsam dışı (bu faz):** İYS entegrasyonu; panelli alt hesaplar; EasyTrade ile OAuth bağlantısı.

## 2. Paketler (sırayla)

| # | Paket | Kapsam | Migration |
|---|---|---|---|
| P1 | Temel: sağlayıcı, alt müşteri, kredi defteri | "Sağlayıcı" plan özelliği; web sitesinde başvuru formu ve admin onay kuyruğu; onayda sağlayıcı firma ve plan; alt müşteri kayıtları (`external_id`, ad, görünen ad, durum); son kullanma tarihli kredi defteri (yükleme, rezervasyon, tüketim, iade, süre dolumu, düzeltme; eşzamanlılık güvenli); şablon başına kredi tarifesi; Partner API'nin ilk uçları (alt müşteri, kredi, tarife); sağlayıcının API anahtarı kapsamı | `00080–00084` |
| P2 | Gönderim ve olaylar | Numaranın "bildirim modu" (gelen kutusu ve AI kapalı, izin iptal kelimeleri); kredi kontrollü `POST /partner/messages` (mevcut şablon gönderim motoru üzerinden, görünen adın şablona otomatik dolması); mesaj durumu; webhook olayları (durum, `credit.low`, `credit.expired`, `recipient.opted_out`, `reply.received`, hepsi alt müşteri bilgisiyle); cevap atama kuralı; izin iptal listesi | `00085–00089` |
| P3 | Raporlama ve belge | `GET /partner/usage` (alt müşteri ve tarih aralığına göre mesaj, durum dağılımı, Meta maliyeti, kullanılan ve kalan kredi); sağlayıcı panelinde "Müşterilerim" ve kullanım ekranı; admin'de sağlayıcı bazında rapor; API belge sitesinde ayrı "Partner API" bölümü (İngilizce); yardım merkezi makalesi | `00090–00094` |

**Faz 2 (sonra):** sağlayıcılara özel planlar; alt müşteri bazında kalite izleme ve otomatik askı; alıcı sıklık sınırı; günlük limitte adil sıra; kredi birim fiyatı ve kâr marjı raporu; sağlayıcıya birden fazla numara.

## 3. Ortak numaranın riskleri (P2'de tasarıma girer)

Bütün alt müşteriler sağlayıcının tek numarasını paylaşır:
- Kalite puanı ve Meta'nın günlük mesaj limiti ortaktır.
- P2'de alt müşteri bazında günlük üst sınır ayarı ve askıya alma bulunur.
- Kalite izleme ve otomatik askı Faz 2'dedir.

## 3a. P3 kararları (2026-12-02, sahibin vekili)

- **Sonucu bilinmeyen gönderim:** Meta 7 gün içinde gönderildi/başarısız demezse rezervasyon **iade edilir** (alt müşteri bilinmeyen sonuç için ödemez); sağlayıcıya `message.unknown` gider. Sonradan gelen rapor kredi düşmez.
- **İptal kelimeleri global kalır:** izin iptali sağlayıcının numarasının tamamı için geçerlidir; belgede açıkça yazılı.
- **`partner.send` kapsamı:** yalnızca `POST /partner/messages`, `GET /partner/messages/{id}` ve `GET /partner/templates`. `partner.manage` her şeyi kapsar.
- **`reply.received` yalnızca bildirim modundaki numaralarda;** diğer numaralarda normal `message.received` kalır.

## 4. Kabul ölçütleri

- Her paket OpenAPI'de tanımlı ve üretilen kod güncel; `make check` temiz.
- Partner uçları sağlayıcı olmayan firmalara `403` döner. Alt müşteri ve kredi verisi RLS ile sağlayıcıya yalıtılmıştır; yeni tablolar `tenancy_integration_test.go` denetiminden geçer.
- Entegrasyon testleri:
  - kredi defteri (eşzamanlı gönderimde çift harcama olmaması, süre dolumu, iade);
  - yetersiz kredide `402`;
  - webhook olaylarında alt müşteri bilgisi;
  - cevap atama kuralı (alıntı, son gönderen);
  - alt müşteri adının şablona dolması.
- Playwright: başvuru ve admin onayı; sağlayıcı panelinde alt müşteri ve kullanım ekranı.
- TR ve EN metinler, CHANGELOG, yardım merkezi.
