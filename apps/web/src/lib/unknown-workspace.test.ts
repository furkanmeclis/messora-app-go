import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preferredLang, unknownWorkspacePage } from './unknown-workspace.ts';

test('language follows Accept-Language', () => {
    assert.equal(preferredLang('tr-TR,tr;q=0.9,en;q=0.8'), 'tr');
    assert.equal(preferredLang('en-US,en;q=0.9'), 'en');
    assert.equal(preferredLang(null), 'en');
});

test('the page names the problem, links the shared host and is not indexed', () => {
    const html = unknownWorkspacePage('tr', 'https://app.messora.tech/login');
    assert.match(html, /Bu adreste bir Messora çalışma alanı yok/);
    assert.match(html, /href="https:\/\/app\.messora\.tech\/login"/);
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.doesNotMatch(html, /<form/);
});

test('the link is escaped', () => {
    const html = unknownWorkspacePage('en', 'https://x"><b>');
    assert.equal(html.includes('"><b>'), false);
    assert.equal(html.includes('&quot;&gt;&lt;b&gt;'), true);
});
