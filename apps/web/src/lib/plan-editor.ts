/**
 * The platform admin's plan editor model: a draft of a plan,
 * its validation and the PATCH that saves only what changed. Kept free of
 * React so it is unit tested.
 */

export type PlanLimitsDraft = Record<string, number>;
export type PlanFeaturesDraft = Record<string, boolean>;

export type PlanDraft = {
    key: string;
    name_tr: string;
    name_en: string;
    description_tr: string;
    description_en: string;
    sort_order: number;
    limits: PlanLimitsDraft;
    features: PlanFeaturesDraft;
    price_monthly: string;
    price_yearly: string;
    custom_pricing: boolean;
    active: boolean;
    public: boolean;
};

export type PlanLike = {
    key: string;
    name_tr: string;
    name_en: string;
    description_tr: string;
    description_en: string;
    sort_order: number;
    limits: Record<string, number>;
    features: Record<string, boolean>;
    price_monthly: string | null;
    price_yearly: string | null;
    custom_pricing: boolean;
    active: boolean;
    public: boolean;
};

export const GIB = 1024 ** 3;

type CatalogueFeature = {
    key: string;
    status: string;
    /** The Market extension a moved feature became. */
    extension?: string;
};

/**
 * AI always runs on Messora's own keys (Settings → AI keys), so the admin
 * panel no longer offers a company's own ones.
 */
export const RETIRED_FEATURES: readonly string[] = ['byo_ai_keys'];

/**
 * The features the editor switches: not the planned or retired ones, and not
 * those that became Market extensions (the plan matrix decides them; the API
 * ignores them when a plan is saved).
 */
export function editableFeatures(
    catalogue: readonly CatalogueFeature[],
): string[] {
    return catalogue
        .filter(
            (f) =>
                f.status !== 'planned' &&
                !f.extension &&
                !RETIRED_FEATURES.includes(f.key),
        )
        .map((f) => f.key);
}

/** A new plan's draft, or an existing plan's. */
export function draftOf(
    p: PlanLike | null,
    limitKeys: string[],
    featureKeys: string[],
): PlanDraft {
    const limits: PlanLimitsDraft = {};
    for (const k of limitKeys) limits[k] = p?.limits[k] ?? 0;
    const features: PlanFeaturesDraft = {};
    for (const k of featureKeys) features[k] = p?.features[k] ?? false;
    return {
        key: p?.key ?? '',
        name_tr: p?.name_tr ?? '',
        name_en: p?.name_en ?? '',
        description_tr: p?.description_tr ?? '',
        description_en: p?.description_en ?? '',
        sort_order: p?.sort_order ?? 50,
        limits,
        features,
        price_monthly: p?.price_monthly ?? '',
        price_yearly: p?.price_yearly ?? '',
        custom_pricing: p?.custom_pricing ?? false,
        active: p?.active ?? true,
        public: p?.public ?? true,
    };
}

export type PlanErrors = Partial<Record<string, string>>;

const PRICE = /^[0-9]{1,10}(\.[0-9]{1,2})?$/;
const KEY = /^[a-z][a-z0-9_-]{1,30}$/;

/**
 * Field → message key of what is wrong (admin.plans.errors.*); empty when
 * the draft can be saved.
 */
export function validate(d: PlanDraft, isNew: boolean): PlanErrors {
    const e: PlanErrors = {};
    if (isNew && !KEY.test(d.key)) e.key = 'key';
    for (const f of ['name_tr', 'name_en'] as const) {
        const n = d[f].trim().length;
        if (n === 0) e[f] = 'required';
        else if (n > 60) e[f] = 'tooLong';
    }
    for (const f of ['description_tr', 'description_en'] as const)
        if (d[f].length > 500) e[f] = 'tooLong';
    for (const f of ['price_monthly', 'price_yearly'] as const) {
        const v = d[f].trim().replace(',', '.');
        if (v && !PRICE.test(v)) e[f] = 'price';
    }
    for (const [k, v] of Object.entries(d.limits))
        if (!Number.isFinite(v) || v < 0 || !Number.isInteger(v))
            e[`limits.${k}`] = 'limit';
    return e;
}

/** A price as the API takes it ("" → null; a decimal comma allowed). */
export function priceValue(v: string): string | null {
    const s = v.trim().replace(',', '.');
    return s === '' ? null : s;
}

/** Yearly more than 12 monthly payments is likely a typo. */
export function yearlyWarning(d: PlanDraft): boolean {
    const m = Number(priceValue(d.price_monthly) ?? NaN);
    const y = Number(priceValue(d.price_yearly) ?? NaN);
    return Number.isFinite(m) && Number.isFinite(y) && y > m * 12;
}

function same(a: unknown, b: unknown) {
    return JSON.stringify(a) === JSON.stringify(b);
}

/** Only the fields that changed (limits and features key by key). */
export function patchOf(
    base: PlanDraft,
    d: PlanDraft,
): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const f of [
        'name_tr',
        'name_en',
        'description_tr',
        'description_en',
    ] as const)
        if (base[f].trim() !== d[f].trim()) out[f] = d[f].trim();
    for (const f of [
        'sort_order',
        'custom_pricing',
        'active',
        'public',
    ] as const)
        if (base[f] !== d[f]) out[f] = d[f];
    for (const f of ['price_monthly', 'price_yearly'] as const)
        if (priceValue(base[f]) !== priceValue(d[f])) out[f] = priceValue(d[f]);
    const limits: Record<string, number> = {};
    for (const [k, v] of Object.entries(d.limits))
        if (base.limits[k] !== v) limits[k] = v;
    if (Object.keys(limits).length) out.limits = limits;
    const features: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(d.features))
        if (base.features[k] !== v) features[k] = v;
    if (Object.keys(features).length) out.features = features;
    return out;
}

/** The body that creates a plan from a draft. */
export function createBody(d: PlanDraft) {
    return {
        key: d.key.trim(),
        name_tr: d.name_tr.trim(),
        name_en: d.name_en.trim(),
        description_tr: d.description_tr.trim(),
        description_en: d.description_en.trim(),
        sort_order: d.sort_order,
        limits: d.limits,
        features: d.features,
        price_monthly: priceValue(d.price_monthly),
        price_yearly: priceValue(d.price_yearly),
        custom_pricing: d.custom_pricing,
        active: d.active,
        public: d.public,
    };
}

export function isDirty(base: PlanDraft, d: PlanDraft) {
    return !same(base, d);
}

/** Storage is edited in GiB; the API stores bytes. */
export function toGiB(bytes: number): number {
    return Math.round((bytes / GIB) * 100) / 100;
}
export function fromGiB(gib: number): number {
    return Math.round(gib * GIB);
}
