import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { unwrap, type ApiClient } from '@/api/client';

import type { ContactFilter } from './api';

/** "messora-contacts-2026-12-03.csv" (the phone's own date). */
export function exportFilename(now = new Date()): string {
    const two = (n: number) => String(n).padStart(2, '0');
    return `messora-contacts-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.csv`;
}

/** The export's query: the list's own filter, as the panel sends it. */
export function exportQuery(filter: ContactFilter) {
    const q = filter.q?.trim().slice(0, 100);
    return {
        format: 'csv' as const,
        ...(q ? { q } : {}),
        ...(filter.tagId ? { tag_id: filter.tagId } : {}),
    };
}

/**
 * Downloads the contacts matching the list's filter (GET /contact-exports:
 * the server checks `contacts.export`, builds the same file as the panel
 * and writes the audit entry) and opens the share sheet. Goes through the
 * typed client, so a refusal keeps its message. Resolves to false when the
 * device cannot share files.
 */
export async function exportContacts(
    api: ApiClient,
    filter: ContactFilter,
    title: string,
): Promise<boolean> {
    if (!(await Sharing.isAvailableAsync())) return false;
    const csv = await unwrap(
        api.GET('/contact-exports', {
            params: { query: exportQuery(filter) },
            headers: { Accept: 'text/csv' },
            parseAs: 'text',
        }),
    );
    // The file holds personal data: only the newest one exists, and none
    // is left once the iOS sheet closes. Android's sheet closes before the
    // chosen app has read the file, so there it waits for the next export.
    const dir = new Directory(Paths.cache, 'contact-exports');
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true, idempotent: true });
    const file = new File(dir, exportFilename());
    file.create();
    file.write(csv);
    try {
        await Sharing.shareAsync(file.uri, {
            mimeType: 'text/csv',
            UTI: 'public.comma-separated-values-text',
            dialogTitle: title,
        });
    } finally {
        if (Platform.OS === 'ios') dir.delete();
    }
    return true;
}
