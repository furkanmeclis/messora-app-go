import { ApiError } from '@/api/errors';
import { errorMessage } from '@/api/error-message';
import { audienceOf, pausedReason } from '@/features/campaigns/model';
import { gateChoices, gateFor, iysCounts } from '@/features/campaigns/iys';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const iys = {
    required: true,
    extension_active: false,
    in_scope: 10,
    unconsented: 4,
    ret: 0,
    unknown: 0,
    unavailable: 0,
    suggested: true,
    text_version: 'iys-gate-2026-12',
};

describe('İYS gate', () => {
    it('offers exactly two choices, never a third', () => {
        expect(gateChoices(iys)).toEqual(['consented_only', 'install']);
        expect(gateChoices({ ...iys, required: false })).toEqual([]);
        expect(gateChoices({ ...iys, extension_active: true })).toEqual([]);
        expect(gateChoices(undefined)).toEqual([]);
    });

    it('maps the start error to the gate, an outage to a retry message', () => {
        const required = new ApiError(409, 'IYS_EXTENSION_REQUIRED', 'x');
        expect(gateFor(required)).toBe(true);
        expect(gateFor(new ApiError(503, 'IYS_UNAVAILABLE', 'x'))).toBe(false);
        expect(gateFor(new Error('x'))).toBe(false);
        const t = createTranslator(dictionaries.en, 'en');
        expect(
            errorMessage(t, new ApiError(503, 'IYS_UNAVAILABLE', 'x')),
        ).toMatch(/Try again/);
    });

    it('sends only to people who consented when chosen', () => {
        expect(
            audienceOf({
                name: 'x',
                audienceKind: 'all',
                classes: [],
                values: {} as never,
                consentedOnly: true,
            }),
        ).toEqual({ all: true, consented_only: true });
        expect(
            audienceOf({
                name: 'x',
                audienceKind: 'all',
                classes: [],
                values: {} as never,
            }),
        ).toEqual({ all: true });
    });

    it('has its texts in every language', () => {
        for (const [lang, dict] of Object.entries(dictionaries)) {
            const t = createTranslator(dict, lang as never);
            for (const key of [
                'campaigns.wizard.iys.gateTitle',
                'campaigns.wizard.iys.gateBody',
                'campaigns.wizard.iys.consentedOnly',
                'campaigns.wizard.iys.openMarket',
                'campaigns.wizard.reason.iys_no_consent',
                'errors.IYS_EXTENSION_REQUIRED',
                'errors.IYS_UNAVAILABLE',
            ] as const) {
                expect(t(key)).not.toBe(key);
            }
            expect(pausedReason(t, 'iys_unavailable')).not.toMatch(
                /iys_unavailable/,
            );
        }
    });

    it('fills the counts', () => {
        const t = createTranslator(dictionaries.en, 'en');
        expect(iysCounts(t, iys, 'en')).toMatch(/10 .*4/);
    });
});
