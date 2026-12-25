import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readCampaignDraft, writeCampaignDraft } from './campaign-draft.ts';

test('an unfinished campaign is kept per member and can be forgotten', () => {
    const m = new Map<string, string>();
    const store = () =>
        ({
            getItem: (k: string) => m.get(k) ?? null,
            setItem: (k: string, v: string) => void m.set(k, v),
            removeItem: (k: string) => void m.delete(k),
        }) as unknown as Storage;
    const values = { name: 'Kış', params: { mediaPreview: 'blob:x', body: 1 } };
    writeCampaignDraft('a', values, store);
    assert.deepEqual(readCampaignDraft('a', store), {
        name: 'Kış',
        params: { body: 1 },
    });
    assert.equal(readCampaignDraft('b', store), null);
    writeCampaignDraft('a', null, store);
    assert.equal(readCampaignDraft('a', store), null);
    m.set('campaign-draft:a', 'broken');
    assert.equal(readCampaignDraft('a', store), null);
});
