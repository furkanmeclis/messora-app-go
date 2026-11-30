# Faz 19 — Büyüme ve veri hakları: indirim, bonus ve referans kodları, firma veri talepleri

Durum: planlandı (2026-11-30). Temel: `main` (Faz 18 ve takip düzeltmeleri dahil). Dal: her paket kendi dalında, PR ile `main`'e.

## 1. Kararlar (sahip, kesin)

- **Bu fazda:** indirim kodları, bonus kodları, referans programı ve firma veri talepleri (dışa aktarma, anonimleştirme, silme).
- **Bekliyor (sonraki faz):** Google Tag Manager, Google Analytics 4 ve Google Ads entegrasyonları.
- **Silme ve anonimleştirme her zaman admin onayı ister.** Dışa aktarma, admin "otomatik onay"ı açtıysa onaysız başlar.
- **Dışa aktarma ZIP'i AES-256 ile şifrelenir.** Şifre yalnızca firmanın panelinde, hesap şifresi yeniden girilince görünür. E-postayla gönderilmez.
- **Açık rıza ve sorumluluk beyanları** talep sırasında işaretlenir. Metin, sürüm, tarih, IP ve kullanıcı kayıt altına alınır. Sızıntıdan doğan sorumluluk firmaya aittir.
- **Referans ödülü** yalnızca davet edilen firma ödeme yaptıktan sonra verilir.
- **İndirim KDV'den önce uygulanır;** proforma ve faturada ayrı satır olarak görünür.
- **P1 uygulama kararları (2026-11-30, sahip onayı):**
  - Anonimleştirme de silme gibi çalışma alanını kapatır (firma durumu `deleted`); başka firması olmayan hesaplar anonimleşir, kimse giriş yapamaz.
  - Fatura ve proformalar yasal fatura kimliğini (unvan, VKN/TCKN, adres) vergi mevzuatı gereği korur; yalnızca e-posta ve telefon maskelenir.
  - Anonimleştirmede denetim kaydı (`audit_logs`) silinir, yalnızca `data_request.*` kayıtları kalır (kayıtlar yerinde değiştirilemez).
  - API sürecinin kuyruk istemcisi yok: onaylanan dışa aktarma en geç ~1 dakika içinde (`privacy:tick`) başlar.
- **P3 uygulama kararları (2026-11-30):**
  - Davet bağlantısının parametresi `?invite=KOD`; `ref` zaten kayıt atıfında yönlendiren sitenin adı olarak kullanılıyor.
  - Program varsayılan olarak kapalı; platform yöneticisi koşulları belirleyip açar.
  - "Aynı kart" kuralı son dört hane, son kullanma tarihi ve banka eşleşmesine dayanır (PayTR firmalar arası kart parmak izi vermez).
  - İncelemedeki davet, davet eden firmaya "ödedi, beklemede" olarak görünür; kural adları gösterilmez.
  - Verilmiş ödül geri alındığında yalnızca kayıt işaretlenir; verdikleri (kredi, uzatma) kendiliğinden geri alınmaz.

## 2. Varsayılanlar (admin panelinden değiştirilebilir)

| Ayar | Varsayılan |
|---|---|
| Silme/anonimleştirme cayma süresi | 30 gün (firma bu sürede iptal edebilir) |
| Dışa aktarma indirme bağlantısı | 7 gün geçerli, her indirme kayda geçer |
| Dışa aktarma otomatik onayı | Kapalı |
| Referans ödülünün bekleme süresi | İlk ödemeden 14 gün sonra (iade riski) |
| Firma başına aylık referans ödülü sınırı | 10 |
| Fatura kayıtları | Silinmez; vergi mevzuatı gereği 10 yıl anonimleşmiş hâlde saklanır |
| Yedekler | Silinen veri yedek döngüsü (30 gün) bitene kadar yedeklerde kalır; beyan metninde yazar |

## 3. İş paketleri

| # | Paket | Kapsam |
|---|---|---|
| P1 | Firma veri talepleri | Talep (dışa aktarma / anonimleştirme / silme), yeniden kimlik doğrulama (şifre + 2FA), beyanlar, admin onay kuyruğu ve otomatik onay ayarı, şifreli ZIP üretimi (veri JSON/CSV + medya), şifre görüntüleme, süreli indirme, cayma süresi, anonimleştirme ve silme işleri, e-posta bildirimleri, KVKK 30 gün süre uyarısı, denetim kaydı |
| P2 | İndirim ve bonus kodları | Kod türleri (yüzde, sabit tutar, bonus hak), plan/dönem kısıtı, süre (tek sefer, N ay, sürekli), son kullanma, toplam ve firma başına kullanım sınırı, ilk satın alma kuralı, toplu kod üretimi ve CSV, PayTR ödemesi/proforma/fatura entegrasyonu, bonus haklar (AI kredisi, mesaj cüzdanı bakiyesi, deneme uzatma, süreli özellik açma), kullanım geçmişi, admin yönetimi, firma panelinde kod kullanma |
| P3 | Referans programı | Firma başına davet kodu ve bağlantısı (kayıt sayfası ve UTM takibiyle), davet edilen tarafa avantaj, davet edene ödeme sonrası ödül, kademeli ödüller (ör. 3 ödeyen firma → AI kredisi, 10 → 1 ay ücretsiz), kötüye kullanım önlemleri (aynı kart/IP/e-posta alanı, bekleme süresi, aylık sınır, şüpheli durum admin onayı), firma panelinde referans ekranı, admin referans ve ödül yönetimi |

**Bağımlılık:** P3'ün ödülleri P2'nin bonus hak altyapısını kullanır; P3, P2 `main`'e girdikten sonra başlar. P1 bağımsızdır.

**Migration numaraları (paralel çalışmada çakışmasın diye):** P1 `00061–00064`, P2 `00065–00069`, P3 `00070–00074`.

## 4. Kabul ölçütleri

- Her paket OpenAPI'de tanımlı (yeni uç noktalar, `x-mobile` yalnızca mobilde gerekenler), üretilen kod güncel, `make check` temiz.
- Firma verisi RLS ile yalıtılmış; yeni tablolar `tenancy_integration_test.go` denetiminden geçer.
- Entegrasyon testleri: talep akışı uçtan uca (onaylı/onaysız, iptal, süre dolumu), şifreli ZIP'in yalnızca doğru şifreyle açılması, anonimleştirme sonrası kişisel veri kalmaması, kod kuralları (süre, sınır, plan), referans ödülünün yalnızca ödeme ve bekleme süresinden sonra verilmesi.
- Playwright: firma panelinde talep açma ve şifre görüntüleme, kod kullanma, referans ekranı; admin onayları.
- TR ve EN metinler, yardım merkezi makaleleri, CHANGELOG.
