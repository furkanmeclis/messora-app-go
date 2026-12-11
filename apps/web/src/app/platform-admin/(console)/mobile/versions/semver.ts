/*
 * The version rules of the server (mobileapp/semver.go): MAJOR[.MINOR[.PATCH]]
 * with an optional pre-release; a pre-release sorts before its release.
 */

export type Version = { nums: [number, number, number]; pre: string[] };

const RE =
    /^v?(\d{1,6})(?:\.(\d{1,6}))?(?:\.(\d{1,6}))?(?:-([0-9A-Za-z.-]{1,40}))?(?:\+[0-9A-Za-z.-]{1,40})?$/;

export function parseVersion(s: string): Version | null {
    const m = RE.exec(s.trim());
    if (!m) return null;
    return {
        nums: [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)],
        pre: m[4] ? m[4].split('.') : [],
    };
}

function comparePre(a: string[], b: string[]): number {
    if (!a.length || !b.length) return a.length ? -1 : b.length ? 1 : 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
        const x = a[i] ?? '';
        const y = b[i] ?? '';
        const xn = /^\d+$/.test(x);
        const yn = /^\d+$/.test(y);
        if (xn && yn) {
            if (Number(x) !== Number(y)) return Number(x) < Number(y) ? -1 : 1;
        } else if (xn !== yn) return xn ? -1 : 1;
        else if (x !== y) return x < y ? -1 : 1;
    }
    return Math.sign(a.length - b.length);
}

/** -1, 0 or 1; an unparseable version sorts first. */
export function compareVersions(a: string, b: string): number {
    const x = parseVersion(a);
    const y = parseVersion(b);
    if (!x || !y) return x ? 1 : y ? -1 : 0;
    for (let i = 0; i < 3; i++) {
        const a1 = x.nums[i] ?? 0;
        const b1 = y.nums[i] ?? 0;
        if (a1 !== b1) return a1 < b1 ? -1 : 1;
    }
    return comparePre(x.pre, y.pre);
}
