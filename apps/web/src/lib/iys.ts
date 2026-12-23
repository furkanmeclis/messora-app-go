/**
 * The İYS rule in the panel (docs/IYS.md): the campaign gate and its
 * wording. The gate's text is versioned with the API (text_version of the
 * campaign preflight); a choice is recorded with the version shown. Pure:
 * unit-tested.
 */
import type { Locale } from '../i18n/config.ts';

/** The version of the gate's text (campaigns.IYSGateTextVersion). */
export const GATE_TEXT_VERSION = 'iys-gate-2026-12';

export type GateChoice = 'install' | 'consented_only';

type PreflightIys = {
    required: boolean;
    extension_active: boolean;
    unconsented: number;
};

/**
 * What the gate offers: install the free extension, or send only to people
 * who consented. Never a way to send anyway; nothing when the platform
 * does not require İYS or the extension is active.
 */
export function gateChoices(p: PreflightIys | undefined | null): GateChoice[] {
    if (!p || !p.required || p.extension_active) return [];
    return ['install', 'consented_only'];
}

/** Whether starting would stop at the gate: required, no extension and
 * unconsented +90 numbers in an audience that is not consented-only. */
export function needsGate(
    p: PreflightIys | undefined | null,
    consentedOnly: boolean,
): boolean {
    return gateChoices(p).length > 0 && p!.unconsented > 0 && !consentedOnly;
}

/** The extension is installed and usable (GET /iys/status extension). */
export function iysExtensionActive(
    e: { state: string; configured: boolean } | undefined | null,
): boolean {
    return e?.state === 'active';
}

export type GateText = {
    title: string;
    body: string;
    install: string;
    installHint: string;
    consentedOnly: string;
    consentedOnlyHint: string;
    responsibility: string;
};

const TEXTS: Record<string, Record<Locale, GateText>> = {
    [GATE_TEXT_VERSION]: {
        en: {
            title: 'İYS rule for Turkish numbers',
            body: '{unconsented} of {inScope} Turkish (+90) numbers in this audience have no recorded marketing consent. Messora sends marketing templates to +90 numbers only with the İYS extension or recorded consent.',
            install: 'Install İYS (free)',
            installHint:
                'Connect your İYS integrator; Messora then checks each number with İYS before sending.',
            consentedOnly: 'Send only to people who consented',
            consentedOnlyHint:
                'Turkish numbers without recorded consent are skipped; everyone else gets the message.',
            responsibility:
                'Your business stays responsible for having and keeping the consent of the people you write to.',
        },
        tr: {
            title: 'Türkiye numaraları için İYS kuralı',
            body: 'Bu kitledeki {inScope} Türkiye (+90) numarasından {unconsented} tanesinin kayıtlı pazarlama izni yok. Messora +90 numaralara pazarlama şablonunu yalnızca İYS eklentisiyle ya da kayıtlı izinle gönderir.',
            install: 'İYS’yi kur (ücretsiz)',
            installHint:
                'İYS entegratörünüzü bağlayın; Messora her numarayı göndermeden önce İYS’ye sorar.',
            consentedOnly: 'Yalnızca izin verenlere gönder',
            consentedOnlyHint:
                'Kayıtlı izni olmayan Türkiye numaraları atlanır; diğer herkes mesajı alır.',
            responsibility:
                'Yazdığınız kişilerin iznini almak ve saklamak işletmenizin sorumluluğundadır.',
        },
        de: {
            title: 'İYS-Regel für türkische Nummern',
            body: '{unconsented} von {inScope} türkischen (+90) Nummern in dieser Zielgruppe haben keine erfasste Marketingeinwilligung. Messora sendet Marketingvorlagen an +90-Nummern nur mit der İYS-Erweiterung oder einer erfassten Einwilligung.',
            install: 'İYS installieren (kostenlos)',
            installHint:
                'Verbinden Sie Ihren İYS-Integrator; Messora prüft dann jede Nummer vor dem Senden bei İYS.',
            consentedOnly: 'Nur an Personen mit Einwilligung senden',
            consentedOnlyHint:
                'Türkische Nummern ohne erfasste Einwilligung werden übersprungen; alle anderen erhalten die Nachricht.',
            responsibility:
                'Ihr Unternehmen bleibt dafür verantwortlich, die Einwilligung der angeschriebenen Personen einzuholen und aufzubewahren.',
        },
        fr: {
            title: 'Règle İYS pour les numéros turcs',
            body: '{unconsented} des {inScope} numéros turcs (+90) de cette audience n’ont pas de consentement marketing enregistré. Messora n’envoie des modèles marketing vers des numéros +90 qu’avec l’extension İYS ou un consentement enregistré.',
            install: 'Installer İYS (gratuit)',
            installHint:
                'Connectez votre intégrateur İYS ; Messora vérifie alors chaque numéro auprès de l’İYS avant l’envoi.',
            consentedOnly: 'Envoyer uniquement aux personnes ayant consenti',
            consentedOnlyHint:
                'Les numéros turcs sans consentement enregistré sont ignorés ; tous les autres reçoivent le message.',
            responsibility:
                'Votre entreprise reste responsable d’obtenir et de conserver le consentement des personnes que vous contactez.',
        },
        it: {
            title: 'Regola İYS per i numeri turchi',
            body: '{unconsented} dei {inScope} numeri turchi (+90) di questo pubblico non hanno un consenso marketing registrato. Messora invia modelli di marketing a numeri +90 solo con l’estensione İYS o un consenso registrato.',
            install: 'Installa İYS (gratis)',
            installHint:
                'Collega il tuo integratore İYS; Messora controlla poi ogni numero con İYS prima dell’invio.',
            consentedOnly: 'Invia solo a chi ha dato il consenso',
            consentedOnlyHint:
                'I numeri turchi senza consenso registrato vengono saltati; tutti gli altri ricevono il messaggio.',
            responsibility:
                'La tua azienda resta responsabile di ottenere e conservare il consenso delle persone a cui scrivi.',
        },
        es: {
            title: 'Regla de İYS para números turcos',
            body: '{unconsented} de {inScope} números turcos (+90) de esta audiencia no tienen un consentimiento de marketing registrado. Messora envía plantillas de marketing a números +90 solo con la extensión İYS o un consentimiento registrado.',
            install: 'Instalar İYS (gratis)',
            installHint:
                'Conecta tu integrador de İYS; Messora comprobará cada número con İYS antes de enviar.',
            consentedOnly: 'Enviar solo a quienes dieron su consentimiento',
            consentedOnlyHint:
                'Los números turcos sin consentimiento registrado se omiten; todos los demás reciben el mensaje.',
            responsibility:
                'Tu empresa sigue siendo responsable de obtener y conservar el consentimiento de las personas a las que escribes.',
        },
    },
};

