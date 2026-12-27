import test from 'node:test';
import assert from 'node:assert/strict';
import { formatChecked, readSnapshot, STATES, TOO_OLD } from './status.ts';

const now = new Date('2026-12-27T12:00:00Z');
const doc = (over: object = {}) => ({
  status: 'operational', updated_at: '2026-12-27T11:59:00Z',
  components: [{ key: 'app', name: { tr: 'Panel', en: 'Panel' }, status: 'operational' }, { key: 'api', name: {}, status: 'degraded' }],
  incidents: [], maintenances: [], ...over,
});

test('the document of the status page becomes a snapshot', () => {
  const s = readSnapshot(doc(), now)!;
  assert.equal(s.overall, 'operational');
  assert.deepEqual(s.services, { app: 'operational', api: 'degraded' });
  for (const status of STATES) assert.equal(readSnapshot(doc({ status }), now)?.overall, status);
});

test('what cannot be trusted is not shown as a state', () => {
  for (const bad of [null, 'x', [], {}, { error: { code: 'UNAVAILABLE' } }, doc({ status: 'fine' }), doc({ status: 'toString' }), doc({ updated_at: 'yesterday' }), doc({ updated_at: undefined }), doc({ components: {} }), doc({ components: [] })]) {
    assert.equal(readSnapshot(bad, now), null, JSON.stringify(bad));
  }
  assert.deepEqual(readSnapshot(doc({ components: [null, { key: 'app', status: 'new_state' }, { key: 'api', status: 'maintenance' }] }), now)!.services, { api: 'maintenance' });
});

test('old good news proves nothing, an old outage still counts', () => {
  const updated_at = new Date(now.getTime() - TOO_OLD - 1000).toISOString();
  assert.equal(readSnapshot(doc({ updated_at }), now), null);
  assert.equal(readSnapshot(doc({ updated_at, status: 'major_outage' }), now)?.overall, 'major_outage');
});

test('times are in Turkish time and in the format of the language', () => {
  const d = new Date('2026-12-27T21:05:00Z');
  assert.equal(formatChecked(d, 'de-DE'), '28. Dezember 2026 um 00:05\u00a0(UTC+3)');
  assert.match(formatChecked(d, 'tr-TR'), /^28 Aralık 2026.* 00:05\u00a0\(UTC\+3\)$/);
});
