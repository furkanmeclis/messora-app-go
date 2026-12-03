/**
 * The setup wizard's sector step and the sector guide: the
 * sectors (the website's solution pages plus "other"), and for each one
 * the template examples, automation presets with the sector's starting
 * values and quick tips the guide recommends. Pure: unit-tested.
 */
import { SECTOR_CONTENT, type GuideTemplate } from './sector-content.ts';
import { isLocale } from '../i18n/config.ts';

export const INDUSTRIES = [
    'ecommerce',
    'retail',
    'health',
    'education',
    'travel',
    'realestate',
    'services',
    'other',
] as const;
export type Industry = (typeof INDUSTRIES)[number];

export function isIndustry(v: unknown): v is Industry {
    return (INDUSTRIES as readonly unknown[]).includes(v);
}

type Lang = 'tr' | 'en';
const lang = (locale: string): Lang => (locale.startsWith('tr') ? 'tr' : 'en');

/** A preset the guide recommends, with the sector's starting values. */
export type PresetSuggestion = {
    key: string;
    /** Values for InstallAutomationPresetRequest (per language). */
    values?: {
        step_id: string;
        field: 'text' | 'tag';
        value: { tr: string; en: string };
    }[];
};

const welcome = (tr: string, en: string): PresetSuggestion => ({
    key: 'welcome',
    values: [{ step_id: 'welcome_reply', field: 'text', value: { tr, en } }],
});

/** Automation presets per sector (keys of apps/backend/internal/modules/automation/presets). */
const PRESETS: Record<Industry, PresetSuggestion[]> = {
    ecommerce: [
        welcome(
            'Merhaba {{first_name}}, mağazamıza yazdığınız için teşekkürler! Sipariş, kargo ya da ürünlerle ilgili nasıl yardımcı olabiliriz?',
            'Hello {{first_name}}, thanks for writing to our store! How can we help with an order, a delivery or a product?',
        ),
        { key: 'ai_auto_reply' },
        { key: 'campaign_follow_up' },
        { key: 'unsubscribe_request' },
    ],
    retail: [
        welcome(
            'Merhaba {{first_name}}, mağazamıza hoş geldiniz! Stok, çalışma saatleri ya da kampanyalarla ilgili sorularınızı buradan sorabilirsiniz.',
            'Hello {{first_name}}, welcome to our store! Ask us here about stock, opening hours or offers.',
        ),
        { key: 'positive_feedback' },
        { key: 'campaign_follow_up' },
        { key: 'unsubscribe_request' },
    ],
    health: [
        welcome(
            'Merhaba {{first_name}}, kliniğimize yazdığınız için teşekkürler. Randevu ve bilgi talepleriniz için size kısa sürede dönüş yapacağız.',
            'Hello {{first_name}}, thank you for contacting our clinic. We will get back to you shortly about appointments and questions.',
        ),
        { key: 'handoff_to_agent' },
        { key: 'window_reminder' },
        { key: 'unsubscribe_request' },
    ],
    education: [
        welcome(
            'Merhaba {{first_name}}, bize yazdığınız için teşekkürler! Programlar, ücretler ve kayıt tarihleri hakkında size yardımcı olabiliriz.',
            'Hello {{first_name}}, thanks for writing! We can help with programmes, fees and enrolment dates.',
        ),
        { key: 'collect_customer_info' },
        { key: 'follow_up_unanswered' },
        { key: 'campaign_follow_up' },
    ],
    travel: [
        welcome(
            'Merhaba {{first_name}}, bize yazdığınız için teşekkürler! Rezervasyon, transfer ve konaklamanızla ilgili sorularınızı buradan iletebilirsiniz.',
            'Hello {{first_name}}, thanks for writing! Send us your questions about bookings, transfers and your stay here.',
        ),
        { key: 'ai_auto_reply' },
        { key: 'positive_feedback' },
        { key: 'negative_feedback' },
    ],
    realestate: [
        welcome(
            'Merhaba {{first_name}}, ilanlarımızla ilgilendiğiniz için teşekkürler! Hangi bölgede ve bütçede bir mülk aradığınızı yazarsanız danışmanımız size dönecek.',
            'Hello {{first_name}}, thanks for your interest in our listings! Tell us the area and budget you have in mind and an agent will get back to you.',
        ),
        { key: 'collect_customer_info' },
        { key: 'handoff_to_agent' },
        { key: 'detect_silent_customers' },
    ],
    services: [
        welcome(
            'Merhaba {{first_name}}, bize yazdığınız için teşekkürler! Randevu ya da fiyat bilgisi için ihtiyacınızı kısaca yazmanız yeterli.',
            'Hello {{first_name}}, thanks for writing! Briefly describe what you need for an appointment or a quote.',
        ),
        { key: 'handoff_to_agent' },
        { key: 'negative_feedback' },
        { key: 'follow_up_unanswered' },
    ],
    other: [
        welcome(
            'Merhaba {{first_name}}, bize yazdığınız için teşekkürler! Size nasıl yardımcı olabiliriz?',
            'Hello {{first_name}}, thanks for writing to us! How can we help?',
        ),
        { key: 'handoff_to_agent' },
        { key: 'unsubscribe_request' },
    ],
};

