/**
 * Files of the assistant (docs/ASSISTANT.md "Files"), free of React so it
 * can be unit tested: what a file looks like in the chat and why one could
 * not be read.
 */
import type { Schemas } from '@/lib/types';

export type AssistantFile = Schemas['AssistantFile'];

/** What the file dialog offers; the API decides by the content. */
export const ACCEPT =
    'image/jpeg,image/png,image/webp,.pdf,.docx,.xlsx,.csv,.txt,.md';

export type FileKind = 'image' | 'pdf' | 'sheet' | 'doc' | 'text';

/** How a file is drawn: by its type, or its name before the API told it. */
export function fileKind(mime: string, name = ''): FileKind {
    const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
    if (mime.startsWith('image/')) return 'image';
    if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (/spreadsheetml|csv/.test(mime) || ['xlsx', 'csv'].includes(ext))
        return 'sheet';
    if (/wordprocessingml/.test(mime) || ext === 'docx') return 'doc';
    return 'text';
}

/** The badge on a file: "PDF", "XLSX". */
export function fileBadge(mime: string, name: string): string {
    const ext = /\.([a-z0-9]{2,4})$/i.exec(name)?.[1];
    if (ext) return ext.toUpperCase();
    return {
        image: 'IMG',
        pdf: 'PDF',
        sheet: 'XLSX',
        doc: 'DOCX',
        text: 'TXT',
    }[fileKind(mime, name)];
}

/** Problems the panel has words for (assistant.files.problems). */
export const PROBLEMS = [
    'type',
    'broken',
    'password',
    'empty',
    'too_big',
    'no_rows',
    'forbidden',
    'lost',
    'internal',
] as const;

export function problemOf(code: string | undefined | null) {
    return PROBLEMS.find((p) => p === code) ?? 'internal';
}

/** A pasted picture arrives as "image.png": give it a name of its own. */
export function pastedName(name: string, type: string, at: Date): string {
    if (name && !/^image\.(png|jpe?g|webp)$/i.test(name)) return name;
    const ext = (type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const stamp = at.toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return `image-${stamp}.${ext}`;
}

/** Whether the API is still at work on a file. */
export const working = (status: AssistantFile['status']) =>
    status === 'reading' || status === 'preparing';
