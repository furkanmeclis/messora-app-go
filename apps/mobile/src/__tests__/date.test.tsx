import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState, type ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ThemeProvider } from '@/design/theme';
import { I18nProvider } from '@/i18n/i18n';
import {
    PreferencesProvider,
    defaultPreferences,
} from '@/preferences/preferences';
import { DateTimeField, type DateTimeFieldProps } from '@/ui/date';
import {
    addDays,
    formatIn,
    fromWall,
    monthGrid,
    offsetLabel,
    safeTimeZone,
    toWall,
    weekdays,
    zoneLabel,
} from '@/ui/date/zoned';

jest.mock('@expo/ui', () => {
    const actual = jest.requireActual('@expo/ui');
    const { View } = jest.requireActual('react-native');
    return {
        ...actual,
        RNHostView: ({ children }: { children: ReactNode }) => (
            <View>{children}</View>
        ),
        BottomSheet: ({
            isPresented,
            children,
            testID,
        }: {
            isPresented: boolean;
            children: ReactNode;
            testID?: string;
        }) => (isPresented ? <View testID={testID}>{children}</View> : null),
    };
});
let mockZone = 'Europe/Istanbul';
jest.mock('@/api/use-api', () => ({
    useMe: () => ({ data: { user: { timezone: mockZone } } }),
}));

const wall = (
    year: number,
    month: number,
    day: number,
    hour = 0,
    minute = 0,
) => ({ year, month, day, hour, minute });

describe('wall-clock times in a zone', () => {
    it('reads and writes them independent of the phone', () => {
        const at = fromWall(wall(2026, 12, 4, 9, 0), 'Europe/Istanbul');
        expect(at.toISOString()).toBe('2026-12-04T06:00:00.000Z');
        expect(toWall(at, 'America/New_York')).toEqual(wall(2026, 12, 4, 1));
        // The same instant is another day elsewhere.
        expect(toWall(at, 'Pacific/Honolulu').day).toBe(3);
    });

    it('handles the nights the clocks change', () => {
        const zone = 'Europe/Berlin';
        // 02:30 does not exist on 29 March 2026: one hour later.
        const skipped = fromWall(wall(2026, 3, 29, 2, 30), zone);
        expect(toWall(skipped, zone)).toEqual(wall(2026, 3, 29, 3, 30));
        // 02:30 comes twice on 25 October 2026: the first one.
        const twice = fromWall(wall(2026, 10, 25, 2, 30), zone);
        expect(twice.toISOString()).toBe('2026-10-25T00:30:00.000Z');
        // 09:00 stays 09:00 over the change.
        const next = addDays(wall(2026, 3, 28, 9, 0), 1);
        expect(fromWall(next, zone).toISOString()).toBe(
            '2026-03-29T07:00:00.000Z',
        );
    });

    it('names the zone with its offset at that time', () => {
        const winter = new Date('2026-12-04T12:00:00Z');
        const summer = new Date('2026-07-04T12:00:00Z');
        expect(zoneLabel(winter, 'Europe/Istanbul')).toBe('Istanbul (GMT+3)');
        expect(zoneLabel(winter, 'Europe/Istanbul', 'tr-TR')).toBe(
            'İstanbul (GMT+3)',
        );
        expect(offsetLabel(winter, 'America/New_York')).toBe('GMT−5');
        expect(offsetLabel(summer, 'America/New_York')).toBe('GMT−4');
        expect(offsetLabel(winter, 'Asia/Kolkata')).toBe('GMT+5:30');
        expect(zoneLabel(winter, 'UTC')).toBe('UTC');
    });

    it('falls back to the phone for an unknown name', () => {
        expect(safeTimeZone('Europe/Istanbul')).toBe('Europe/Istanbul');
        expect(safeTimeZone('Nowhere/Land')).toBe(safeTimeZone(null));
        expect(formatIn('not a date', 'UTC', 'en-GB')).toBe('');
    });
});

