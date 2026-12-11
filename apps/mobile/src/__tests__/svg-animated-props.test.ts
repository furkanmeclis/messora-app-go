declare const require: (id: string) => unknown;
const { readFileSync } = require('fs') as {
    readFileSync(path: string, encoding: 'utf8'): string;
};
const { join } = require('path') as { join(...parts: string[]): string };

// SVG shapes fade by strokeOpacity / fillOpacity: an animated `opacity` goes
// to the native view's layer, which an SVG shape does not draw with. And a
// stroked path takes its colour with its animated props, as the launch
// splash does: given only as a static prop it drew nothing once Reanimated
// updated the path (the refresh mark showed just its dot).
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
        readFileSync(join(process.cwd(), file), 'utf8'),
    );

    it('has animated SVG props', () => {
        expect(blocks.length).toBeGreaterThan(0);
    });

    it('gives every animated stroke its colour', () => {
        for (const block of blocks) {
            if (block.includes('strokeDashoffset'))
                expect(block).toMatch(/\bstroke[,:]/);
        }
    });

    it('never animates `opacity` on an SVG shape', () => {
        for (const block of blocks) expect(block).not.toMatch(/\bopacity:/);
    });
});
