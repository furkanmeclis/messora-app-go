import { Directory, File } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Alert, Platform } from 'react-native';

import type { Schemas } from '@/api/client';
import { saveNotice, saveToPhone } from '@/features/inbox/chat/save';
import {
    galleryName,
    saveableOf,
    type Saveable,
} from '@/features/inbox/chat/save-logic';
import { dictionaries } from '@/i18n/messages';
import { createTranslator } from '@/i18n/translate';
import type { Workspace } from '@/workspace/workspaces';

jest.mock('expo-audio', () => ({}));
jest.mock('expo-video', () => ({}));
jest.mock('expo-sharing', () => ({
    isAvailableAsync: jest.fn(async () => true),
    shareAsync: jest.fn(async () => undefined),
}));

const ws = {
    id: 'w',
    origin: 'https://app.messora.tech',
} as Workspace;
const API = 'https://app.messora.tech/api/v1';
const t = createTranslator(dictionaries.en, 'en');
const headers = { Authorization: 'Bearer tok' };

const at = new Date(2026, 11, 3, 9, 5, 7).toISOString();
const message = (over: object) =>
    ({
        id: 'm',
        type: 'text',
        body: '',
        media: null,
        template: null,
        occurred_at: at,
        created_at: at,
        ...over,
    }) as unknown as Schemas['InboxMessage'];
const withMedia = (type: string, media: object) =>
    message({
        type,
        media: {
            id: 'f1',
            filename: '',
            mime_type: 'image/jpeg',
            size_bytes: 1,
            status: 'stored',
            ...media,
        },
    });

describe('what can be saved', () => {
    it('names photos and videos by their time and type', () => {
        expect(galleryName(at)).toBe('messora-20261203-090507');
        expect(saveableOf(withMedia('image', {}), ws, 'c')).toEqual({
            kind: 'photo',
            uri: `${API}/conversations/c/media/f1`,
            filename: 'messora-20261203-090507.jpg',
            mimeType: 'image/jpeg',
        });
        expect(
            saveableOf(
                withMedia('video', { mime_type: 'video/3gpp; codecs=x' }),
                ws,
                'c',
            )?.filename,
        ).toBe('messora-20261203-090507.3gp');
    });

    it('keeps a document’s name and offers nothing for the rest', () => {
        expect(
            saveableOf(
                withMedia('document', {
                    filename: 'teklif 12.pdf',
                    mime_type: 'application/pdf',
                }),
                ws,
                'c',
            ),
        ).toMatchObject({ kind: 'document', filename: 'teklif 12.pdf' });
        expect(saveableOf(message({}), ws, 'c')).toBeNull();
        expect(saveableOf(withMedia('audio', {}), ws, 'c')).toBeNull();
        expect(saveableOf(withMedia('sticker', {}), ws, 'c')).toBeNull();
        expect(
            saveableOf(withMedia('image', { status: 'pending' }), ws, 'c'),
        ).toBeNull();
    });

    it('finds the photo in a sent template’s header', () => {
        const template = (header?: object) =>
            message({
                type: 'template',
                template: {
                    name: 'promo',
                    language: 'tr',
                    source: 'sent',
                    version: 1,
                    header,
                    body: { text: 'Merhaba' },
                },
            });
        expect(
            saveableOf(
                template({ format: 'IMAGE', media: { file_id: 'f9' } }),
                ws,
                'c',
            ),
        ).toMatchObject({
            kind: 'photo',
            uri: `${API}/conversations/c/media/f9`,
        });
        expect(saveableOf(template(), ws, 'c')).toBeNull();
    });
});

