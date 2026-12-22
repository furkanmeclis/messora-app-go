---
title: "İleti Merkezi ile İYS bağlama"
seoTitle: "İleti Merkezi ile İYS bağlantısı | Messora"
description: "Messora'nın ücretsiz İYS eklentisini İleti Merkezi hesabınızla bağlayın: API anahtarı, hash, İYS ve marka kodları, bağlantı testi ve ret bildirimleri."
category: "messaging"
order: 7
updated: 2026-12-22
howto:
  name: "Messora'da İleti Merkezi ile İYS nasıl bağlanır"
  steps:
    - "Market'te İYS eklentisini açıp Kur'a tıklayın."
    - "Ayarlar › İYS sayfasında entegratör olarak İleti Merkezi'ni seçin."
    - "İleti Merkezi hesabınızdaki API anahtarını ve hash'i girin."
    - "İYS kodunuzu ve marka kodunuzu, gönderen bilgilerinizi girip Kaydet'e tıklayın."
    - "Bağlantıyı test et'e tıklayın."
faq:
  - q: "API anahtarım Messora'da nasıl saklanır?"
    a: "Bağlantı bilgileri şifrelenerek saklanır ve hiçbir zaman geri gösterilmez; ekranda yalnızca son karakterleri görünür. Değiştirmek için yenilerini girmeniz yeterlidir."
  - q: "İleti Merkezi izin değişikliklerini Messora'ya bildirir mi?"
    a: "Hayır. Messora numaraları gönderimden önce İYS'ye sorar ve sonucu bir gün saklar; bu yüzden ayrı bir bildirim adresi gerekmez."
---

İYS eklentisi, Türkiye'deki müşterilerin +90 numaralarına giden pazarlama şablonlarından önce İYS'yi entegratörünüz üzerinden sorgular. Bu rehber İleti Merkezi hesabıyla bağlamayı anlatır. Kapsam için [İYS: neyin, ne zaman kontrol edildiği](/help/iys-scope-and-checks) makalesine bakın.

## Başlamadan önce

- İleti Merkezi hesabınızda İYS hizmetinin açık olması,
- Hesabınızın **API anahtarı** ve **hash** değeri (İleti Merkezi panelindeki API ayarlarından),
- İYS'deki **İYS kodunuz** ve **marka kodunuz**.

## Bağlama

1. **Market**'te **İYS** eklentisini açıp **Kur**'a tıklayın. Eklenti her planda ücretsizdir.
2. **Ayarlar › İYS** sayfasında entegratör olarak **İleti Merkezi**'ni seçin.
3. **API anahtarı** ve **API hash** alanlarını doldurun.
4. **İYS kodu** ve **marka kodu** alanlarını rakamlarla girin.
5. Gönderen olarak **şirket** (ticari unvan ve 16 haneli MERSİS numarası) ya da **şahıs işletmesi** (sahibin adı ve T.C. kimlik numarası) seçin.
6. Alıcı tipini (**Bireysel** ya da **Tacir**) ve ret bildirimlerinin nasıl yapılacağını seçin, **Kaydet**'e tıklayın.
7. **Bağlantıyı test et**'e tıklayın. Test başarılı olunca bağlantı doğrulanmış olarak görünür.

## Bağlantı bozulursa

İleti Merkezi bilgilerinizi kabul etmezse bağlantı doğrulanmamış duruma geçer ve seçtiğiniz kişilere (seçmediyseniz sahip ve yöneticilere) haber verilir. Bu sırada +90 numaralara pazarlama şablonları İYS'ye sorulamaz; bilgileri düzeltip bağlantıyı yeniden test edin.

## Türkçe ret kelimeleri

Müşterilerin "istemiyorum" gibi ifadelerle de pazarlamayı durdurabilmesi için **Ayarlar › İYS** sayfasındaki **Önerilen Türkçe ifadeleri ekle** düğmesini kullanın. İfadeler **Ayarlar › İzin ve abonelikten çıkma** sayfasındaki durdurma kelimelerinize eklenir.
