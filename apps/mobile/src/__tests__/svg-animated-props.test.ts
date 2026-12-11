import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Reanimated writes an animated `opacity` to the native view's layer. An SVG
// shape is drawn by its Svg, not by its own view, so such a fade never shows
// (the refresh mark's strokes stayed hidden). SVG shapes fade by
// strokeOpacity / fillOpacity instead.
const files = ['src/ui/kit/brand-refresh.tsx', 'src/ui/animated-splash.tsx'];

function animatedPropsBlocks(source: string): string[] {
    const blocks: string[] = [];
    let at = source.indexOf('useAnimatedProps(');
    while (at !== -1) {
        let depth = 0;
        let end = at + 'useAnimatedProps'.length;
        for (; end < source.length; end++) {
            if (source[end] === '(') depth++;
            if (source[end] === ')' && --depth === 0) break;
        }
        blocks.push(source.slice(at, end + 1));
        at = source.indexOf('useAnimatedProps(', end);
    }
    return blocks;
}

describe.each(files)('%s', (file) => {
    const blocks = animatedPropsBlocks(
        readFileSync(join(__dirname, '..', '..', file), 'utf8'),
    );

    it('has animated SVG props', () => {
        expect(blocks.length).toBeGreaterThan(0);
    });

    it('never animates `opacity` on an SVG shape', () => {
        for (const block of blocks) expect(block).not.toMatch(/\bopacity:/);
    });
});
