import {
    COVER_ROUTES,
    MORE_ROUTES,
    TAB_ROUTES,
    tabBadge,
} from '@/navigation/app-routes';

declare const require: (id: string) => unknown;
declare const __dirname: string;
const { readdirSync } = require('fs') as {
    readdirSync(dir: string): string[];
};
const { join } = require('path') as { join(...parts: string[]): string };

const app = join(__dirname, '..', 'app', '(app)');
const routes = (dir: string) =>
    readdirSync(dir)
        .filter((name) => !name.startsWith('_'))
        .map((name) => name.replace(/\.tsx$/, ''))
        .sort();

// Native tabs show only declared routes and send the rest to the first
// tab: every route file must be a tab, a More module or a cover screen.
test('every tab of the signed-in shell is declared', () => {
    expect([...TAB_ROUTES].sort()).toEqual(routes(join(app, '(tabs)')));
});

test('every module of the More stack is declared', () => {
    expect([...MORE_ROUTES].sort()).toEqual(
        routes(join(app, '(tabs)', '(more)')),
    );
});

test('the screens above the tabs are declared', () => {
    expect(routes(app)).toEqual(['(tabs)', 'inbox']);
    expect([...COVER_ROUTES].sort()).toEqual(
        routes(join(app, 'inbox')).map((r) => `inbox/${r}`),
    );
});

test('tab badges', () => {
    expect(tabBadge(0)).toBeUndefined();
    expect(tabBadge(7)).toBe('7');
    expect(tabBadge(120)).toBe('99+');
});
