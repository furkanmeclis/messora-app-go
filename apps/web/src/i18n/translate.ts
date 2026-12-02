import { intlLocale, type Locale } from './config.ts';
import type { Messages } from './messages/en';

type Join<K extends string, P extends string> = `${K}.${P}`;

/** Every dotted path to a string in the dictionary ("settings.title"). */
export type MessageKey<T = Messages> = {
    [K in keyof T & string]: T[K] extends string
        ? K
        : Join<K, MessageKey<T[K]>>;
}[keyof T & string];

export type Vars = Record<string, string | number>;
export type Translate = (key: MessageKey, vars?: Vars) => string;

/**
 * The message at a dotted key. A leaf's own name may contain dots (the
 * notification kinds, `notifications.kinds.note.mention`): at every level
 * the rest of the key is tried as one name first.
 */
export function lookup(messages: Messages, key: string): string | undefined {
    const parts = key.split('.');
    let node: unknown = messages;
    for (let i = 0; i < parts.length; i++) {
        if (node === null || typeof node !== 'object') return undefined;
        const level = node as Record<string, unknown>;
        const rest = parts.slice(i).join('.');
        if (i < parts.length - 1 && typeof level[rest] === 'string')
            return level[rest] as string;
        node = level[parts[i]!];
    }
    return typeof node === 'string' ? node : undefined;
}

/**
 * Builds t(). Messages interpolate {name}; "one|other" picks a plural form
 * from vars.count with the language's plural rules; a numeric {count} gets
 * the language's thousands separators.
 */
export function createTranslator(
    messages: Messages,
    locale: Locale,
): Translate {
    const plural = new Intl.PluralRules(locale);
    const numbers = new Intl.NumberFormat(intlLocale(locale));
    return (key, vars) => {
        let msg = lookup(messages, key) ?? key;
        if (vars && typeof vars.count === 'number' && msg.includes('|')) {
            const forms = msg.split('|');
            const form =
                plural.select(vars.count) === 'one' ? forms[0] : forms[1];
            msg = form ?? forms[0] ?? msg;
        }
        if (!vars) return msg;
        return msg.replace(/\{(\w+)\}/g, (m, name: string) => {
            if (!(name in vars)) return m;
            const v = vars[name]!;
            return name === 'count' && typeof v === 'number'
                ? numbers.format(v)
                : String(v);
        });
    };
}
