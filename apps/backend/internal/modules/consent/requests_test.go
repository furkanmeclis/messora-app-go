package consent

import "testing"

func TestAskingToStop(t *testing.T) {
	k := DefaultKeywords()
	for _, s := range []string{
		"Yazma", "yazma artık", "Yazmayın!", "Lütfen yazmayın", "Mesaj gelmesin", "Artık mesaj gelmesin lütfen", "bir daha mesaj atmayın bana",
		"Bana bir daha yazmayın", "bana mesaj atma", "Mesaj atmayı bırakın", "Şu mesajları kesin artık", "Reklam göndermeyin", "Size kaç kere yazmayın dedim",
		"Reklam mesajı değil mi bu, bir daha göndermeyin", "Mesajlarınızı almak istemiyorum", "Beni rahatsız etmeyin", "Numaramı listenizden silin", "MESAJ ATMAYINIZ",
		"Stop messaging me", "please stop sending me these messages", "Don't text me again", "don’t send me any more messages", "I don't want your ads", "Remove me from your mailing list", "Leave me alone",
		"Schreiben Sie mir bitte nicht mehr", "Schicken Sie mir keine Werbung mehr", "Ich möchte keine Nachrichten mehr", "Lassen Sie mich in Ruhe", "Hören Sie auf, mir zu schreiben",
		"Ne m'écrivez plus", "Arrêtez de m'écrire", "Je ne veux plus recevoir vos messages", "Ne m’envoyez plus de messages", "Laissez-moi tranquille",
		"Non scrivetemi più", "Smettetela di scrivermi", "Non voglio più ricevere messaggi", "Non mandatemi altri messaggi", "Lasciatemi in pace",
		"No me escriban más", "Dejen de escribirme", "No quiero recibir más mensajes", "no me manden publicidad", "Déjenme en paz",
	} {
		if got := k.Match(s); got != KindRequest {
			t.Errorf("%q: %q, want an opt-out request", s, got)
		}
	}
	for _, s := range []string{
		"Toplu mesaj gönderme fiyatı nedir?", "Toplu mesaj gönderme", "Mesaj atma özelliği var mı?", "Mavi olanı göndermeyin, siyah olsun", "Adresi yanlış yazmayın lütfen", "Faturayı bana göndermediniz",
		"Mesaj gelmedi", "Bana mesaj gelmiyor", "Size mesaj atmayı unuttum", "Gece mesaj gelmesin diye ayar var mı?", "Yazmaya devam edin", "Mesaj atın bana", "Ürünü listeden çıkarın", "Sipariş istemiyorum", "Mesajınızı aldım, teşekkürler",
		"Bana yazmadan önce arayın", "Kartın üstüne isim yazmayın", "Müşterilerime mesaj gelmesin istemiyorum",
		"When do you stop sending orders?", "Don't send me the red one", "I don't want the blue one", "Don't contact me by phone, write here", "How can I stop sending messages to old customers?", "I got no messages", "Can you message me?",
		"Ich bekomme keine Nachrichten", "Schicken Sie mir keine Rechnung per Post", "Ich möchte keine Lieferung am Montag", "Schreiben Sie mir bitte",
		"Ne m'envoyez pas la facture", "Je n'ai plus de messages", "Écrivez-moi demain", "Je ne veux plus de ce produit",
		"Non mi avete scritto", "Non voglio il rosso", "Non mandatemi quello blu", "Non ho più messaggi",
		"No me envíen el rojo", "No quiero el azul", "No me llegan mensajes", "Me pueden escribir más tarde",
	} {
		if got := k.Match(s); got != "" {
			t.Errorf("%q: %q, want none", s, got)
		}
	}
	// A company without any phrase of its own is asked all the same.
	if (Keywords{}).Match("bir daha mesaj atmayın") != KindRequest {
		t.Error("needs the company's list")
	}
}
