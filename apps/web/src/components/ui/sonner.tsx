'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import { Toaster as Sonner, useSonner, type ToasterProps } from 'sonner';
import {
    CircleCheckIcon,
    InfoIcon,
    TriangleAlertIcon,
    OctagonXIcon,
    Loader2Icon,
} from 'lucide-react';
import { useT } from '@/i18n/client';
import { toastTop, type Tone } from '@/lib/live-toasts';

const TILE = 'flex size-9 shrink-0 items-center justify-center rounded-xl';

/** The icon tile of a toast, in the colour of what happened. */
export const TOAST_TILE: Record<Tone, string> = {
    default: `${TILE} bg-primary/15 text-primary`,
    success: `${TILE} bg-success/15 text-success`,
    warning: `${TILE} bg-warning/20 text-warning`,
    danger: `${TILE} bg-destructive/15 text-destructive`,
};

/**
 * Starts the toasts under the heading in view when one appears: elements
 * with `data-toasts-below` (page headings, a conversation's header) are
 * never covered.
 */
function usePlace() {
    const { toasts } = useSonner();
    const count = toasts.length;
    useEffect(() => {
        if (count === 0) return;
        const bottoms = [
            ...document.querySelectorAll('[data-toasts-below]'),
        ].map((el) => el.getBoundingClientRect().bottom);
        document.documentElement.style.setProperty(
            '--toasts-top',
            `${toastTop(bottoms, window.innerHeight)}px`,
        );
    }, [count]);
}

const Toaster = ({ ...props }: ToasterProps) => {
    const { theme = 'system' } = useTheme();
    const t = useT();
    usePlace();
    // Not at the bottom: the reply box and most save buttons are there.
    const offset = { top: 'var(--toasts-top, 64px)' };

    return (
        <Sonner
            theme={theme as ToasterProps['theme']}
            className="toaster group"
            position="top-center"
            offset={offset}
            mobileOffset={offset}
            closeButton
            containerAriaLabel={t('notifications.title')}
            icons={{
                success: (
                    <span className={TOAST_TILE.success}>
                        <CircleCheckIcon className="size-4" />
                    </span>
                ),
                info: (
                    <span className={TOAST_TILE.default}>
                        <InfoIcon className="size-4" />
                    </span>
                ),
                warning: (
                    <span className={TOAST_TILE.warning}>
                        <TriangleAlertIcon className="size-4" />
                    </span>
                ),
                error: (
                    <span className={TOAST_TILE.danger}>
                        <OctagonXIcon className="size-4" />
                    </span>
                ),
                loading: (
                    <span className={TOAST_TILE.default}>
                        <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" />
                    </span>
                ),
            }}
            style={
                {
                    '--normal-bg': 'var(--popover)',
                    '--normal-text': 'var(--popover-foreground)',
                    '--normal-border': 'var(--border)',
                    '--border-radius': 'var(--radius-2xl)',
                    '--width': '24rem',
                } as React.CSSProperties
            }
            toastOptions={{
                closeButtonAriaLabel: t('common.close'),
                classNames: {
                    // The close button stands inside, where the live
                    // notifications (components/live-toasts.tsx) have it.
                    toast: 'cn-toast data-[styled=true]:gap-3! data-[styled=true]:p-3! data-[styled=true]:pr-11! data-[styled=true]:text-sm! data-[styled=true]:shadow-lg!',
                    icon: 'm-0! size-9!',
                    title: 'font-medium!',
                    description: 'text-muted-foreground!',
                    actionButton:
                        'h-7! rounded-lg! bg-primary! px-2.5! text-primary-foreground!',
                    closeButton:
                        'top-2! right-2! left-auto! size-7! transform-none! rounded-lg! border-0! bg-transparent! text-muted-foreground! hover:bg-accent! hover:text-accent-foreground! [&_svg]:size-4!',
                },
            }}
            {...props}
        />
    );
};

export { Toaster };