describe('saving to the phone', () => {
    const photo: Saveable = {
        kind: 'photo',
        uri: `${API}/conversations/c/media/f1`,
        filename: 'messora-20261203-090507.jpg',
        mimeType: 'image/jpeg',
    };
    const save = (item = photo) => saveToPhone(item, { ws, headers, t });
    const platform = Platform.OS;
    const version = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
    const onAndroid = (api: number) => {
        Platform.OS = 'android' as typeof Platform.OS;
        Object.defineProperty(Platform, 'Version', {
            configurable: true,
            get: () => api,
        });
    };

    beforeEach(() => {
        jest.clearAllMocks();
        jest.mocked(File.downloadFileAsync).mockImplementation(
            async (_url, dest) => dest as File,
        );
        jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    });
    afterEach(() => {
        Platform.OS = platform;
        Object.defineProperty(Platform, 'Version', version);
        jest.restoreAllMocks();
    });

    it('asks for add-only access, adds the photo and drops its copy', async () => {
        const drop = jest.spyOn(Directory.prototype, 'delete');
        expect(await save()).toBe('saved');
        expect(requestPermissionsAsync).toHaveBeenCalledWith(true);
        expect(File.downloadFileAsync).toHaveBeenCalledWith(
            photo.uri,
            expect.anything(),
            expect.objectContaining({ headers }),
        );
        expect(Asset.create).toHaveBeenCalledWith(
            expect.stringMatching(/messora-20261203-090507\.jpg$/),
        );
        expect(drop).toHaveBeenCalled();
    });

    it('needs no permission on Android 11 and later, only before', async () => {
        onAndroid(30);
        expect(await save()).toBe('saved');
        expect(requestPermissionsAsync).not.toHaveBeenCalled();
        onAndroid(29);
        expect(await save()).toBe('saved');
        expect(requestPermissionsAsync).toHaveBeenCalledWith(true);
    });

    it('downloads nothing when refused, and offers the settings later', async () => {
        jest.mocked(requestPermissionsAsync).mockResolvedValueOnce({
            granted: false,
            canAskAgain: true,
        } as never);
        expect(await save()).toBe('denied');
        expect(Alert.alert).not.toHaveBeenCalled();
        jest.mocked(requestPermissionsAsync).mockResolvedValueOnce({
            granted: false,
            canAskAgain: false,
        } as never);
        expect(await save()).toBe('blocked');
        expect(Alert.alert).toHaveBeenCalledTimes(1);
        expect(File.downloadFileAsync).not.toHaveBeenCalled();
    });

    it('saves a file once when tapped twice', async () => {
        expect(await Promise.all([save(), save()])).toEqual(['saved', 'busy']);
        expect(Asset.create).toHaveBeenCalledTimes(1);
    });

    it('reports a failed download or a full gallery', async () => {
        jest.mocked(File.downloadFileAsync).mockRejectedValueOnce(
            new Error('offline'),
        );
        expect(await save()).toBe('failed');
        jest.mocked(Asset.create).mockRejectedValueOnce(new Error('full'));
        expect(await save()).toBe('failed');
    });

    it('hands documents to the share sheet without asking for access', async () => {
        const doc: Saveable = {
            kind: 'document',
            uri: photo.uri,
            filename: 'teklif.pdf',
            mimeType: 'application/pdf',
        };
        expect(await save(doc)).toBe('shared');
        expect(requestPermissionsAsync).not.toHaveBeenCalled();
        expect(Asset.create).not.toHaveBeenCalled();
        expect(Sharing.shareAsync).toHaveBeenCalledWith(
            expect.stringMatching(/teklif\.pdf$/),
            expect.objectContaining({ mimeType: 'application/pdf' }),
        );
        expect(saveNotice(doc, 'shared')).toBeNull();
    });

    it('says what happened', () => {
        expect(saveNotice(photo, 'saved')).toEqual({
            key: 'inbox.save.savedPhoto',
            tone: 'success',
        });
        expect(saveNotice({ ...photo, kind: 'video' }, 'saved')?.key).toBe(
            'inbox.save.savedVideo',
        );
        expect(saveNotice(photo, 'failed')?.tone).toBe('error');
        expect(saveNotice(photo, 'denied')?.tone).toBe('error');
        expect(saveNotice(photo, 'blocked')).toBeNull();
    });
});
