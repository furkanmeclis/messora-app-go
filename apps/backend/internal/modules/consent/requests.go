package consent

import "regexp"

// The usual ways of asking a business to stop writing, in the six panel
// languages. They count as an opt-out request next to the company's own
// phrases, whatever its language and lists: a person confirms, marketing
// waits meanwhile. Patterns see normalized text (Normalize) between spaces.
//
// They are about messages to the person who writes. "Don't send the blue one"
// or "bulk message sending" are ordinary messages: sending_test.go has both
// kinds.

// asksToStop reports whether normalized text asks the business to stop
// writing.
func asksToStop(n string) bool {
	padded := " " + n + " "
	if aboutSettings.MatchString(padded) {
		return false
	}
	for _, re := range stopRequests {
		if re.MatchString(padded) {
			return true
		}
	}
	return false
}

// aboutSettings: a question how something is done, not a request to stop.
var aboutSettings = regexp.MustCompile(` (nasil|ayar\w*|ozelli\w+|musterilerime|how (do|can) (i|we)|wie kann ich|comment (faire|puis)|come (faccio|posso)|como (hago|puedo)) `)

//nolint:misspell // six languages
var stopRequests = []*regexp.Regexp{
	// Turkish. The polite form ("yazmayın") is only an imperative; the plain
	// one ("mesaj gönderme") is a noun too, so it needs "bana", "bir daha" …
	regexp.MustCompile(`^ (lutfen |artik )?(yazma|yazmayin|yazmayiniz|mesaj atma)( artik| lutfen| bana| bir daha)* $`),
	regexp.MustCompile(` (mesaj|mesajlar|sms|reklam)( falan| filan)? (atmayin|gondermeyin|yollamayin|yazmayin)(iz)? `),
	regexp.MustCompile(` (bana|bize|bir daha|tekrar|artik)( bana| bize| bir daha| tekrar| artik| lutfen| boyle| mesaj| sms| reklam| sey| seyler)* (yazmayin|atmayin|gondermeyin|yollamayin)(iz)? `),
	regexp.MustCompile(` (bana|bize|bir daha|artik)( bana| bize| bir daha| tekrar| artik| lutfen| boyle| mesaj| sms| reklam| sey| seyler)* (yazma|atma|gonderme|yollama)( artik| lutfen| bir daha)* $`),
	regexp.MustCompile(` (yazmayin|atmayin|gondermeyin)(iz)? (dedim|diyorum|demistim|dedik|artik|bana|bize) `),
	regexp.MustCompile(` (yazmayi|atmayi|gondermeyi|yollamayi|mesajlari) (birak|kes)(in|iniz|in artik|ir misiniz|ir misin)? `),
	regexp.MustCompile(` (mesaj|mesajlar|mesajiniz|mesajlariniz|mesajlarinizi|sms|reklam)( artik| bir daha| tekrar| falan| filan)* (gelmesin|istemiyorum|istemiyoruz|almak istemiyorum|almak istemiyoruz) `),
	regexp.MustCompile(` (beni|bizi) (rahatsiz|taciz) etmeyin(iz)? |^ (lutfen )?rahatsiz etmeyin(iz)?( lutfen)? $`),
	regexp.MustCompile(` (beni|bizi|numarami|numaramizi)( lutfen)? (listenizden|listeden|listelerinizden|rehberinizden)( lutfen)? (cikar|cikart|sil)(in|iniz|ir misiniz)? `),

	// English.
	regexp.MustCompile(` stop (messaging|texting|contacting|spamming|writing( to)?) (me|us) `),
	regexp.MustCompile(` stop sending( me| us)?( any| these| this| your| more| marketing| promotional)* (message|messages|texts|ads|spam|sms|promotions) `),
	regexp.MustCompile(` (do not|don t|dont|never|please don t|stop) (ever )?(message|text|contact|spam|write( to)?) (me|us) (again|anymore|any more|please|ever) |^ (please )?(do not|don t|dont|never) (ever )?(message|text|contact|spam|write( to)?) (me|us)( please)? $`),
	regexp.MustCompile(` (do not|don t|dont) (send|write)( me| us)( any| your| these| more| marketing| promotional)* (messages|texts|ads|spam|sms|promotions) `),
	regexp.MustCompile(` (do not|don t|dont) want( to| receive| get| any| your| these| more| marketing| promotional)* (messages|texts|ads|spam|promotions) `),
	regexp.MustCompile(` (remove|take|delete) (me|us|my number|our number) (from|off) (your|the|this)( \w+)? list |^ (please )?(leave me alone|no more messages)( please)? $`),

	// German.
	regexp.MustCompile(` (schreib|schreibt|schreiben sie|kontaktieren sie|kontaktiert) (mir|uns|mich)( bitte)? (nicht mehr|nie wieder|nie mehr) `),
	regexp.MustCompile(` (schick|schickt|schicken sie|senden sie|sendet) (mir|uns)( bitte)? keine( \w+)? (nachrichten|werbung|mitteilungen)( mehr)? `),
	regexp.MustCompile(` (will|mochte|wollen|mochten)( ich| wir)? keine (weiteren |weitere )?(nachrichten|werbung|mitteilungen)( mehr)?( von ihnen| von euch)?( erhalten| bekommen)? `),
	regexp.MustCompile(` (horen sie|hort|hor)( bitte)? auf( mir| uns)?( nachrichten| werbung)? zu (schreiben|schicken|senden) | lass(en sie|t)? mich in ruhe `),
	regexp.MustCompile(` (nehmen|streichen|loschen) sie (mich|meine nummer)( bitte)? (aus|von) (ihrer|der)( \w+)? liste `),

	// French. An apostrophe became a space.
	regexp.MustCompile(` ne (m|me|nous) (ecri|contact)\w+ plus | arretez? (de |d )(m |me |nous )(ecrire|contacter|envoyer (des|vos) (messages|sms|publicites)) `),
	regexp.MustCompile(` ne (m|me|nous) envo\w+ plus (de |vos |d autres )?(messages?|sms|publicites?|pub) `),
	regexp.MustCompile(` ne (veux|souhaite|voulons|souhaitons) plus (de (vos )?|recevoir (de |vos |de vos )?)(messages?|sms|publicites?|pub) `),
	regexp.MustCompile(` laissez? moi tranquille | (retirez|supprimez|enlevez) (moi|mon numero) de (votre|vos|la) listes? `),

	// Italian.
	regexp.MustCompile(` non (mi |ci )?(scriv|contatt)\w+ piu | non (mi |ci )?(mand|invi)\w+ (piu )?(altri |questi )?(messaggi|pubblicita|sms) `),
	regexp.MustCompile(` (smett\w+|smetti) di (scriver|contattar)(mi|ci|e) | (smett\w+|smetti) di (mandar|inviar)(mi|ci|e) (messaggi|pubblicita|sms) `),
	regexp.MustCompile(` non (voglio|vogliamo) (piu )?(ricevere )?(piu )?(altri |vostri |i vostri |questi )?(messaggi|pubblicita|sms) `),
	regexp.MustCompile(` lasciatemi in pace | (toglietemi|cancellatemi|rimuovetemi) dalla( vostra)? lista `),

	// Spanish.
	regexp.MustCompile(` (no|nunca) (me|nos) (escrib|contact)\w+ mas | (no|nunca) (me|nos) (mand|envi)\w+ (mas )?(mensajes|publicidad|sms) `),
	regexp.MustCompile(` dej\w+ de (escribir|contactar|molestar)(me|nos) | dej\w+ de (mandar|enviar)(me|nos)? (mensajes|publicidad|sms) `),
	regexp.MustCompile(` no (quiero|queremos|deseo) (recibir )?(mas |sus |estos |mas de sus )?(mensajes|publicidad|sms) `),
	regexp.MustCompile(` dejenme en paz | (quitenme|borrenme|eliminenme|saquenme) de (su|la) lista `),
}
