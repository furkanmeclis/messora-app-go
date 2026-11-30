import { APP_ROUTES } from '@/navigation/app-routes';

declare const require: (id: string) => unknown;
declare const __dirname: string;
const { readdirSync } = require('fs') as {
    readdirSync(dir: string): string[];
};
const { join } = require('path') as { join(...parts: string[]): string };

// The signed-in tabs render only declared screens: a route file that is
// not in APP_ROUTES shows a blank screen.
test('every route of the signed-in shell is declared', () => {
    const files = readdirSync(join(__dirname, '..', 'app', '(app)'))
        .filter((name) => !name.startsWith('_'))
        .map((name) => name.replace(/\.tsx$/, ''))
        .sort();
    expect([...APP_ROUTES].sort()).toEqual(files);
});