/** The website's solution page of a sector ("other" has none). */
export function solutionPath(industry: Industry, locale: string): string {
    const slug = SECTOR_CONTENT[industry]?.slug;
    const prefix = !isLocale(locale)
        ? '/en'
        : locale === 'tr'
          ? ''
          : `/${locale}`;
    return slug ? `${prefix}/solutions/${slug}` : `${prefix}/solutions`;
}

export type SectorGuide = {
    industry: Industry;
    summary: string | null;
    templates: {
        key: string;
        name: string;
        category: GuideTemplate['category'];
        body: string;
        buttons: string[];
    }[];
    presets: PresetSuggestion[];
    tips: { title: string; body: string }[];
};

/** The guide of a sector in the panel language. */
export function sectorGuide(industry: Industry, locale: string): SectorGuide {
    const l = lang(locale);
    const c = SECTOR_CONTENT[industry];
    return {
        industry,
        summary: c ? c.summary[l] : null,
        templates: (c?.templates ?? []).map((t) => ({
            key: t.key,
            category: t.category,
            ...t[l],
        })),
        presets: PRESETS[industry],
        tips: (c?.tips ?? []).map((t) => t[l]),
    };
}

/** Everything the guide recommends, selected by default. */
export function defaultSelection(guide: SectorGuide): {
    templates: string[];
    automations: string[];
} {
    return {
        templates: guide.templates.map((t) => t.key),
        automations: guide.presets.map((p) => p.key),
    };
}

/** Sample values for {{n}} (Meta asks for examples of every variable). */
const SAMPLES: Record<Lang, string[]> = {
    tr: ['Ayşe', '12345', '25 Mart', '14:30', 'Merkez', 'TR123'],
    en: ['Ayse', '12345', '25 March', '2:30 PM', 'Central', 'TR123'],
};

/** Highest {{n}} of a text. */
export function variableCount(text: string): number {
    let n = 0;
    for (const m of text.matchAll(/\{\{(\d+)\}\}/g)) n = Math.max(n, +m[1]!);
    return n;
}

/** The CreateTemplateDraftRequest of a guide template. */
export function templateDraft(
    t: SectorGuide['templates'][number],
    industry: Industry,
    locale: string,
) {
    const l = lang(locale);
    const n = variableCount(t.body);
    const body: Record<string, unknown> = { type: 'BODY', text: t.body };
    if (n > 0) {
        body.example = {
            body_text: [
                Array.from(
                    { length: n },
                    (_, i) => SAMPLES[l][i] ?? `${i + 1}`,
                ),
            ],
        };
    }
    const components: Record<string, unknown>[] = [body];
    if (t.buttons.length > 0) {
        components.push({
            type: 'BUTTONS',
            buttons: t.buttons.map((text) => ({ type: 'QUICK_REPLY', text })),
        });
    }
    return {
        name: t.name,
        language: l,
        category: t.category,
        components,
        source: `sector:${industry}`,
    };
}

/** The InstallAutomationPresetRequest of a preset suggestion. */
export function presetInstall(p: PresetSuggestion, locale: string) {
    const l = lang(locale);
    return p.values
        ? {
              values: p.values.map((v) => ({
                  step_id: v.step_id,
                  field: v.field,
                  value: v.value[l],
              })),
          }
        : {};
}
