/**
 * What an error report may carry (docs/MOBILE-101.md, "Privacy"): route
 * patterns, never ids or queries, and text without personal data. The
 * server scrubs everything again; this is the app's own share. Pure.
 */

const UUID_ALL =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID_ONE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "/inbox/0b5c…?x=1" → "/inbox/:id"; group segments "(app)" are dropped. */
export function routePattern(path: string): string {
    const clean = (path.split(/[?#]/, 1)[0] ?? '')
        .split('/')
        .filter((p) => p && !/^\(.*\)$/.test(p))
        .map((p) =>
            UUID_ONE.test(p) ||
            /^\d{3,}$/.test(p) ||
            /^[A-Za-z0-9_-]{20,}$/.test(p)
                ? ':id'
                : p,
        )
        .join('/');
    return `/${clean}`.slice(0, 100);
}

/** Removes e-mail addresses, phone numbers, tokens and long ids from text. */
export function scrubText(text: string, max: number): string {
    return text
        .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
        .replace(/\b(Bearer|bearer)\s+[\w.~+/-]+=*/g, '$1 <token>')
        .replace(
            /\b(msa|msr|msm|msi|ExponentPushToken)[_[][\w\]-]+/g,
            '<token>',
        )
        .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '<jwt>')
        .replace(UUID_ALL, '<id>')
        .replace(/\+?\d[\d\s().-]{7,}\d/g, '<number>')
        .replace(/\?[^\s)'"]+/g, '?<query>')
        .slice(0, max);
}

/**
 * The build's identity and the place in it, in an iOS call stack tree: a
 * UUID of a binary and a whole number of at most nine digits. They name the
 * app's own files, not a person, and a dSYM needs them.
 */
const BINARY_FIELD =
    /("binaryUUID"\s*:\s*"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"|"offsetIntoBinaryTextSegment"\s*:\s*\d{1,9}(?=\s*[,}]))/i;

/**
 * Scrubs a stack. In MetricKit's call stack tree (iOS crashes) the binaries'
 * UUIDs and offsets stay, everything else goes through scrubText, and the
 * load addresses it replaces are quoted, so the JSON stays readable.
 */
export function scrubStack(stack: string, max: number): string {
    if (!/^\s*\{/.test(stack) || !stack.includes('"callStacks"'))
        return scrubText(stack, max);
    return stack
        .split(BINARY_FIELD)
        .map((part, i) =>
            // Every second part is a field the split captured.
            i % 2 ? part : scrubText(part, part.length * 10),
        )
        .join('')
        .replace(/(:\s*)<number>/g, '$1"<number>"')
        .slice(0, max);
}
