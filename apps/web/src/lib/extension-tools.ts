/**
 * What the panel shows of an extension's connection beyond the connection
 * itself: customer cards, field mapping, people and the log
 * (docs/EXTENSIONS.md 13.8). Free of React, so it can be unit-tested.
 */

const ERRORS = [
    'auth',
    'forbidden',
    'unreachable',
    'remote_error',
    'invalid',
    'rate_limited',
    'revoked',
    'timeout',
];

/** Why reading or writing at the third party failed, as a message key. */
export const syncErrorKey = (code: string) =>
    `market.connections.errors.${ERRORS.includes(code) ? code : 'remote_error'}`;

/** Why a connection could not be approved (?connect_error=). */
export const connectErrorKey = (code: string) =>
    `market.connections.connectErrors.${
        ['denied', 'expired', 'unreachable'].includes(code) ? code : 'failed'
    }`;

/** An action's name without the extension's ("CRM: add note" beside the
 * CRM's own card reads "Add note"). */
export function pointName(label: string): string {
    const name = label.replace(/^[^:]{1,40}:\s+/, '');
    // Only ASCII: "i" is not "I" in every language.
    return /^[a-hj-z]/.test(name)
        ? name.charAt(0).toUpperCase() + name.slice(1)
        : name;
}

const VARS = ['var1', 'var2', 'var3', 'var4', 'var5'];

/** The contact's own field a new mapping makes for a third party's field. */
export const newField = (extension: string, source: string) =>
    `attr:${extension.replace(/[^a-z0-9]+/gi, '_')}_${source}`;

/**
 * The contact fields a third party's field can be written to: the five
 * variables, a field of its own, the workspace's fields and what is chosen
 * now.
 */
export function mappingTargets(
    extension: string,
    source: string,
    attributes: string[],
    current: string,
): { vars: string[]; own: string; attributes: string[] } {
    const own = newField(extension, source);
    const attrs = attributes.map((a) => `attr:${a}`);
    if (current.startsWith('attr:') && !attrs.includes(current))
        attrs.push(current);
    return { vars: VARS, own, attributes: attrs.filter((a) => a !== own) };
}

/** The mapping after one field was pointed elsewhere ('' = nowhere); a
 * contact field takes one source, the last chosen. */
export function mapField(
    mapping: Record<string, string>,
    source: string,
    target: string,
): Record<string, string> {
    const out = Object.fromEntries(
        Object.entries(mapping).filter(
            ([k, v]) => k !== source && v !== target,
        ),
    );
    if (target) out[source] = target;
    return out;
}
