/**
 * A company's own limits and features as the admin panel's form edits them:
 * a key that is absent follows the plan. Pure functions: unit-tested.
 */
export type OverridesDraft = {
    limits: Record<string, number>;
    features: Record<string, boolean>;
};

/** The API's overrides ({users: 50, features: {…}}) as a form draft. */
export function draftOfOverrides(
    raw: Record<string, unknown> | null | undefined,
): OverridesDraft {
    const out: OverridesDraft = { limits: {}, features: {} };
    for (const [k, v] of Object.entries(raw ?? {})) {
        if (k === 'features') {
            if (v !== null && typeof v === 'object')
                for (const [f, on] of Object.entries(v))
                    if (typeof on === 'boolean') out.features[f] = on;
        } else if (typeof v === 'number') out.limits[k] = v;
    }
    return out;
}

/** The draft as the API takes it; {} when the company follows its plan. */
export function overridesOf(d: OverridesDraft): Record<string, unknown> {
    const out: Record<string, unknown> = { ...d.limits };
    if (Object.keys(d.features).length > 0) out.features = { ...d.features };
    return out;
}

/** How many limits and features replace the plan's. */
export function overrideCount(d: OverridesDraft): number {
    return Object.keys(d.limits).length + Object.keys(d.features).length;
}

/** The same values, whatever the order of the keys. */
export function sameOverrides(a: OverridesDraft, b: OverridesDraft): boolean {
    const eq = (x: Record<string, unknown>, y: Record<string, unknown>) =>
        Object.keys(x).length === Object.keys(y).length &&
        Object.keys(x).every((k) => x[k] === y[k]);
    return eq(a.limits, b.limits) && eq(a.features, b.features);
}

/** Sets a key, or drops it (undefined: as in the plan). */
export function withKey<T>(
    m: Record<string, T>,
    key: string,
    value: T | undefined,
): Record<string, T> {
    const out = { ...m };
    if (value === undefined) delete out[key];
    else out[key] = value;
    return out;
}
