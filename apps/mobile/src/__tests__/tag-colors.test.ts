import { parseHex } from '@/design/color';
import { TAG_COLORS, tagColor } from '@/design/tag-colors';
import { palettes, type ColorScheme } from '@/design/tokens';

declare const require: (id: string) => unknown;
declare const __dirname: string;
const { readFileSync } = require('fs') as {
    readFileSync(path: string, encoding: 'utf8'): string;
};
const { join } = require('path') as { join(...parts: string[]): string };

/** The keys of the panel's TAG_COLORS, read from its source. */
function panelKeys(): string[] {
    const src = readFileSync(
        join(__dirname, '../../../web/src/app/(panel)/contacts/tag-chip.tsx'),
        'utf8',
    );
    const body = /export const TAG_COLORS[^{]*=\s*\{([^}]*)\}/.exec(src)?.[1];
    if (!body) throw new Error('TAG_COLORS not found in the panel');
    return [...body.matchAll(/^\s*([a-z]+):/gm)].map((m) => m[1]!);
}

const schemes: ColorScheme[] = ['light', 'dark'];

describe('tag colours', () => {
    it('has a colour for every colour the panel has, in both themes', () => {
        const keys = panelKeys();
        expect(keys).toContain('amber');
        for (const scheme of schemes) {
            expect(Object.keys(TAG_COLORS[scheme]).sort()).toEqual(
                [...keys].sort(),
            );
            for (const key of keys) {
                const c = tagColor(key, scheme, 'fallback');
                expect(c).not.toBe('fallback');
                expect(parseHex(c)).not.toBeNull();
            }
        }
    });

    it('falls back to the muted colour for an unknown or empty word', () => {
        for (const scheme of schemes) {
            const muted = palettes[scheme].textMuted;
            for (const word of ['mauve', 'toString', '', null, undefined])
                expect(tagColor(word, scheme, muted)).toBe(muted);
        }
    });
});
