# Panel ekranları nasıl çekildi?

`studio/public/shots/<dil>/` içindeki ekranlar gerçek paneldir. Yerel bir test kurulumundan, uydurma kişi ve mesajlarla çekildi; canlı sisteme ve gerçek müşterilere dokunulmadı.

| Dosya | Ekran |
|---|---|
| `inbox.png` | Gelen kutusu, telefon görünümü |
| `chat.png` | Konuşma ve iç not |
| `campaign.png` | Kampanyanın “Kontrol” adımı |
| `automation.png` | Otomasyon tuvali |
| `contact.png` | Kişi kartı ve izinler |
| `app-inbox.jpg` | iPhone uygulaması (`apps/website/src/assets/app` ile aynı) |

Yeniden çekmek için depodaki uçtan uca test ortamını (`docker-compose.e2e.yml`) açın, `apps/web/e2e-content/help-screenshots.spec.ts` ile örnek kayıtları oluşturun ve oturumu `state-<dil>.json`, kayıt numaralarını `seed-<dil>.json` olarak bir klasöre yazın (`host`, `conversation`, `contact`, `automation` alanları). Sonra:

```bash
STATE=/klasör node shots.mjs en tr
```

Betik telefon numaralarını “+90 5** *** 107” olarak maskeler. Yeni bir ekranı paylaşmadan önce yine de gözle kontrol edin.