/** The gate's text in a language, counts filled in. An unknown version
 * falls back to the current one. */
export function gateText(
    locale: Locale,
    counts: { inScope: number; unconsented: number },
    version: string = GATE_TEXT_VERSION,
    fmt: (n: number) => string = String,
): GateText {
    const g = (TEXTS[version] ?? TEXTS[GATE_TEXT_VERSION]!)[locale];
    return {
        ...g,
        body: g.body
            .replace('{inScope}', fmt(counts.inScope))
            .replace('{unconsented}', fmt(counts.unconsented)),
    };
}

/** Turkish opt-out phrases the İYS settings suggest adding to the stop
 * words (whole words or phrases, any case). */
export const TURKISH_STOP_PHRASES = [
    'RET',
    'İPTAL',
    'istemiyorum',
    'mesaj istemiyorum',
    'abonelikten çık',
];

/** The stop list with the phrases it lacks (any case), at most 50. */
export function mergeKeywords(
    list: readonly string[],
    add: readonly string[],
): string[] {
    const seen = new Set(list.map((w) => w.toLocaleLowerCase('tr')));
    const out = [...list];
    for (const w of add) {
        const k = w.toLocaleLowerCase('tr');
        if (seen.has(k) || out.length >= 50) continue;
        seen.add(k);
        out.push(w);
    }
    return out;
}

/** The report's deadline has passed and it is not sent. */
export function overdue(
    r: { due_at: string; state: string },
    now: Date = new Date(),
): boolean {
    return (
        (r.state === 'awaiting_approval' ||
            r.state === 'queued' ||
            r.state === 'failed') &&
        Date.parse(r.due_at) < now.getTime()
    );
}

/** The evidence export's address for a date range (YYYY-MM-DD). */
export function evidenceHref(from: string, to: string): string {
    return `/bff/iys/evidence?${new URLSearchParams({ from, to })}`;
}
