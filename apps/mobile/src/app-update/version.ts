/**
 * Semantic versions as the update check compares them
 * (docs/MOBILE-101.md, "Forced update"): `1.0.10` is newer than `1.0.9`,
 * a pre-release is older than its release. Pure, so it can be unit-tested.
 */

type Parsed = { core: number[]; pre: string[] };

/** "1.0.1", "1.2", "v1.0.0-beta.2"; null when it is not a version. */
export function parseVersion(raw: string | null | undefined): Parsed | null {
    const m = /^v?(\d+(?:\.\d+){0,2})(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(
        (raw ?? '').trim(),
    );
    if (!m) return null;
    const core = m[1]!.split('.').map(Number);
    while (core.length < 3) core.push(0);
    return { core, pre: m[2] ? m[2].split('.') : [] };
}

function comparePre(a: string[], b: string[]): number {
    // A release is newer than any of its pre-releases.
    if (!a.length || !b.length) return a.length ? -1 : b.length ? 1 : 0;
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const x = a[i];
        const y = b[i];
        if (x === undefined) return -1;
        if (y === undefined) return 1;
        const nx = /^\d+$/.test(x);
        const ny = /^\d+$/.test(y);
        if (nx && ny) {
            if (Number(x) !== Number(y)) return Number(x) < Number(y) ? -1 : 1;
        } else if (nx !== ny) {
            return nx ? -1 : 1;
        } else if (x !== y) {
            return x < y ? -1 : 1;
        }
    }
    return 0;
}

/** -1, 0 or 1; null when either side is not a version. */
export function compareVersions(a: string, b: string): number | null {
    const x = parseVersion(a);
    const y = parseVersion(b);
    if (!x || !y) return null;
    for (let i = 0; i < 3; i++) {
        if (x.core[i] !== y.core[i]) return x.core[i]! < y.core[i]! ? -1 : 1;
    }
    return comparePre(x.pre, y.pre);
}

export type PlatformRules = {
    latest_version: string;
    minimum_version: string;
    store_url: string;
    message_tr: string;
    message_en: string;
};

export type UpdateNeed =
    | { kind: 'none' }
    /** Older than the minimum: nothing else is reachable. */
    | { kind: 'required'; rules: PlatformRules }
    /** Older than the latest only: a hint, once per version. */
    | { kind: 'available'; rules: PlatformRules; version: string };

/** What the app must do with its own version and its platform's rules. */
export function updateNeed(
    own: string | null | undefined,
    rules: PlatformRules | null | undefined,
): UpdateNeed {
    if (!own || !rules) return { kind: 'none' };
    const min = rules.minimum_version?.trim();
    if (min && compareVersions(own, min) === -1)
        return { kind: 'required', rules };
    const latest = rules.latest_version?.trim();
    if (latest && compareVersions(own, latest) === -1)
        return { kind: 'available', rules, version: latest };
    return { kind: 'none' };
}

/** The admin's message in the app's language (Turkish or English), else null. */
export function updateMessage(
    rules: PlatformRules,
    locale: string,
): string | null {
    const msg = (locale === 'tr' ? rules.message_tr : rules.message_en)?.trim();
    return msg ? msg : null;
}
