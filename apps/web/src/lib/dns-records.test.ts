import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isApex, relativeHost, zoneOf } from './dns-records.ts';

test('zone of a host', () => {
    assert.equal(zoneOf('deneme.otopoly.app'), 'otopoly.app');
    assert.equal(zoneOf('panel.firma.com.tr'), 'firma.com.tr');
    assert.equal(zoneOf('a.b.example.co.uk'), 'example.co.uk');
    assert.equal(zoneOf('example.com'), 'example.com');
});

test('the host a registrar panel asks for', () => {
    assert.equal(relativeHost('deneme.otopoly.app'), 'deneme');
    assert.equal(
        relativeHost('_messora.deneme.otopoly.app'),
        '_messora.deneme',
    );
    assert.equal(relativeHost('_messora.firma.com.tr'), '_messora');
    assert.equal(relativeHost('firma.com.tr'), '@');
    assert.equal(relativeHost('panel.firma.com.tr'), 'panel');
});

test('apex domains', () => {
    assert.equal(isApex('firma.com.tr'), true);
    assert.equal(isApex('www.firma.com.tr'), false);
});
