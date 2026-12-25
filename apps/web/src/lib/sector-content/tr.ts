import type { SectorTexts } from '../sector-content.ts';

const texts: SectorTexts = {
    ecommerce: {
        summary:
            'Sipariş ve kargo bildirimleri, yapay zekayla sık soru cevapları ve izinli müşterilere kampanyalar.',
        templates: {
            shipping_update: {
                name: 'kargo_bildirimi',
                title: 'Kargo bildirimi',
                body: 'Merhaba {{1}}, {{2}} numaralı siparişiniz kargoya verildi. Kargo takip numaranız: {{3}}. Teslimatla ilgili sorularınızı bu sohbetten iletebilirsiniz.',
                buttons: ['Kargomu takip et'],
                samples: ['Ayşe', '10482', 'TR123456789'],
            },
            order_confirmation: {
                name: 'siparis_onayi',
                title: 'Sipariş onayı',
                body: 'Teşekkürler {{1}}, {{2}} numaralı siparişinizi aldık. Toplam tutar: {{3}}. Siparişiniz kargoya verildiğinde size buradan haber vereceğiz.',
                buttons: [],
                samples: ['Ayşe', '10482', '749,90 TL'],
            },
            cart_reminder: {
                name: 'sepet_hatirlatma',
                title: 'Sepet hatırlatması',
                body: 'Merhaba {{1}}, sepetinize eklediğiniz ürünler sizi bekliyor. Siparişinizi tamamlamak için aşağıdaki bağlantıyı kullanabilirsiniz. Bu tür mesajları almak istemiyorsanız DUR yazmanız yeterli.',
                buttons: ['Sepete dön', 'Mesaj istemiyorum'],
                samples: ['Ayşe'],
            },
        },
        tips: [
            {
                title: 'Kargo bildirimi ve takip soruları',
                body: 'Rutin kargo soruları ekibin önüne gelmeden cevaplanır; ekip insan gerektiren konuşmalarla ilgilenir.',
            },
            {
                title: 'Sepet hatırlatması, yalnızca izinli müşterilere',
                body: 'Hatırlatma yalnızca mesaj almak isteyen müşterilere gider; numaranızın kalitesi korunur.',
            },
            {
                title: 'Yeni koleksiyon kampanyası',
                body: 'Kampanyanın maliyetini baştan bilir, ilgilenen müşteriyi hemen bir temsilciyle buluşturursunuz.',
            },
        ],
    },
    retail: {
        summary:
            'Ürün hazır bildirimleri, mağaza sorularına anında cevap ve izinli müşterilere kuponlu kampanyalar.',
        templates: {
            item_ready: {
                name: 'urun_hazir',
                title: 'Ürün mağazada hazır',
                body: 'Merhaba {{1}}, ayırttığınız ürün ({{2}}) geldi ve {{3}} mağazamızda sizi bekliyor. Ürün {{4}} tarihine kadar sizin için ayrıldı.',
                buttons: ['Yol tarifi al'],
                samples: ['Ayşe', 'siyah deri çanta', 'Kadıköy', '28 Mart'],
            },
            seasonal_sale: {
                name: 'sezon_indirimi',
                title: 'Sezon indirimi',
                body: 'Merhaba {{1}}, {{2}} mağazamızda sezon indirimi başladı. Aşağıdaki kupon koduyla kasada ek indirimden yararlanabilirsiniz. Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                buttons: ['Kodu kopyala', 'Kampanyayı gör'],
                samples: ['Ayşe', 'Kadıköy'],
            },
        },
        tips: [
            {
                title: 'Ayırtılan ürün hazır',
                body: 'Müşteri ürünün geldiğini zamanında öğrenir; ayırtılan ürünler rafta unutulmaz.',
            },
            {
                title: 'Mağaza bilgisi soruları',
                body: 'Sık sorulan sorular beklemeden cevaplanır, ekip yalnızca kendisine gereken konuşmalarla ilgilenir.',
            },
            {
                title: 'Şehre göre indirim duyurusu',
                body: 'Duyuru yalnızca izin veren müşterilere gider; hangi şehrin ilgilendiğini rakamlarla görürsünüz.',
            },
        ],
    },
    health: {
        summary:
            'Randevu hatırlatma ve teyit, mesai dışı sorulara ilk cevap ve sağlık verisine dikkat eden kurallar.',
        templates: {
            appointment_reminder: {
                name: 'randevu_hatirlatma',
                title: 'Randevu hatırlatması',
                body: 'Merhaba {{1}}, {{2}} tarihinde saat {{3}} için {{4}} şubemizde randevunuz bulunuyor. Katılım durumunuzu aşağıdan bildirebilirsiniz.',
                buttons: ['Geliyorum', 'Değiştirmek istiyorum'],
                samples: ['Ayşe', '25 Mart', '14:30', 'Kadıköy'],
            },
            appointment_booked: {
                name: 'randevu_olusturuldu',
                title: 'Randevu oluşturuldu',
                body: 'Sayın {{1}}, randevunuz oluşturuldu: {{2}}, saat {{3}}. Adres: {{4}}. Randevunuzu değiştirmek için bu mesaja yanıt verebilirsiniz.',
                buttons: [],
                samples: [
                    'Ayşe Yılmaz',
                    '25 Mart',
                    '14:30',
                    'Bağdat Caddesi No: 12, Kadıköy',
                ],
            },
        },
        tips: [
            {
                title: 'Randevu hatırlatma ve teyit',
                body: 'Sekreterlik yalnızca değişiklik isteyen hastalarla ilgilenir; telefonla tek tek teyit ihtiyacı azalır.',
            },
            {
                title: 'Mesai dışı ilk cevap',
                body: 'Hasta mesajının görüldüğünü bilir; ekip sabah özetlerle ve öncelik sırasıyla başlar.',
            },
            {
                title: 'İlk kez yazan hasta',
                body: 'Yeni hastanın temel iletişim bilgileri, sağlık verisine dokunmadan toplanır.',
            },
        ],
    },
    education: {
        summary:
            'Kayıt dönemi sorularına ilk cevap, aday takibi, ders hatırlatmaları ve velilerle izinli iletişim.',
        templates: {
            class_reminder: {
                name: 'ders_hatirlatma',
                title: 'Ders hatırlatması',
                body: 'Sayın {{1}}, {{2}} için {{3}} tarihindeki dersin hatırlatmasıdır. Saat: {{4}}. Bir değişiklik olursa size buradan bildireceğiz.',
                buttons: [],
                samples: ['Ayşe Yılmaz', 'Matematik', '25 Mart', '14:30'],
            },
            enrolment_open: {
                name: 'kayit_donemi',
                title: 'Kayıtlar başladı',
                body: 'Merhaba {{1}}, {{2}} dönemi kayıtlarımız başladı. Programlarımızı incelemek ve ön kayıt oluşturmak için aşağıdaki bağlantıyı kullanabilirsiniz. Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                buttons: ['Programları incele', 'Danışmanla görüş'],
                samples: ['Ayşe', '2027-2028'],
            },
        },
        tips: [
            {
                title: 'Kayıt dönemi soruları',
                body: 'Kayıt ekibi her adayı, ne istediğini bilerek ve bilgileri hazır olarak karşılar.',
            },
            {
                title: 'Ders ve sınav hatırlatması',
                body: 'Hangi velinin hatırlatmayı aldığını ve okuduğunu görürsünüz.',
            },
            {
                title: 'Sessiz kalan adayın takibi',
                body: 'Hiçbir aday unutulmaz; takip yalnızca mesaj almayı kabul edenlere yapılır.',
            },
        ],
    },
    travel: {
        summary:
            'Rezervasyon onayı, varış öncesi bilgi, gece sorularına ilk cevap ve konaklama sonrası geri bildirim.',
        templates: {
            booking_confirmation: {
                name: 'rezervasyon_onayi',
                title: 'Rezervasyon onayı',
                body: 'Sayın {{1}}, {{2}} ile {{3}} tarihleri arasındaki rezervasyonunuz onaylandı. Rezervasyon numaranız: {{4}}. Giriş saati: {{5}}. Sizi ağırlamak için sabırsızlanıyoruz.',
                buttons: [],
                samples: [
                    'Ayşe Yılmaz',
                    '25 Mart',
                    '28 Mart',
                    'RZ-4821',
                    '14:00',
                ],
            },
            arrival_details: {
                name: 'varis_bilgisi',
                title: 'Varış bilgileri',
                body: 'Merhaba {{1}}, {{2}} tarihindeki varışınız için bilgiler: {{3}}. Sorularınızı bu sohbetten yazabilirsiniz.',
                buttons: ['Transfer istiyorum', 'Soru sormak istiyorum'],
                samples: [
                    'Ayşe',
                    '25 Mart',
                    'giriş saati 14:00, otopark ücretsiz',
                ],
            },
            stay_feedback: {
                name: 'konaklama_degerlendirme',
                title: 'Konaklama değerlendirmesi',
                body: 'Merhaba {{1}}, {{2}} konaklamanız için teşekkür ederiz. Deneyiminizi bizimle paylaşır mısınız? Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                buttons: ['Memnun kaldım', 'Sorun yaşadım'],
                samples: ['Ayşe', 'Deniz Otel'],
            },
        },
        tips: [
            {
                title: 'Rezervasyon onayı ve varış bilgisi',
                body: 'Misafir gerekli bilgileri varıştan önce alır; resepsiyon yalnızca talepleri ele alır.',
            },
            {
                title: 'Gece gelen fiyat ve müsaitlik soruları',
                body: 'Gece yazan misafir cevapsız kalmaz; satış ekibi sabah teklif için gereken bilgilerle başlar.',
            },
            {
                title: 'Konaklama sonrası geri bildirim',
                body: 'Sorun yaşayan misafirle hızla ilgilenir, memnun misafirleri ayrı bir listede toplarsınız.',
            },
        ],
    },
    realestate: {
        summary:
            'İlan sorularına ilk cevap, aday bilgisi toplama, gösterim randevusu bildirimi ve izinli portföy duyuruları.',
        templates: {
            viewing_appointment: {
                name: 'gosterim_randevusu',
                title: 'Gösterim randevusu',
                body: 'Merhaba {{1}}, {{2}} tarihinde saat {{3}} için {{4}} adresindeki gösterim randevunuz oluşturuldu. Danışmanınız: {{5}}. Sorularınızı bu sohbetten yazabilirsiniz.',
                buttons: ['Saati değiştir'],
                samples: [
                    'Ayşe',
                    '25 Mart',
                    '14:30',
                    'Moda Caddesi No: 8',
                    'Mehmet Kaya',
                ],
            },
            new_listings: {
                name: 'yeni_portfoy',
                title: 'Yeni ilanlar',
                body: 'Merhaba {{1}}, aradığınız kriterlere uygun {{2}} bölgesinde yeni ilanlarımız var. Ayrıntıları aşağıdan inceleyebilirsiniz. Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                buttons: ['İlanları incele', 'Danışmanla görüş'],
                samples: ['Ayşe', 'Kadıköy'],
            },
        },
        tips: [
            {
                title: 'İlan sorusundan nitelikli adaya',
                body: 'Danışman her görüşmeye adayın ne aradığını bilerek başlar.',
            },
            {
                title: 'Gösterim randevusu',
                body: 'Randevu bilgileri tek mesajda gider, değişiklik talepleri doğru danışmana ulaşır.',
            },
            {
                title: 'Yeni portföy duyurusu',
                body: 'Duyuru yalnızca izin veren ve kriterleri uyan adaylara gider.',
            },
        ],
    },
    services: {
        summary:
            'Randevu hatırlatma, iş tamamlandı bildirimi, cevapsız mesaj uyarısı ve fiyat sorularına ilk cevap.',
        templates: {
            appointment_reminder: {
                name: 'randevu_hatirlatma',
                title: 'Randevu hatırlatması',
                body: 'Merhaba {{1}}, yarın saat {{2}} için {{3}} randevunuz bulunuyor. Gelemeyecekseniz lütfen aşağıdan bildirin.',
                buttons: ['Onaylıyorum', 'Değiştirmek istiyorum'],
                samples: ['Ayşe', '14:30', 'saç kesimi'],
            },
            job_done: {
                name: 'is_tamamlandi',
                title: 'İş tamamlandı',
                body: 'Merhaba {{1}}, {{2}} işleminiz tamamlandı. Toplam tutar: {{3}}. Teslim almak için {{4}} saatine kadar uğrayabilirsiniz.',
                buttons: [],
                samples: ['Ayşe', 'bisiklet tamiri', '1.250 TL', '18:00'],
            },
        },
        tips: [
            {
                title: 'Randevu hatırlatma',
                body: 'Müşteri randevusunu hatırlar, değişiklik isteyenler doğrudan ekibe ulaşır.',
            },
            {
                title: 'İş tamamlandı bildirimi',
                body: 'Müşteri durumu sormak için aramaz; ekip işini bölmeden çalışır.',
            },
            {
                title: 'Cevapsız kalan mesaj uyarısı',
                body: 'Hiçbir müşteri mesajı sahipsiz kalmaz.',
            },
            {
                title: 'Fiyat sorularına ilk cevap',
                body: 'Müşteri ilk cevabı beklemeden alır; ekip teklif için gereken bilgilerle döner.',
            },
        ],
    },
};
export default texts;
