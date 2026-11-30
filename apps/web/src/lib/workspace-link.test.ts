import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    withoutWorkspace,
    workspaceId,
    workspaceOfPath,
} from './workspace-link.ts';
import { isSharedHost, platformHostKind } from './platform-host.ts';

const id = '01234567-89ab-7def-8123-456789abcdef';

test('workspace ids from links', () => {
    assert.equal(workspaceId(id.toUpperCase()), id);
    assert.equal(workspaceId(' ' + id + ' '), id);
    for (const bad of ['', 'acme', id + 'x', null, 42, "1' or 1=1"]) {
        assert.equal(workspaceId(bad), undefined, String(bad));
    }
});

test('the workspace a next path names', () => {
    assert.equal(workspaceOfPath(`/billing?workspace=${id}`), id);
    assert.equal(workspaceOfPath('/billing'), undefined);
    assert.equal(
        withoutWorkspace(`/settings/webhooks?workspace=${id}&tab=a`),
        '/settings/webhooks?tab=a',
    );
    assert.equal(withoutWorkspace(`/?workspace=${id}`), '/');
});

test('host kinds', () => {
    const base = 'messora.tech';
    assert.equal(platformHostKind('app.messora.tech', base), 'shared');
    assert.equal(platformHostKind('APP.messora.tech:443', base), 'shared');
    assert.equal(platformHostKind('admin.messora.tech', base), 'admin');
    assert.equal(platformHostKind('messora.tech', base), 'platform');
    assert.equal(platformHostKind('www.messora.tech', base), 'platform');
    assert.equal(platformHostKind('hooks.messora.tech', base), 'hooks');
    assert.equal(platformHostKind('acme.messora.tech', base), 'workspace');
    assert.equal(platformHostKind('panel.acme.com', base), 'workspace');
    assert.equal(platformHostKind('app.messora.tech', ''), 'workspace');
    assert.ok(isSharedHost('app.e2e.localhost:8117', 'e2e.localhost'));
});
