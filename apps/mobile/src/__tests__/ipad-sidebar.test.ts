import { AppState, Platform } from 'react-native';

import {
    IPAD_SIDEBAR,
    keepSidebarPainted,
    paintSidebar,
    resetSidebarReport,
    SIDEBAR_RETRIES,
} from '@/navigation/ipad-sidebar';
import { captureError } from '@/reporting/reporter';

import { messoraNative } from '../../modules/messora-native';

jest.mock('../../modules/messora-native', () => ({
    messoraNative: { paintSidebar: jest.fn() },
}));
jest.mock('@/reporting/reporter', () => ({ captureError: jest.fn() }));

const paint = messoraNative!.paintSidebar as jest.Mock;

const report = captureError as jest.Mock;

/** Lets the pending promises settle, then goes past every retry. */
async function pastRetries() {
    for (const ms of [0, ...SIDEBAR_RETRIES])
        await jest.advanceTimersByTimeAsync(ms);
}

function device(pad: boolean, state = 'active') {
    Object.defineProperty(Platform, 'isPad', {
        value: pad,
        configurable: true,
    });
    Object.defineProperty(AppState, 'currentState', {
        value: state,
        configurable: true,
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    paint.mockReset();
    report.mockReset();
    resetSidebarReport();
    Platform.OS = 'ios';
    device(true);
});
afterEach(() => jest.useRealTimers());

it('keeps the sidebar on', () => {
    expect(IPAD_SIDEBAR).toBe(true);
});

it('paints the sidebar in the colour given', async () => {
    paint.mockResolvedValue('painted');
    await expect(paintSidebar('#13141A')).resolves.toBe('painted');
    expect(paint).toHaveBeenCalledWith('#13141A');
    expect(report).not.toHaveBeenCalled();
});

it('tries again until the tabs are there, without a report', async () => {
    paint.mockResolvedValueOnce('not-found').mockResolvedValue('painted');
    keepSidebarPainted('#13141A', 1194);
    await pastRetries();
    expect(paint).toHaveBeenCalledTimes(2);
    expect(report).not.toHaveBeenCalled();
});

it('reports once a launch when a new iOS hides the sidebar views', async () => {
    paint.mockResolvedValue('not-found');
    keepSidebarPainted('#13141A', 1194);
    await pastRetries();
    keepSidebarPainted('#FFFFFF', 1194);
    await pastRetries();
    expect(paint).toHaveBeenCalledTimes(2 * (SIDEBAR_RETRIES.length + 1));
    expect(report).toHaveBeenCalledTimes(1);
});

it('reports a native failure the same way', async () => {
    paint.mockRejectedValue(new Error('boom'));
    await expect(paintSidebar('#13141A')).resolves.toBe('not-found');
    keepSidebarPainted('#13141A', 1194);
    await pastRetries();
    expect(report).toHaveBeenCalledTimes(1);
});

it.each([
    ['a phone', false, 'active', 1194],
    ['a narrow window', true, 'active', 700],
    ['the app in the background', true, 'background', 1194],
])('does not report %s', async (_, pad, state, width) => {
    paint.mockResolvedValue('not-found');
    device(pad, state);
    keepSidebarPainted('#13141A', width);
    await pastRetries();
    expect(report).not.toHaveBeenCalled();
});

it('stops when another screen covers the tabs', async () => {
    paint.mockResolvedValue('not-found');
    const stop = keepSidebarPainted('#13141A', 1194);
    await jest.advanceTimersByTimeAsync(0);
    stop();
    await pastRetries();
    expect(paint).toHaveBeenCalledTimes(1);
    expect(report).not.toHaveBeenCalled();
});

it('leaves Android alone', async () => {
    Platform.OS = 'android';
    await expect(paintSidebar('#13141A')).resolves.toBe('unsupported');
    expect(paint).not.toHaveBeenCalled();
});
