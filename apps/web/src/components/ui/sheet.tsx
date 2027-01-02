'use client';

import { useT } from '@/i18n/client';
import * as React from 'react';
import { cn } from 'cn';
import { Dialog as SheetPrimitive } from 'radix-ui';

import { Button } from '@/components/ui/button';
import { IconHead, type Tone } from '@/components/ui/icon-box';
import { RememberOpener, returnFocus } from '@/components/ui/return-focus';
import { useBeside, useDock } from '@/hooks/use-dock';
import { useStoredFlag } from '@/hooks/use-stored-flag';
import { PinIcon, PinOffIcon, XIcon } from 'lucide-react';

/** The sheet opens beside the page (wide windows) instead of over it. */
const BesideContext = React.createContext(false);

/**
 * A drawer. In a wide window it opens beside the page: nothing is dimmed,
 * the page stays usable and, while the drawer is pinned (the default),
 * makes room for it. Unpinned, it floats over the page and a click outside
 * closes it. In a narrow window, or with `modal`, it covers the page as a
 * dialog. The pin is one choice per browser for every drawer.
 */
function Sheet({
    modal,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Root>) {
    const wide = useBeside();
    // Radix renders another tree for the other mode, which would empty the
    // forms in the drawer: an open drawer keeps the mode it opened in.
    const [beside, setBeside] = React.useState(wide);
    if (!props.open && beside !== wide) setBeside(wide);
    const on = modal === undefined ? beside : !modal;
    return (
        <BesideContext.Provider value={on}>
            <SheetPrimitive.Root data-slot="sheet" modal={!on} {...props} />
        </BesideContext.Provider>
    );
}

/** The pin: one choice per browser for every drawer. */
export const useSheetPin = () => useStoredFlag('messora:sheet-pinned', true);

/** Things outside the drawer that belong to it: messages, menus, dialogs. */
export const ATTACHED =
    '[data-sonner-toaster],[data-radix-popper-content-wrapper],[role="dialog"],[role="alertdialog"],[role="menu"]';

function SheetTrigger({
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
    return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
    return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
    return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
    className,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
    return (
        <SheetPrimitive.Overlay
            data-slot="sheet-overlay"
            className={cn(
                'fixed inset-0 z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0',
                className,
            )}
            {...props}
        />
    );
}

function SheetContent({
    className,
    children,
    side = 'right',
    showCloseButton = true,
    onInteractOutside,
    onEscapeKeyDown,
    onCloseAutoFocus,
    minPage,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
    side?: 'top' | 'right' | 'bottom' | 'left';
    showCloseButton?: boolean;
    /** The width the page needs beside a pinned drawer (px). */
    minPage?: number;
}) {
    const t = useT();
    const beside = React.useContext(BesideContext);
    const [pinned, setPinned] = useSheetPin();
    const [el, setEl] = React.useState<HTMLDivElement | null>(null);
    useDock('sheet', el, beside && pinned, minPage);
    return (
        <SheetPortal>
            {!beside && <SheetOverlay />}
            <SheetPrimitive.Content
                ref={setEl}
                data-slot="sheet-content"
                data-side={side}
                data-beside={beside || undefined}
                className={cn(
                    'fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-full data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-open:animate-in data-open:fade-in-0 data-[side=bottom]:data-open:slide-in-from-bottom-10 data-[side=left]:data-open:slide-in-from-left-10 data-[side=right]:data-open:slide-in-from-right-10 data-[side=top]:data-open:slide-in-from-top-10 data-closed:animate-out data-closed:fade-out-0 data-[side=bottom]:data-closed:slide-out-to-bottom-10 data-[side=left]:data-closed:slide-out-to-left-10 data-[side=right]:data-closed:slide-out-to-right-10 data-[side=top]:data-closed:slide-out-to-top-10',
                    (side === 'left' || side === 'right') && 'sm:max-w-sm',
                    className,
                    // Beside the page: a card at the right edge (left of the
                    // assistant when that is open), never so wide that the
                    // page beside it gets too narrow to use.
                    beside &&
                        'rounded-xl border shadow-sm data-[side=right]:inset-y-2 data-[side=right]:right-[calc(var(--dock-assistant,0px)+0.5rem)] data-[side=right]:h-auto data-[side=right]:w-[max(24rem,calc(100vw-var(--dock-assistant,0px)-48rem))]',
                )}
                onInteractOutside={(e) => {
                    onInteractOutside?.(e);
                    if (!beside || e.defaultPrevented) return;
                    const target = e.detail.originalEvent.target;
                    if (
                        pinned ||
                        e.type === 'dismissableLayer.focusOutside' ||
                        (target instanceof Element && target.closest(ATTACHED))
                    ) {
                        e.preventDefault();
                    }
                }}
                onEscapeKeyDown={(e) => {
                    onEscapeKeyDown?.(e);
                    // Escape belongs to the page while the work is there.
                    if (
                        beside &&
                        pinned &&
                        document.activeElement !== document.body &&
                        !el?.contains(document.activeElement)
                    ) {
                        e.preventDefault();
                    }
                }}
                onCloseAutoFocus={(e) => {
                    onCloseAutoFocus?.(e);
                    returnFocus(e);
                }}
                {...props}
            >
                {children}
                <RememberOpener />
                {showCloseButton && (
                    <div className="absolute top-3 right-3 flex items-center gap-0.5">
                        {beside && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                aria-pressed={pinned}
                                title={t(
                                    pinned
                                        ? 'common.unpinPanel'
                                        : 'common.pinPanel',
                                )}
                                onClick={() => setPinned(!pinned)}
                                data-testid="sheet-pin"
                            >
                                {pinned ? <PinOffIcon /> : <PinIcon />}
                                <span className="sr-only">
                                    {t('common.pinPanel')}
                                </span>
                            </Button>
                        )}
                        <SheetPrimitive.Close data-slot="sheet-close" asChild>
                            <Button variant="ghost" size="icon-sm">
                                <XIcon />
                                <span className="sr-only">
                                    {t('common.close')}
                                </span>
                            </Button>
                        </SheetPrimitive.Close>
                    </div>
                )}
            </SheetPrimitive.Content>
        </SheetPortal>
    );
}

/** The head of a drawer, as `DialogHeader`. */
function SheetHeader({
    className,
    icon,
    tone,
    children,
    ...props
}: React.ComponentProps<'div'> & { icon?: React.ReactNode; tone?: Tone }) {
    const beside = React.useContext(BesideContext);
    return (
        <div
            data-slot="sheet-header"
            className={cn(
                icon
                    ? 'flex items-start gap-3 p-4 pr-12'
                    : 'flex flex-col gap-0.5 p-4',
                className,
                beside && 'pr-20', // the pin and close buttons
            )}
            {...props}
        >
            {icon ? (
                <IconHead icon={icon} tone={tone}>
                    {children}
                </IconHead>
            ) : (
                children
            )}
        </div>
    );
}

/** What gives up first, the main action last, always in view at the foot. */
function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
    return (
        <div
            data-slot="sheet-footer"
            className={cn(
                'mt-auto flex flex-row flex-wrap items-center justify-end gap-2 border-t p-4',
                className,
            )}
            {...props}
        />
    );
}

function SheetTitle({
    className,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
    return (
        <SheetPrimitive.Title
            data-slot="sheet-title"
            className={cn(
                'font-heading text-base font-medium text-foreground',
                className,
            )}
            {...props}
        />
    );
}

function SheetDescription({
    className,
    ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
    return (
        <SheetPrimitive.Description
            data-slot="sheet-description"
            className={cn('text-sm text-muted-foreground', className)}
            {...props}
        />
    );
}

export {
    Sheet,
    SheetTrigger,
    SheetClose,
    SheetContent,
    SheetHeader,
    SheetFooter,
    SheetTitle,
    SheetDescription,
};
