import { render } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import { ThemeProvider } from '@/design/theme';
import type { ThemePreference } from '@/preferences/preferences';

let mockTheme: ThemePreference = 'light';
jest.mock('@/preferences/preferences', () => ({
    usePreferences: () => ({ preferences: { theme: mockTheme } }),
}));

test('the chosen theme reaches what the system draws', async () => {
    const set = jest
        .spyOn(Appearance, 'setColorScheme')
        .mockImplementation(() => undefined);
    const view = await render(<ThemeProvider>{null}</ThemeProvider>);
    expect(set).toHaveBeenLastCalledWith('light');

    mockTheme = 'dark';
    await view.rerender(<ThemeProvider>{null}</ThemeProvider>);
    expect(set).toHaveBeenLastCalledWith('dark');

    mockTheme = 'system';
    await view.rerender(<ThemeProvider>{null}</ThemeProvider>);
    expect(set).toHaveBeenLastCalledWith('auto');
});
