import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    libraryPreviewSrc,
    messagePreviewSrc,
    safeMediaSrc,
} from './media-url.ts';

test('media URLs that only load content pass unchanged', () => {
    for (const url of [
        'blob:https://acme.messora.tech/0b4f5c1e-8f0a-4c51-9a55-2f0b4c9d7e21',
        'data:image/png;base64,iVBORw0KGgo=',
        'https://cdn.example.com/a/b.jpg?X-Amz-Signature=ab%2Fcd&x=1',
        'http://localhost:3000/bff/media/c1/m1',
        '/bff/library/asset/42?size=thumb',
    ]) {
        assert.equal(safeMediaSrc(url), url);
    }
});

test('other schemes and protocol-relative URLs are dropped', () => {
    for (const url of [
        'javascript:alert(1)',
        ' javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox',
        '//evil.example/x.png',
        '/\\evil.example/x.png',
        'file:///etc/passwd',
        'x.png',
    ]) {
        assert.equal(safeMediaSrc(url), undefined, url);
    }
    assert.equal(safeMediaSrc(''), undefined);
    assert.equal(safeMediaSrc(undefined), undefined);
    assert.equal(safeMediaSrc(null), undefined);
});

test('attribute-breaking characters are percent-encoded', () => {
    assert.equal(
        safeMediaSrc('https://x.example/a"b\'c<d>e'),
        'https://x.example/a%22b%27c%3Cd%3Ee',
    );
});

test('a library picture has one address, whatever shows it', () => {
    assert.equal(libraryPreviewSrc('a1'), '/bff/library/a1?preview=1');
    assert.equal(
        libraryPreviewSrc('a1', 'c1'),
        '/bff/library/a1?preview=1&conversation=c1',
    );
    assert.equal(messagePreviewSrc('c1', 'm1'), '/bff/media/c1/m1?preview=1');
    for (const u of [
        libraryPreviewSrc('a1', 'c1'),
        messagePreviewSrc('c', 'm'),
    ])
        assert.equal(safeMediaSrc(u), u);
});