test('the calendar starts weeks on Monday', () => {
    // 1 December 2026 is a Tuesday.
    const december = monthGrid(2026, 12);
    expect(december[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(december.flat().filter(Boolean)).toHaveLength(31);
    expect(monthGrid(2028, 2).flat().filter(Boolean)).toHaveLength(29);
    expect(weekdays('tr-TR')[0]!.long).toBe('Pazartesi');
});

describe('DateTimeField', () => {
    const changed = jest.fn();
    function Field(props: Partial<DateTimeFieldProps>) {
        const [value, setValue] = useState(props.value ?? null);
        return (
            <DateTimeField
                testID="when"
                label="Start"
                {...props}
                value={value}
                onChange={(v) => {
                    changed(v);
                    setValue(v);
                }}
            />
        );
    }
    const show = (field: ReactNode) =>
        render(
            <SafeAreaProvider
                initialMetrics={{
                    frame: { x: 0, y: 0, width: 390, height: 844 },
                    insets: { top: 47, left: 0, right: 0, bottom: 34 },
                }}
            >
                <PreferencesProvider
                    initial={{ ...defaultPreferences, locale: 'en' }}
                >
                    <ThemeProvider>
                        <I18nProvider>{field}</I18nProvider>
                    </ThemeProvider>
                </PreferencesProvider>
            </SafeAreaProvider>,
        );
    beforeEach(() => {
        changed.mockClear();
        mockZone = 'Europe/Istanbul';
    });

    it("picks a day and a time on the person's clock", async () => {
        await show(<Field value="2030-01-10T06:00:00.000Z" />);
        // 09:00 in Istanbul, named under the field.
        expect(screen.getByText(/09:00/)).toBeTruthy();
        expect(screen.getByText('Istanbul (GMT+3)')).toBeTruthy();
        await fireEvent.press(screen.getByTestId('when'));
        expect(screen.getByTestId('date-zone')).toHaveTextContent(
            'Time zone: Istanbul (GMT+3)',
        );
        await fireEvent.press(screen.getByTestId('date-day-15'));
        await fireEvent.press(screen.getByTestId('date-tab-time'));
        await fireEvent.press(screen.getByTestId('date-hour-14'));
        await fireEvent.press(screen.getByTestId('date-minute-30'));
        expect(changed).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByTestId('date-done'));
        expect(changed).toHaveBeenCalledWith('2030-01-15T11:30:00.000Z');
        expect(screen.queryByTestId('date-done')).toBeNull();
    });

    it('does not accept a time before the earliest one', async () => {
        await show(
            <Field
                value="2030-01-10T06:00:00.000Z"
                min={new Date('2030-01-10T08:00:00.000Z')}
            />,
        );
        await fireEvent.press(screen.getByTestId('when'));
        expect(screen.getByTestId('date-past')).toBeTruthy();
        expect(screen.getByTestId('date-day-9')).toBeDisabled();
        expect(screen.getByTestId('date-prev-month')).toBeDisabled();
        await fireEvent.press(screen.getByTestId('date-done'));
        expect(changed).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByTestId('date-day-11'));
        expect(screen.queryByTestId('date-past')).toBeNull();
        await fireEvent.press(screen.getByTestId('date-done'));
        expect(changed).toHaveBeenCalledWith('2030-01-11T06:00:00.000Z');
    });

    it('takes a quick choice; an optional date can be removed', async () => {
        await show(
            <Field
                optional
                value="2030-01-10T06:00:00.000Z"
                presets={[
                    {
                        key: 'morning',
                        label: 'Tomorrow 09:00',
                        at: new Date('2030-02-01T06:00:00.000Z'),
                    },
                ]}
            />,
        );
        await fireEvent.press(screen.getByTestId('when'));
        await fireEvent.press(screen.getByTestId('date-preset-morning'));
        expect(screen.getByTestId('date-month')).toHaveTextContent(
            'February 2030',
        );
        await fireEvent.press(screen.getByTestId('date-done'));
        expect(changed).toHaveBeenCalledWith('2030-02-01T06:00:00.000Z');
        await fireEvent.press(screen.getByTestId('when'));
        await fireEvent.press(screen.getByTestId('date-remove'));
        expect(changed).toHaveBeenLastCalledWith(null);
        expect(screen.getByText('Choose a date and time')).toBeTruthy();
    });
});
