import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    aboutLines,
    reviewsShown,
    viewOf,
    viewsOf,
    type AnswerReviewState,
} from './answer-reviews.ts';
import { visibleNav } from './navigation.ts';
import en from '../i18n/messages/en/answer-reviews.ts';
import tr from '../i18n/messages/tr/answer-reviews.ts';
import de from '../i18n/messages/de/answer-reviews.ts';
import fr from '../i18n/messages/fr/answer-reviews.ts';
import es from '../i18n/messages/es/answer-reviews.ts';
import it from '../i18n/messages/it/answer-reviews.ts';

const state = (s: Partial<AnswerReviewState> = {}): AnswerReviewState => ({
    available: false,
    needs_permit: false,
    enabled: false,
    managers: false,
    can_change: false,
    can_decide: false,
    retention_days: 90,
    reviews: 0,
    unseen: 0,
    objections: 0,
    ...s,
});

test('nobody reads of the reviews until the platform has them', () => {
    assert.equal(reviewsShown(null), false);
    assert.equal(reviewsShown(state({ can_change: true })), false);
    assert.equal(reviewsShown(state({ available: true })), false);
    assert.equal(
        reviewsShown(state({ available: true, can_change: true })),
        true,
    );
    assert.equal(
        reviewsShown(state({ needs_permit: true, can_change: true })),
        true,
    );
    assert.equal(reviewsShown(state({ available: true, enabled: true })), true);
    // Switched off: what was written about somebody stays theirs to read.
    assert.equal(reviewsShown(state({ reviews: 2 })), true);
    const ids = (f: string[]) => visibleNav([], false, f).map((i) => i.id);
    assert.ok(!ids([]).includes('answer-reviews'));
    assert.ok(ids(['answer-reviews']).includes('answer-reviews'));
});

test('each member has the parts of their role', () => {
    const on = { available: true, enabled: true };
    assert.deepEqual(viewsOf(state(on)), ['mine']);
    assert.deepEqual(viewsOf(state({ ...on, can_decide: true })), [
        'mine',
        'topics',
        'objections',
    ]);
    assert.deepEqual(
        viewsOf(state({ available: true, can_decide: true, can_change: true })),
        ['mine', 'settings'],
    );
    assert.equal(viewOf(state(on), 'objections'), 'mine');
    assert.equal(
        viewOf(state({ ...on, can_decide: true }), 'objections'),
        'objections',
    );
});

test('the text says who reads the reviews', () => {
    assert.ok(aboutLines(false).includes('private'));
    assert.ok(!aboutLines(false).includes('managers'));
    assert.ok(aboutLines(true).includes('managers'));
});

// The text for the team is a draft and never claims a legal approval; no
// text has a place for a score.
test('the texts promise no legal approval and hold no score', () => {
    const texts = (v: unknown): string[] =>
        typeof v === 'string' ? [v] : Object.values(v as object).flatMap(texts);
    for (const [lang, r] of Object.entries({ en, tr, de, fr, es, it })) {
        for (const s of texts(r)) {
            assert.doesNotMatch(
                s,
                /legally (approved|compliant)|hukuken|rechtlich geprüft|juridiquement approuvé|legalmente aprobad|legalmente approvat/i,
                `${lang}: ${s}`,
            );
            assert.doesNotMatch(s, /\{(score|rank|points)\}/, `${lang}: ${s}`);
        }
        assert.match(
            r.settings.legal,
            /draft|taslak|Entwurf|projet|borrador|bozza/,
            lang,
        );
    }
});
