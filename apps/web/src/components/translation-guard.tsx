'use client';

import { guardTranslatedNodes } from '@/lib/translation-guard';

// With the script, before React changes the page for the first time.
if (typeof window !== 'undefined') guardTranslatedNodes(Node.prototype);

/** Keeps the pages working while the browser translates them. */
export function TranslationGuard() {
    return null;
}
