import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Schemas } from '@/lib/types';
import { checkState, rateDiffs, safeChanges } from './price-check.ts';

type Figures = Schemas['PriceCheckFigures'];

const figures = (f: Partial<Figures> = {}): Figures => ({
    currency: 'USD',
    input: '2',
    output: '10',
    cached_input: null,
    cache_write_5m: null,
    cache_write_1h: null,
    thresholds: [],
    ...f,
});

describe('price check', () => {
    it('names only the rates that differ', () => {
        assert.deepEqual(rateDiffs(figures(), figures({ input: '2.00' })), []);
        assert.deepEqual(
            rateDiffs(
                figures(),
                figures({
                    output: '12',
                    thresholds: [{ input_tokens_over: 272000, input: '4' }],
                }),
            ),
            [
                { rate: 'output', over: null, from: '10', to: '12' },
                { rate: 'input', over: 272000, from: null, to: '4' },
            ],
        );
    });

    it('lists every rate of a new price and a dropped long price', () => {
        assert.deepEqual(
            rateDiffs(null, figures()).map((d) => d.rate),
            ['input', 'output'],
        );
        assert.deepEqual(
            rateDiffs(
                figures({ thresholds: [{ input_tokens_over: 1, input: '4' }] }),
                figures(),
            ),
            [{ rate: 'input', over: 1, from: '4', to: null }],
        );
    });

    it('never applies held or new prices with the rest', () => {
        const c = (
            model: string,
            change: 'new' | 'changed',
            held: Schemas['PriceCheckChange']['held'] = [],
        ): Schemas['PriceCheckChange'] => ({
            model,
            change,
            held,
            current: null,
            next: figures(),
            digest: model,
        });
        assert.deepEqual(
            safeChanges([
                c('a', 'changed'),
                c('b', 'changed', ['big_change']),
                c('c', 'new'),
            ]).map((x) => x.model),
            ['a'],
        );
    });

    it('puts a failure before everything else', () => {
        const status = {
            url: '',
            last_checked_at: '2026-12-23T00:00:00Z',
            last_read_at: null,
            error: '',
            failing_since: null,
        };
        assert.equal(
            checkState({ ...status, error: 'HTTP 503' }, true),
            'failed',
        );
        assert.equal(
            checkState({ ...status, last_checked_at: null }, false),
            'never',
        );
        assert.equal(checkState(status, true), 'open');
        assert.equal(checkState(status, false), 'ok');
    });
});
