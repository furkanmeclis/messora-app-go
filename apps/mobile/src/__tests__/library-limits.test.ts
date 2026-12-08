import { limitText } from '@/features/library/limit-text';
import { uploadPercent, whatsappProblem } from '@/features/library/limits';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';

const MB = 1024 * 1024;
const image = (o: Partial<Parameters<typeof whatsappProblem>[0]> = {}) => ({
    kind: 'image' as const,
    mime_type: 'image/png',
    size_bytes: 792_000,
    width: 1080,
    height: 1080,
    ...o,
});

describe('WhatsApp limits of a picked library file', () => {
    it('takes the customer’s 792 KB PNG as a template header', () => {
        expect(whatsappProblem(image(), 'image')).toBeNull();
    });

    it('takes big photos and WebPs the server prepares', () => {
        expect(
            whatsappProblem(
                image({
                    mime_type: 'image/jpeg',
                    size_bytes: 9 * MB,
                    width: 5120,
                    height: 2880,
                }),
                'image',
            ),
        ).toBeNull();
        expect(
            whatsappProblem(image({ mime_type: 'image/webp' }), 'image'),
        ).toBeNull();
    });

    it('refuses GIFs, unmeasured big images and the wrong kind', () => {
        expect(
            whatsappProblem(image({ mime_type: 'image/gif' }), 'image'),
        ).toEqual({ code: 'gif' });
        expect(
            whatsappProblem(
                image({
                    size_bytes: 9 * MB,
                    width: undefined,
                    height: undefined,
                }),
                'image',
            ),
        ).toEqual({ code: 'size', want: 'image', maxMb: 5, sizeMb: 9 });
        expect(
            whatsappProblem(image({ width: 9000, height: 6000 }), 'image'),
        ).toEqual({ code: 'edge', max: 4096 });
        expect(whatsappProblem(image(), 'video')).toEqual({
            code: 'kind',
            want: 'video',
            have: 'image',
        });
        expect(
            whatsappProblem(
                {
                    kind: 'video',
                    mime_type: 'video/mp4',
                    size_bytes: 17 * MB,
                    width: 1,
                    height: 1,
                },
                'video',
            ),
        ).toEqual({ code: 'size', want: 'video', maxMb: 16, sizeMb: 17 });
    });

    it('says why in every language', () => {
        for (const locale of Object.keys(
            dictionaries,
        ) as (keyof typeof dictionaries)[]) {
            const t = createTranslator(dictionaries[locale], locale);
            for (const p of [
                { code: 'gif' } as const,
                { code: 'type', want: 'image' } as const,
                { code: 'size', want: 'image', maxMb: 5, sizeMb: 9 } as const,
                { code: 'edge', max: 4096 } as const,
            ]) {
                const text = limitText(t, p);
                expect(text).not.toMatch(/^library\./);
                expect(text).not.toMatch(/\{\w+\}/);
            }
        }
    });

    it('reports progress as a whole percent below 100', () => {
        expect(uploadPercent(0, 0)).toBe(0);
        expect(uploadPercent(456, 1000)).toBe(45);
        expect(uploadPercent(1000, 1000)).toBe(99);
    });
});
