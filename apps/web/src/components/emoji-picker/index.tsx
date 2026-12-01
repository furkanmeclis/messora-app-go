'use client';

import dynamic from 'next/dynamic';
import { Spinner } from '@/components/ui/spinner';
import { useT } from '@/i18n/client';
import type { EmojiPickerProps } from './picker';

export type { EmojiPickerProps };

const load = () => import('./picker');

/** Starts loading the picker's code early (e.g. when its button is hovered). */
export function preloadEmojiPicker() {
    void load();
}

function Loading() {
    const t = useT();
    return (
        <div
            role="status"
            aria-live="polite"
            className="flex h-[23rem] w-[21.5rem] max-w-[calc(100vw-2rem)] items-center justify-center gap-2 text-sm text-muted-foreground"
        >
            <Spinner /> {t('emoji.loading')}
        </div>
    );
}

const Lazy = dynamic(load, { ssr: false, loading: Loading });

/**
 * The panel's full emoji picker (frimousse with the bundled Emojibase
 * data), loaded on demand: pages carry neither its code nor its data until
 * it opens. Put it in a PopoverContent with `p-0`.
 */
export function EmojiPicker(props: EmojiPickerProps) {
    return <Lazy {...props} />;
}
