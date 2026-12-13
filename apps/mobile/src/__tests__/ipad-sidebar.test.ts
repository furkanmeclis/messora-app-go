import { Platform } from 'react-native';

import {
    IPAD_SIDEBAR,
    paintSidebar,
    resetSidebarReport,
} from '@/navigation/ipad-sidebar';
import { captureError } from '@/reporting/reporter';

import { messoraNative } from '../../modules/messora-native';

jest.mock('../../modules/messora-native', () => ({
    messoraNative: { paintSidebar: jest.fn() },
}));
jest.mock('@/reporting/reporter', () => ({ captureError: jest.fn() }));

const paint = messoraNative!.paintSidebar as jest.Mock;

const report = captureError as jest.Mock;

beforeEach(() => {
    paint.mockReset();
    report.mockReset();
    resetSidebarReport();
    Platform.OS = 'ios';
});

it('keeps the sidebar on', () => {
    expect(IPAD_SIDEBAR).toBe(true);
});

it('paints the sidebar in the colour given', async () => {
    paint.mockResolvedValue('painted');
    await expect(paintSidebar('#13141A')).resolves.toBe('painted');
    expect(paint).toHaveBeenCalledWith('#13141A');
    expect(report).not.toHaveBeenCalled();
});

it('reports once a launch when a new iOS hides the sidebar views', async () => {
    paint.mockResolvedValue('not-found');
    await paintSidebar('#13141A');
    await paintSidebar('#FFFFFF');
    expect(report).toHaveBeenCalledTimes(1);
});

it('reports a native failure the same way', async () => {
    paint.mockRejectedValue(new Error('boom'));
    await expect(paintSidebar('#13141A')).resolves.toBe('not-found');
    expect(report).toHaveBeenCalledTimes(1);
});

it('leaves Android alone', async () => {
    Platform.OS = 'android';
    await expect(paintSidebar('#13141A')).resolves.toBe('unsupported');
    expect(paint).not.toHaveBeenCalled();
});
