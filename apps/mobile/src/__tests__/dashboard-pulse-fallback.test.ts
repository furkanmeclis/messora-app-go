import { ApiError } from '@/api/errors';
import { isPulseRejected, readOverview } from '@/features/dashboard/api';
import { OPS_SECTIONS, type OpsSection } from '@/features/dashboard/model';

const rejected = (status: number) =>
    new ApiError(status, 'VALIDATION_FAILED', 'Invalid request', undefined, [
        {
            field: 'sections.4',
            message: 'value is not one of the allowed values',
        },
    ]);

describe('isPulseRejected', () => {
    it('is true for 400 and 422 only', () => {
        expect(isPulseRejected(rejected(400))).toBe(true);
        expect(isPulseRejected(rejected(422))).toBe(true);
        expect(isPulseRejected(rejected(500))).toBe(false);
        expect(isPulseRejected(rejected(403))).toBe(false);
        expect(isPulseRejected(new TypeError('Network request failed'))).toBe(
            false,
        );
    });
});

describe('readOverview', () => {
    it('reads once with pulse when the server knows it', async () => {
        const get = jest.fn(async (s: OpsSection[]) => ({ sections: s }));
        const onNoPulse = jest.fn();
        const res = await readOverview(OPS_SECTIONS, get, onNoPulse);
        expect(get).toHaveBeenCalledTimes(1);
        expect(get.mock.calls[0]![0]).toContain('pulse');
        expect(res.pulse).toBe(true);
        expect(onNoPulse).not.toHaveBeenCalled();
    });

    it.each([400, 422])(
        'retries once without pulse after a %i (older server)',
        async (status) => {
            const get = jest.fn(async (s: OpsSection[]) => {
                if (s.includes('pulse')) throw rejected(status);
                return { sections: s };
            });
            const onNoPulse = jest.fn();
            const res = await readOverview(OPS_SECTIONS, get, onNoPulse);
            expect(get).toHaveBeenCalledTimes(2);
            expect(get.mock.calls[1]![0]).not.toContain('pulse');
            // The waiting strip still gets its section.
            expect(get.mock.calls[1]![0]).toContain('conversations');
            expect(res).toEqual({
                data: { sections: OPS_SECTIONS.filter((s) => s !== 'pulse') },
                pulse: false,
            });
            expect(onNoPulse).toHaveBeenCalledTimes(1);
        },
    );

    it('does not retry other errors', async () => {
        const get = jest.fn(async () => {
            throw rejected(500);
        });
        await expect(
            readOverview(OPS_SECTIONS, get, jest.fn()),
        ).rejects.toThrow(ApiError);
        expect(get).toHaveBeenCalledTimes(1);
    });

    it('does not retry a 422 when pulse was not asked for', async () => {
        const get = jest.fn(async () => {
            throw rejected(422);
        });
        const sections = OPS_SECTIONS.filter((s) => s !== 'pulse');
        await expect(readOverview(sections, get, jest.fn())).rejects.toThrow(
            ApiError,
        );
        expect(get).toHaveBeenCalledTimes(1);
    });

    it('throws when the retry fails too', async () => {
        const get = jest.fn(async () => {
            throw rejected(422);
        });
        const onNoPulse = jest.fn();
        await expect(
            readOverview(OPS_SECTIONS, get, onNoPulse),
        ).rejects.toThrow(ApiError);
        expect(get).toHaveBeenCalledTimes(2);
        expect(onNoPulse).not.toHaveBeenCalled();
    });

    it('remembers the workspace only after the retry works', async () => {
        const noPulse = new Set<string>();
        const order: string[] = [];
        const get = jest.fn(async (s: OpsSection[]) => {
            order.push(s.includes('pulse') ? 'with' : 'without');
            if (s.includes('pulse')) throw rejected(422);
            expect(noPulse.has('ws-1')).toBe(false);
            return { sections: s };
        });
        await readOverview(OPS_SECTIONS, get, () => {
            order.push('memo');
            noPulse.add('ws-1');
        });
        expect(order).toEqual(['with', 'without', 'memo']);
        expect(noPulse.has('ws-1')).toBe(true);
    });

    it('leaves the memo unset when the retry fails', async () => {
        const noPulse = new Set<string>();
        const get = jest.fn(async (s: OpsSection[]) => {
            throw s.includes('pulse')
                ? rejected(422)
                : new TypeError('Network request failed');
        });
        await expect(
            readOverview(OPS_SECTIONS, get, () => noPulse.add('ws-1')),
        ).rejects.toThrow(TypeError);
        expect(get).toHaveBeenCalledTimes(2);
        expect(noPulse.has('ws-1')).toBe(false);
    });
});
