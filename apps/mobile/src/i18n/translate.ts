// Port of the panel's translator (apps/web/src/i18n/translate.ts): dotted
// keys, {name} interpolation, "one|other" plurals from vars.count.
import type { Locale } from './config';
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

function lookup(messages: Messages, key: string): string | undefined {
    let node: unknown = messages;
    for (const part of key.split('.')) {
        if (node === null || typeof node !== 'object') return undefined;
        node = (node as Record<string, unknown>)[part];
    }
    return typeof node === 'string' ? node : undefined;
}

/**
 * Whether count takes the "one" form. Hermes (the app's JavaScript engine)
 * lacks the plural-rules part of Intl, so the CLDR rules are written out for
 * whole numbers: French counts 0 and 1 as "one"; Turkish, English, German,
 * Italian and Spanish only exactly 1.
 */
export function isOne(count: number, locale: Locale): boolean {
    if (locale === 'fr') return count === 0 || count === 1;
    return count === 1;
}

export function createTranslator(
    messages: Messages,
    locale: Locale,
): Translate {
    return (key, vars) => {
        let msg = lookup(messages, key) ?? key;
        if (vars && typeof vars.count === 'number' && msg.includes('|')) {
            const forms = msg.split('|');
            const form = isOne(vars.count, locale) ? forms[0] : forms[1];
            msg = form ?? forms[0] ?? msg;
        }
        if (!vars) return msg;
        return msg.replace(/\{(\w+)\}/g, (m, name: string) =>
            name in vars ? String(vars[name]) : m,
        );
    };
}
