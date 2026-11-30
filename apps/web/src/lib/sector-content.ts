/**
 * Sector guide content, copied from the website's solution pages
 * (apps/website/src/data/solutions.{tr,en}.ts) so the panel never fetches the
 * site. Regenerate by hand when those pages change. Authentication
 * templates are left out (Meta fixes their text).
 */

export type GuideText = { tr: string; en: string };
export type GuideTemplate = {
    /** Stable key (the English template name). */
    key: string;
    category: 'MARKETING' | 'UTILITY';
    tr: { name: string; body: string; buttons: string[] };
    en: { name: string; body: string; buttons: string[] };
};
export type GuideTip = {
    tr: { title: string; body: string };
    en: { title: string; body: string };
};
export type SectorContent = {
    /** The website's solution page (English slug). */
    slug: string;
    summary: GuideText;
    templates: GuideTemplate[];
    tips: GuideTip[];
};

export const SECTOR_CONTENT: Record<string, SectorContent> = {
    ecommerce: {
        slug: 'ecommerce',
        summary: {
            tr: 'Sipariş ve kargo bildirimleri, yapay zekayla sık soru cevapları ve izinli müşterilere kampanyalar.',
            en: 'Order and shipping updates, AI answers to common questions and campaigns to customers who opted in.',
        },
        templates: [
            {
                key: 'shipping_update',
                category: 'UTILITY',
                tr: {
                    name: 'kargo_bildirimi',
                    body: 'Merhaba {{1}}, {{2}} numaralı siparişiniz kargoya verildi. Kargo takip numaranız: {{3}}. Teslimatla ilgili sorularınızı bu sohbetten iletebilirsiniz.',
                    buttons: ['Kargomu takip et'],
                },
                en: {
                    name: 'shipping_update',
                    body: 'Hello {{1}}, your order {{2}} has shipped. Your tracking number is {{3}}. You can send any delivery questions in this chat.',
                    buttons: ['Track my parcel'],
                },
            },
            {
                key: 'order_confirmation',
                category: 'UTILITY',
                tr: {
                    name: 'siparis_onayi',
                    body: 'Teşekkürler {{1}}, {{2}} numaralı siparişinizi aldık. Toplam tutar: {{3}}. Siparişiniz kargoya verildiğinde size buradan haber vereceğiz.',
                    buttons: [],
                },
                en: {
                    name: 'order_confirmation',
                    body: 'Thank you {{1}}, we have received your order {{2}}. Total: {{3}}. We will let you know here when it ships.',
                    buttons: [],
                },
            },
            {
                key: 'cart_reminder',
                category: 'MARKETING',
                tr: {
                    name: 'sepet_hatirlatma',
                    body: 'Merhaba {{1}}, sepetinize eklediğiniz ürünler sizi bekliyor. Siparişinizi tamamlamak için aşağıdaki bağlantıyı kullanabilirsiniz. Bu tür mesajları almak istemiyorsanız DUR yazmanız yeterli.',
                    buttons: ['Sepete dön', 'Mesaj istemiyorum'],
                },
                en: {
                    name: 'cart_reminder',
                    body: 'Hello {{1}}, the items in your cart are still waiting for you. Use the link below to complete your order. If you would rather not receive these messages, just reply STOP.',
                    buttons: ['Back to cart', 'No more messages'],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'Kargo bildirimi ve takip soruları',
                    body: 'Rutin kargo soruları ekibin önüne gelmeden cevaplanır; ekip insan gerektiren konuşmalarla ilgilenir.',
                },
                en: {
                    title: 'Shipping update and tracking questions',
                    body: 'Routine shipping questions are answered before they reach the team, which handles the conversations that need a person.',
                },
            },
            {
                tr: {
                    title: 'Sepet hatırlatması, yalnızca izinli müşterilere',
                    body: 'Hatırlatma yalnızca mesaj almak isteyen müşterilere gider; numaranızın kalitesi korunur.',
                },
                en: {
                    title: 'Cart reminder, only to customers who opted in',
                    body: "Reminders go only to customers who want them, and your number's quality is protected.",
                },
            },
            {
                tr: {
                    title: 'Yeni koleksiyon kampanyası',
                    body: 'Kampanyanın maliyetini baştan bilir, ilgilenen müşteriyi hemen bir temsilciyle buluşturursunuz.',
                },
                en: {
                    title: 'New collection campaign',
                    body: "You know the campaign's cost up front and connect interested customers with an agent straight away.",
                },
            },
        ],
    },
    retail: {
        slug: 'retail',
        summary: {
            tr: 'Ürün hazır bildirimleri, mağaza sorularına anında cevap ve izinli müşterilere kuponlu kampanyalar.',
            en: 'Ready-for-pickup notices, instant answers to store questions and coupon campaigns to customers who opted in.',
        },
        templates: [
            {
                key: 'item_ready',
                category: 'UTILITY',
                tr: {
                    name: 'urun_hazir',
                    body: 'Merhaba {{1}}, ayırttığınız {{2}} {{3}} mağazamızda sizi bekliyor. Ürün {{4}} tarihine kadar sizin için ayrıldı.',
                    buttons: ['Yol tarifi al'],
                },
                en: {
                    name: 'item_ready',
                    body: 'Hello {{1}}, the {{2}} you reserved is waiting for you at our {{3}} store. We are holding it for you until {{4}}.',
                    buttons: ['Get directions'],
                },
            },
            {
                key: 'seasonal_sale',
                category: 'MARKETING',
                tr: {
                    name: 'sezon_indirimi',
                    body: 'Merhaba {{1}}, {{2}} mağazamızda sezon indirimi başladı. Aşağıdaki kupon koduyla kasada ek indirimden yararlanabilirsiniz. Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                    buttons: ['Kodu kopyala', 'Kampanyayı gör'],
                },
                en: {
                    name: 'seasonal_sale',
                    body: 'Hello {{1}}, the seasonal sale has started at our {{2}} store. Use the coupon code below at the till for an extra discount. Reply STOP if you would rather not receive messages.',
                    buttons: ['Copy code', 'See the offer'],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'Ayırtılan ürün hazır',
                    body: 'Müşteri ürünün geldiğini zamanında öğrenir; ayırtılan ürünler rafta unutulmaz.',
                },
                en: {
                    title: 'Reserved item is ready',
                    body: 'Customers hear about their item on time, and reserved items are not forgotten on the shelf.',
                },
            },
            {
                tr: {
                    title: 'Mağaza bilgisi soruları',
                    body: 'Sık sorulan sorular beklemeden cevaplanır, ekip yalnızca kendisine gereken konuşmalarla ilgilenir.',
                },
                en: {
                    title: 'Store information questions',
                    body: 'Common questions are answered without a wait, and the team handles only the conversations that need it.',
                },
            },
            {
                tr: {
                    title: 'Şehre göre indirim duyurusu',
                    body: 'Duyuru yalnızca izin veren müşterilere gider; hangi şehrin ilgilendiğini rakamlarla görürsünüz.',
                },
                en: {
                    title: 'Sale announcement by city',
                    body: 'The announcement reaches only customers who agreed, and you see in figures which city responded.',
                },
            },
        ],
    },
    health: {
        slug: 'healthcare-and-clinics',
        summary: {
            tr: 'Randevu hatırlatma ve teyit, mesai dışı sorulara ilk cevap ve sağlık verisine dikkat eden kurallar.',
            en: 'Appointment reminders and confirmations, a first answer to after-hours questions and rules that respect health data.',
        },
        templates: [
            {
                key: 'appointment_reminder',
                category: 'UTILITY',
                tr: {
                    name: 'randevu_hatirlatma',
                    body: 'Merhaba {{1}}, {{2}} tarihinde saat {{3}} için {{4}} şubemizde randevunuz bulunuyor. Katılım durumunuzu aşağıdan bildirebilirsiniz.',
                    buttons: ['Geliyorum', 'Değiştirmek istiyorum'],
                },
                en: {
                    name: 'appointment_reminder',
                    body: 'Hello {{1}}, you have an appointment on {{2}} at {{3}} at our {{4}} branch. Please let us know below whether you can attend.',
                    buttons: ["I'll be there", 'I want to reschedule'],
                },
            },
            {
                key: 'appointment_booked',
                category: 'UTILITY',
                tr: {
                    name: 'randevu_olusturuldu',
                    body: 'Sayın {{1}}, randevunuz oluşturuldu: {{2}}, saat {{3}}. Adres: {{4}}. Randevunuzu değiştirmek için bu mesaja yanıt verebilirsiniz.',
                    buttons: [],
                },
                en: {
                    name: 'appointment_booked',
                    body: 'Dear {{1}}, your appointment is booked: {{2}} at {{3}}. Address: {{4}}. Reply to this message if you need to change it.',
                    buttons: [],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'Randevu hatırlatma ve teyit',
                    body: 'Sekreterlik yalnızca değişiklik isteyen hastalarla ilgilenir; telefonla tek tek teyit ihtiyacı azalır.',
                },
                en: {
                    title: 'Appointment reminder and confirmation',
                    body: 'The front desk deals only with patients who want a change, and calling everyone to confirm becomes less necessary.',
                },
            },
            {
                tr: {
                    title: 'Mesai dışı ilk cevap',
                    body: 'Hasta mesajının görüldüğünü bilir; ekip sabah özetlerle ve öncelik sırasıyla başlar.',
                },
                en: {
                    title: 'First answer after hours',
                    body: 'Patients know their message was seen, and the team starts the day with summaries and clear priorities.',
                },
            },
            {
                tr: {
                    title: 'İlk kez yazan hasta',
                    body: 'Yeni hastanın temel iletişim bilgileri, sağlık verisine dokunmadan toplanır.',
                },
                en: {
                    title: 'First-time patient',
                    body: "A new patient's basic contact details are collected without touching health data.",
                },
            },
        ],
    },
    education: {
        slug: 'education',
        summary: {
            tr: 'Kayıt dönemi sorularına ilk cevap, aday takibi, ders hatırlatmaları ve velilerle izinli iletişim.',
            en: 'First answers during enrolment, prospect follow-up, class reminders and consent-based messaging with parents.',
        },
        templates: [
            {
                key: 'class_reminder',
                category: 'UTILITY',
                tr: {
                    name: 'ders_hatirlatma',
                    body: 'Sayın {{1}}, {{2}} için {{3}} tarihindeki dersin hatırlatmasıdır. Saat: {{4}}. Bir değişiklik olursa size buradan bildireceğiz.',
                    buttons: [],
                },
                en: {
                    name: 'class_reminder',
                    body: 'Dear {{1}}, this is a reminder about the {{2}} class on {{3}}. Time: {{4}}. We will let you know here if anything changes.',
                    buttons: [],
                },
            },
            {
                key: 'enrolment_open',
                category: 'MARKETING',
                tr: {
                    name: 'kayit_donemi',
                    body: 'Merhaba {{1}}, {{2}} dönemi kayıtlarımız başladı. Programlarımızı incelemek ve ön kayıt oluşturmak için aşağıdaki bağlantıyı kullanabilirsiniz. Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                    buttons: ['Programları incele', 'Danışmanla görüş'],
                },
                en: {
                    name: 'enrolment_open',
                    body: 'Hello {{1}}, enrolment for {{2}} is now open. Use the link below to browse our programmes and pre-register. Reply STOP if you would rather not receive messages.',
                    buttons: ['Browse programmes', 'Talk to an adviser'],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'Kayıt dönemi soruları',
                    body: 'Kayıt ekibi her adayı, ne istediğini bilerek ve bilgileri hazır olarak karşılar.',
                },
                en: {
                    title: 'Enrolment questions',
                    body: 'Admissions meets every prospect knowing what they want, with their details ready.',
                },
            },
            {
                tr: {
                    title: 'Ders ve sınav hatırlatması',
                    body: 'Hangi velinin hatırlatmayı aldığını ve okuduğunu görürsünüz.',
                },
                en: {
                    title: 'Class and exam reminder',
                    body: 'You see which parents received the reminder and read it.',
                },
            },
            {
                tr: {
                    title: 'Sessiz kalan adayın takibi',
                    body: 'Hiçbir aday unutulmaz; takip yalnızca mesaj almayı kabul edenlere yapılır.',
                },
                en: {
                    title: 'Following up quiet prospects',
                    body: 'No prospect is forgotten, and follow-ups go only to those who agreed to receive messages.',
                },
            },
        ],
    },
    travel: {
        slug: 'travel-and-hotels',
        summary: {
            tr: 'Rezervasyon onayı, varış öncesi bilgi, gece sorularına ilk cevap ve konaklama sonrası geri bildirim.',
            en: 'Booking confirmations, pre-arrival details, first answers at night and feedback after the stay.',
        },
        templates: [
            {
                key: 'booking_confirmation',
                category: 'UTILITY',
                tr: {
                    name: 'rezervasyon_onayi',
                    body: 'Sayın {{1}}, {{2}} ile {{3}} tarihleri arasındaki rezervasyonunuz onaylandı. Rezervasyon numaranız: {{4}}. Giriş saati: {{5}}.',
                    buttons: [],
                },
                en: {
                    name: 'booking_confirmation',
                    body: 'Dear {{1}}, your booking from {{2}} to {{3}} is confirmed. Your booking number is {{4}}. Check-in time: {{5}}.',
                    buttons: [],
                },
            },
            {
                key: 'arrival_details',
                category: 'UTILITY',
                tr: {
                    name: 'varis_bilgisi',
                    body: 'Merhaba {{1}}, {{2}} tarihindeki varışınız için bilgiler: {{3}}. Sorularınızı bu sohbetten yazabilirsiniz.',
                    buttons: ['Transfer istiyorum', 'Soru sormak istiyorum'],
                },
                en: {
                    name: 'arrival_details',
                    body: 'Hello {{1}}, here are the details for your arrival on {{2}}: {{3}}. You can send any questions in this chat.',
                    buttons: ["I'd like a transfer", 'I have a question'],
                },
            },
            {
                key: 'stay_feedback',
                category: 'MARKETING',
                tr: {
                    name: 'konaklama_degerlendirme',
                    body: 'Merhaba {{1}}, {{2}} konaklamanız için teşekkür ederiz. Deneyiminizi bizimle paylaşır mısınız? Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                    buttons: ['Memnun kaldım', 'Sorun yaşadım'],
                },
                en: {
                    name: 'stay_feedback',
                    body: 'Hello {{1}}, thank you for staying with us at {{2}}. Would you share how it went? Reply STOP if you would rather not receive messages.',
                    buttons: ['I was happy', 'I had a problem'],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'Rezervasyon onayı ve varış bilgisi',
                    body: 'Misafir gerekli bilgileri varıştan önce alır; resepsiyon yalnızca talepleri ele alır.',
                },
                en: {
                    title: 'Booking confirmation and arrival details',
                    body: 'Guests get what they need before arrival, and reception handles only the requests.',
                },
            },
            {
                tr: {
                    title: 'Gece gelen fiyat ve müsaitlik soruları',
                    body: 'Gece yazan misafir cevapsız kalmaz; satış ekibi sabah teklif için gereken bilgilerle başlar.',
                },
                en: {
                    title: 'Late-night price and availability questions',
                    body: 'Guests who write at night are not left without an answer, and sales starts the morning with what it needs for a quote.',
                },
            },
            {
                tr: {
                    title: 'Konaklama sonrası geri bildirim',
                    body: 'Sorun yaşayan misafirle hızla ilgilenir, memnun misafirleri ayrı bir listede toplarsınız.',
                },
                en: {
                    title: 'Feedback after the stay',
                    body: 'You deal quickly with guests who had a problem and keep happy guests in a separate list.',
                },
            },
        ],
    },
    realestate: {
        slug: 'real-estate',
        summary: {
            tr: 'İlan sorularına ilk cevap, aday bilgisi toplama, gösterim randevusu bildirimi ve izinli portföy duyuruları.',
            en: 'First answers to listing enquiries, prospect qualification, viewing notices and listing announcements to buyers who opted in.',
        },
        templates: [
            {
                key: 'viewing_appointment',
                category: 'UTILITY',
                tr: {
                    name: 'gosterim_randevusu',
                    body: 'Merhaba {{1}}, {{2}} tarihinde saat {{3}} için {{4}} adresindeki gösterim randevunuz oluşturuldu. Danışmanınız: {{5}}.',
                    buttons: ['Saati değiştirmek istiyorum'],
                },
                en: {
                    name: 'viewing_appointment',
                    body: 'Hello {{1}}, your viewing on {{2}} at {{3}} at {{4}} is booked. Your agent: {{5}}.',
                    buttons: ['I want to change the time'],
                },
            },
            {
                key: 'new_listings',
                category: 'MARKETING',
                tr: {
                    name: 'yeni_portfoy',
                    body: 'Merhaba {{1}}, aradığınız kriterlere uygun {{2}} bölgesinde yeni ilanlarımız var. Ayrıntıları aşağıdan inceleyebilirsiniz. Mesaj almak istemiyorsanız DUR yazabilirsiniz.',
                    buttons: ['İlanları incele', 'Danışmanla görüş'],
                },
                en: {
                    name: 'new_listings',
                    body: 'Hello {{1}}, we have new listings in {{2}} that match what you are looking for. See the details below. Reply STOP if you would rather not receive messages.',
                    buttons: ['View listings', 'Talk to an agent'],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'İlan sorusundan nitelikli adaya',
                    body: 'Danışman her görüşmeye adayın ne aradığını bilerek başlar.',
                },
                en: {
                    title: 'From listing enquiry to qualified prospect',
                    body: 'The agent starts every conversation knowing what the prospect is looking for.',
                },
            },
            {
                tr: {
                    title: 'Gösterim randevusu',
                    body: 'Randevu bilgileri tek mesajda gider, değişiklik talepleri doğru danışmana ulaşır.',
                },
                en: {
                    title: 'Viewing appointment',
                    body: 'Viewing details arrive in one message, and change requests reach the right agent.',
                },
            },
            {
                tr: {
                    title: 'Yeni portföy duyurusu',
                    body: 'Duyuru yalnızca izin veren ve kriterleri uyan adaylara gider.',
                },
                en: {
                    title: 'New listing announcement',
                    body: 'The announcement reaches only prospects who agreed and match the criteria.',
                },
            },
        ],
    },
    services: {
        slug: 'service-businesses',
        summary: {
            tr: 'Randevu hatırlatma, iş tamamlandı bildirimi, cevapsız mesaj uyarısı ve fiyat sorularına ilk cevap.',
            en: 'Appointment reminders, job-done notices, alerts for unanswered messages and a first answer to price questions.',
        },
        templates: [
            {
                key: 'appointment_reminder',
                category: 'UTILITY',
                tr: {
                    name: 'randevu_hatirlatma',
                    body: 'Merhaba {{1}}, yarın saat {{2}} için {{3}} randevunuz bulunuyor. Gelemeyecekseniz lütfen aşağıdan bildirin.',
                    buttons: ['Onaylıyorum', 'Değiştirmek istiyorum'],
                },
                en: {
                    name: 'appointment_reminder',
                    body: 'Hello {{1}}, you have an appointment tomorrow at {{2}} for {{3}}. If you cannot make it, please let us know below.',
                    buttons: ['Confirm', 'I want to reschedule'],
                },
            },
            {
                key: 'job_done',
                category: 'UTILITY',
                tr: {
                    name: 'is_tamamlandi',
                    body: 'Merhaba {{1}}, {{2}} işleminiz tamamlandı. Toplam tutar: {{3}}. Teslim almak için {{4}} saatine kadar uğrayabilirsiniz.',
                    buttons: [],
                },
                en: {
                    name: 'job_done',
                    body: 'Hello {{1}}, your {{2}} is complete. Total: {{3}}. You can collect it until {{4}}.',
                    buttons: [],
                },
            },
        ],
        tips: [
            {
                tr: {
                    title: 'Randevu hatırlatma',
                    body: 'Müşteri randevusunu hatırlar, değişiklik isteyenler doğrudan ekibe ulaşır.',
                },
                en: {
                    title: 'Appointment reminder',
                    body: 'Customers remember their appointment, and those who want a change reach the team directly.',
                },
            },
            {
                tr: {
                    title: 'İş tamamlandı bildirimi',
                    body: 'Müşteri durumu sormak için aramaz; ekip işini bölmeden çalışır.',
                },
                en: {
                    title: 'Job-done notice',
                    body: 'Customers do not call to ask, and the team works without interruptions.',
                },
            },
            {
                tr: {
                    title: 'Cevapsız kalan mesaj uyarısı',
                    body: 'Hiçbir müşteri mesajı sahipsiz kalmaz.',
                },
                en: {
                    title: 'Alert for unanswered messages',
                    body: 'No customer message is left without an owner.',
                },
            },
            {
                tr: {
                    title: 'Fiyat sorularına ilk cevap',
                    body: 'Müşteri ilk cevabı beklemeden alır; ekip teklif için gereken bilgilerle döner.',
                },
                en: {
                    title: 'First answer to price questions',
                    body: 'Customers get a first answer without waiting, and the team follows up with what it needs for a quote.',
                },
            },
        ],
    },
};
