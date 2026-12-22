/**
 * The setup wizard's sector step and the sector guide: the
 * sectors (the website's solution pages plus "other"), and for each one
 * the template examples, the ready automations (Market packs) and quick
 * tips the guide recommends. Pure: unit-tested.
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

/**
 * The ready automations the guide recommends per sector: Market content
 * packs (category automation-recipes, extensions/automation-*), installed
 * from the Market with their privacy declaration, never from the guide.
 */
const PACKS: Record<Industry, string[]> = {
    ecommerce: [
        'automation-welcome',
        'automation-ai-reply',
        'automation-campaign-follow-up',
        'automation-unsubscribe',
    ],
    retail: [
        'automation-welcome',
        'automation-positive',
        'automation-campaign-follow-up',
        'automation-unsubscribe',
    ],
    health: [
        'automation-welcome',
        'automation-handoff',
        'automation-window-reminder',
        'automation-unsubscribe',
    ],
    education: [
        'automation-welcome',
        'automation-collect-info',
        'automation-follow-up',
        'automation-campaign-follow-up',
    ],
    travel: [
        'automation-welcome',
        'automation-ai-reply',
        'automation-positive',
        'automation-negative',
    ],
    realestate: [
        'automation-welcome',
        'automation-collect-info',
        'automation-handoff',
        'automation-silent',
    ],
    services: [
        'automation-welcome',
        'automation-handoff',
        'automation-negative',
        'automation-follow-up',
    ],
    other: [
        'automation-welcome',
        'automation-handoff',
        'automation-unsubscribe',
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
    /** Market packs of ready automations (keys), installed from the Market. */
    packs: string[];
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
        packs: PACKS[industry],
        tips: (c?.tips ?? []).map((t) => t[l]),
    };
}

/**
 * Everything the guide creates, selected by default: the templates. The
 * ready automations are Market packs the member installs there (each with
 * its privacy declaration), so the guide queues none.
 */
export function defaultSelection(guide: SectorGuide): {
    templates: string[];
    automations: string[];
} {
    return {
        templates: guide.templates.map((t) => t.key),
        automations: [],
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
