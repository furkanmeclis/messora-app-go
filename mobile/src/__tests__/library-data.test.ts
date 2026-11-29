import { writeSession } from '@/auth/token-store';
import {
    assetContentUrl,
    flattenPages,
    kindOfMime,
    libraryKeys,
    parseTags,
    uploadLibraryAsset,
} from '@/features/library/api';
import { canEditAsset } from '@/features/library/asset-detail';
import { columnsFor } from '@/features/library/library-grid';
import { storageShare } from '@/features/library/library-settings';
import type { Workspace } from '@/workspace/workspaces';

jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('expo-audio', () => ({
    useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn() }),
    useAudioPlayerStatus: () => ({
        playing: false,
        duration: 3,
        currentTime: 0,
    }),
}));
jest.mock('expo-video', () => ({
    useVideoPlayer: () => ({}),
    VideoView: () => null,
}));

type Upload = {
    url: string;
    opts: { headers: Record<string, string> };
};
const mockUploads: Upload[] = [];
let mockAnswer: { status: number; body: string } | null = null;

jest.mock('expo-file-system', () => {
    class MockFile {
        mockUri: string;
        constructor(...parts: unknown[]) {
            this.mockUri = parts.map(String).join('/');
        }
        async upload(mockUrl: string, mockOpts: Upload['opts']) {
            mockUploads.push({ url: mockUrl, opts: mockOpts });
            return (
                mockAnswer ?? {
                    status: 201,
                    body: JSON.stringify({
                        data: { id: 'a1', deduplicated: true },
                    }),
                }
            );
        }
    }
    class MockDirectory extends MockFile {}
    return {
        UploadType: { BINARY_CONTENT: 0 },
        File: MockFile,
        Directory: MockDirectory,
        Paths: {
            cache: new MockDirectory('cache'),
            document: new MockDirectory('doc'),
        },
    };
});

const WS = 'app.messora.tech~t1';
const ws: Workspace = {
    id: WS,
    host: 'app.messora.tech',
    origin: 'https://app.messora.tech',
    name: 'Acme',
    tenantId: 't1',
    signedIn: true,
    addedAt: '2026-11-29T00:00:00Z',
};

beforeEach(async () => {
    mockUploads.length = 0;
    mockAnswer = null;
    await writeSession(WS, {
        origin: ws.origin,
        accessToken: 'tok',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
});

test('uploads the raw file with its options in the query string', async () => {
    const asset = await uploadLibraryAsset(
        ws,
        {
            uri: 'file:///cache/photo.jpg',
            filename: 'photo.jpg',
            mimeType: 'image/jpeg',
            width: 1200.4,
            height: 800,
            durationMs: 1500,
        },
        { visibility: 'private', folder: 'Kampanya', tags: ['kış', 'indirim'] },
    );
    expect(asset).toMatchObject({ id: 'a1', deduplicated: true });
    expect(mockUploads).toHaveLength(1);
    const { url, opts } = mockUploads[0]!;
    const u = new URL(url);
    expect(u.pathname).toBe('/api/v1/library/assets');
    expect(u.searchParams.get('filename')).toBe('photo.jpg');
    expect(u.searchParams.get('visibility')).toBe('private');
    expect(u.searchParams.get('folder')).toBe('Kampanya');
    expect(u.searchParams.get('tags')).toBe('kış,indirim');
    expect(u.searchParams.get('width')).toBe('1200');
    expect(u.searchParams.get('height')).toBe('800');
    expect(u.searchParams.get('duration_ms')).toBe('1500');
    expect(opts.headers.Authorization).toBe('Bearer tok');
    expect(opts.headers['Content-Type']).toBe('image/jpeg');
});

test('a refused upload throws the API error (no billing wording)', async () => {
    mockAnswer = {
        status: 409,
        body: JSON.stringify({
            error: {
                code: 'PLAN_LIMIT_REACHED',
                message: 'Storage full',
                details: [{ code: 'storage_bytes' }],
            },
        }),
    };
    await expect(
        uploadLibraryAsset(ws, {
            uri: 'file:///x.pdf',
            filename: 'x.pdf',
            mimeType: 'application/pdf',
        }),
    ).rejects.toMatchObject({ status: 409, code: 'PLAN_LIMIT_REACHED' });
});

test('library helpers', () => {
    expect(parseTags(' a, b ,a,, c ')).toEqual(['a', 'b', 'c']);
    expect(parseTags('x'.repeat(50))[0]).toHaveLength(40);
    expect(kindOfMime('image/png')).toBe('image');
    expect(kindOfMime('video/mp4')).toBe('video');
    expect(kindOfMime('application/pdf')).toBe('document');
    expect(assetContentUrl(ws, 'a1', { thumbnail: true })).toBe(
        'https://app.messora.tech/api/v1/library/assets/a1/content?thumbnail=true',
    );
    expect(columnsFor(390)).toBe(3);
    expect(columnsFor(100)).toBe(2);
    expect(columnsFor(5000)).toBe(8);
    expect(storageShare(50, 100)).toBe(0.5);
    expect(storageShare(50, null)).toBeNull();
    expect(storageShare(500, 100)).toBe(1);
    expect(
        flattenPages({
            pages: [{ data: [{ id: '1' } as never] }, { data: [] }],
        }),
    ).toHaveLength(1);
});

test('query keys normalise filters', () => {
    expect(libraryKeys.assets(WS, { q: ' x ', kind: undefined })).toEqual(
        libraryKeys.assets(WS, { q: 'x' }),
    );
    expect(libraryKeys.assets(WS).slice(0, 2)).toEqual(['ws', WS]);
});

test('who may change a file', () => {
    const mine = { owner_id: 'u1', visibility: 'private' };
    const team = { owner_id: 'u2', visibility: 'team' };
    expect(canEditAsset(mine, 'u1', false)).toBe(true);
    expect(canEditAsset(team, 'u1', false)).toBe(false);
    expect(canEditAsset(team, 'u1', true)).toBe(true);
    expect(
        canEditAsset({ owner_id: 'u2', visibility: 'private' }, 'u1', true),
    ).toBe(false);
});
