/**
 * The setup wizard's sector step and the sector guide: the
 * sectors (the website's solution pages plus "other"), and for each one
 * the template examples, the ready automations (Market packs) and quick
 * tips the guide recommends. Pure: unit-tested.
 */
import {
    SECTOR_TEXTS,
    SECTORS,
    type GuideCategory,
    type TemplateText,
} from './sector-content.ts';
import { isLocale, type Locale } from '../i18n/config.ts';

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

/** The guide's language (also the templates' Meta language code). */
function lang(locale: string): Locale {
    const code = locale.slice(0, 2);
    return isLocale(code) ? code : 'en';
}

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
    const slug = industry === 'other' ? null : SECTORS[industry].slug;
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
    templates: (TemplateText & { key: string; category: GuideCategory })[];
    /** Market packs of ready automations (keys), installed from the Market. */
    packs: string[];
    tips: { title: string; body: string }[];
};

/** The guide of a sector in the panel language. */
export function sectorGuide(industry: Industry, locale: string): SectorGuide {
    if (industry === 'other') {
        return {
            industry,
            summary: null,
            templates: [],
            packs: PACKS.other,
            tips: [],
        };
    }
    const text = SECTOR_TEXTS[lang(locale)][industry];
    const texts: Record<string, TemplateText> = text.templates;
    const categories: Record<string, GuideCategory> =
        SECTORS[industry].templates;
    return {
        industry,
        summary: text.summary,
        templates: Object.entries(categories).map(([key, category]) => ({
            key,
            category,
            ...texts[key]!,
        })),
        packs: PACKS[industry],
        tips: text.tips,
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

/** Highest {{n}} of a text. */
export function variableCount(text: string): number {
    let n = 0;
    for (const m of text.matchAll(/\{\{(\d+)\}\}/g)) n = Math.max(n, +m[1]!);
    return n;
}

/** The body as a customer reads it: the samples in place of {{n}}. */
export function exampleText(t: Pick<TemplateText, 'body' | 'samples'>): string {
    return t.body.replace(
        /\{\{(\d+)\}\}/g,
        (all, n: string) => t.samples[+n - 1] ?? all,
    );
}

/** The CreateTemplateDraftRequest of a guide template. */
export function templateDraft(
    t: SectorGuide['templates'][number],
    industry: Industry,
    locale: string,
) {
    const body: Record<string, unknown> = { type: 'BODY', text: t.body };
    // Meta asks for a sample of every variable.
    if (t.samples.length > 0) body.example = { body_text: [t.samples] };
    const components: Record<string, unknown>[] = [body];
    if (t.buttons.length > 0) {
        components.push({
            type: 'BUTTONS',
            buttons: t.buttons.map((text) => ({ type: 'QUICK_REPLY', text })),
        });
    }
    return {
        name: t.name,
        language: lang(locale),
        category: t.category,
        components,
        source: `sector:${industry}`,
    };
}
