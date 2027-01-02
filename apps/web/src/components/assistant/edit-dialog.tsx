'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, RefreshCw, Trash2 } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { notify } from '@/components/notify';
import { OraLogo } from '@/components/ora/ora-icon';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { ColorPicker } from '@/components/ui/color-picker';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useModKey } from '@/hooks/use-mod-key';
import { useT } from '@/i18n/client';
import type { AssistantThread } from '@/lib/assistant';
import { decideKey } from '@/lib/assistant-approval';
import {
    lastColors,
    LOOK_ICONS,
    READY_COLORS,
    type LookIcon,
} from '@/lib/assistant-look';
import { hexToHsv, hsvToHex, parseHex, type Hsv } from '@/lib/color';
import { cn } from '@/lib/utils';
import {
    editAssistantThreadAction,
    suggestAssistantLookAction,
} from './actions';
import { KeyHint } from './approval-card';
import { LOOK_GLYPHS, LookTile, TINT, tintOf } from './look-tile';

const COLOR_NAMES = [
    'indigo',
    'blue',
    'cyan',
    'teal',
    'green',
    'orange',
    'pink',
    'violet',
] as const;

const COLORS_KEY = 'messora:assistant-colors';

function keptColors(): string[] {
    try {
        const v: unknown = JSON.parse(localStorage.getItem(COLORS_KEY) ?? '[]');
        return Array.isArray(v)
            ? lastColors(v.filter((x) => typeof x === 'string'))
            : [];
    } catch {
        return [];
    }
}

/**
 * Name, icon and colour of a chat. Ora's suggestions come from the chat; what
 * the member picks here stays until they give it back to Ora.
 */
export function EditDialog({
    thread,
    onClose,
    onChange,
}: {
    thread: AssistantThread;
    onClose: () => void;
    onChange: (thread: AssistantThread) => void;
}) {
    const t = useT();
    const mod = useModKey();
    const id = useId();
    const [title, setTitle] = useState(thread.title);
    const [suggestion, setSuggestion] = useState(thread.suggestion);
    // What the member picks now; undefined leaves it as it is.
    const [icon, setIcon] = useState<LookIcon>();
    const [color, setColor] = useState<string>();
    const [auto, setAuto] = useState(!thread.look_manual);
    const [own, setOwn] = useState(false);
    const [last, setLast] = useState<string[]>([]);
    const [busy, setBusy] = useState<'suggest' | 'save' | null>(null);
    const [failed, setFailed] = useState(false);

    const shownIcon = auto ? suggestion?.icon : (icon ?? thread.icon);
    const shownColor = auto ? suggestion?.color : (color ?? thread.color);

    const suggest = async (again: boolean) => {
        setBusy('suggest');
        setFailed(false);
        const r = await suggestAssistantLookAction(thread.id, again);
        setBusy(null);
        if (!r.ok) {
            // Before the first answer there is nothing to suggest from.
            if (again) notify(r);
            else setFailed(true);
            return;
        }
        setSuggestion(r.data.suggestion);
        onChange(r.data);
    };

    const first = useRef(!thread.suggestion);
    useEffect(() => {
        queueMicrotask(() => setLast(keptColors()));
        if (!first.current) return;
        first.current = false;
        queueMicrotask(() => void suggest(false));
        // Once, when the dialog opens.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const pickIcon = (i: LookIcon) => {
        // The colour stays what it was when only the icon is the member's.
        setIcon(i);
        setAuto(false);
    };
    const pickColor = (c: string) => {
        setColor(c);
        setAuto(false);
    };

    const save = async () => {
        if (busy === 'save') return;
        setBusy('save');
        const r = await editAssistantThreadAction(thread.id, {
            ...(title.trim() !== thread.title ? { title } : {}),
            ...(auto
                ? thread.look_manual
                    ? { auto_look: true }
                    : {}
                : {
                      ...(icon ? { icon } : {}),
                      ...(color ? { color } : {}),
                  }),
        });
        setBusy(null);
        if (!notify(r)) return;
        if (!auto && color)
            try {
                localStorage.setItem(
                    COLORS_KEY,
                    JSON.stringify(lastColors(keptColors(), color)),
                );
            } catch {
                // Without storage the colours are not remembered.
            }
        onChange(r.data);
        onClose();
    };

    const names = suggestion?.names ?? [];
    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] gap-5 overflow-y-auto sm:max-w-lg"
                data-testid="assistant-edit"
                onKeyDown={(e) => {
                    if (decideKey(e.nativeEvent) !== 'yes') return;
                    e.preventDefault();
                    void save();
                }}
            >
                <DialogHeader>
                    <DialogTitle>{t('assistant.look.title')}</DialogTitle>
                </DialogHeader>
                <form
                    className="grid gap-5"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void save();
                    }}
                >
                    <div className="flex items-center gap-3">
                        <LookTile
                            icon={shownIcon}
                            color={shownColor}
                            className="size-10 rounded-xl [&>svg]:size-5"
                        />
                        <Input
                            aria-label={t('assistant.look.name')}
                            value={title}
                            maxLength={200}
                            onChange={(e) => setTitle(e.target.value)}
                        />
                    </div>

                    {!failed && (
                        <section aria-labelledby={`${id}-names`}>
                            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                                <OraLogo className="size-4 shrink-0" />
                                <h3 id={`${id}-names`} className="flex-1">
                                    {t('assistant.look.suggested')}
                                </h3>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    disabled={busy !== null}
                                    title={t('assistant.look.refreshCost')}
                                    onClick={() => void suggest(true)}
                                    data-testid="assistant-edit-again"
                                >
                                    {busy === 'suggest' ? (
                                        <Spinner />
                                    ) : (
                                        <RefreshCw />
                                    )}
                                    {t('assistant.look.refresh')}
                                    <span className="sr-only">
                                        {t('assistant.look.refreshCost')}
                                    </span>
                                </Button>
                            </div>
                            <div
                                className="flex flex-wrap gap-2"
                                aria-busy={busy === 'suggest'}
                                data-testid="assistant-edit-names"
                            >
                                {busy === 'suggest' && names.length === 0
                                    ? [28, 36, 32, 30].map((w, i) => (
                                          <Skeleton
                                              key={i}
                                              className="h-8 rounded-full"
                                              style={{ width: w * 4 }}
                                          />
                                      ))
                                    : names.map((n) => (
                                          <button
                                              key={n}
                                              type="button"
                                              aria-pressed={title === n}
                                              onClick={() => setTitle(n)}
                                              className={cn(
                                                  'min-h-8 rounded-full border px-3 py-1 text-left text-sm break-words outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 pointer-coarse:min-h-11',
                                                  title === n &&
                                                      'border-primary bg-primary/10 font-medium text-primary',
                                              )}
                                          >
                                              {n}
                                          </button>
                                      ))}
                            </div>
                        </section>
                    )}

                    <section>
                        <h3
                            id={`${id}-icon`}
                            className="mb-2 text-xs text-muted-foreground"
                        >
                            {t('assistant.look.icon')}
                        </h3>
                        <RadioGroup.Root
                            aria-labelledby={`${id}-icon`}
                            value={shownIcon ?? ''}
                            onValueChange={(v) => pickIcon(v as LookIcon)}
                            className="grid grid-cols-4 gap-2 sm:grid-cols-8"
                            style={shownColor ? tintOf(shownColor) : undefined}
                        >
                            {LOOK_ICONS.map((i) => {
                                const Glyph = LOOK_GLYPHS[i];
                                const name = t(`assistant.look.icons.${i}`);
                                return (
                                    <RadioGroup.Item
                                        key={i}
                                        value={i}
                                        aria-label={name}
                                        title={name}
                                        className={cn(
                                            'flex h-10 items-center justify-center rounded-xl border text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 [&>svg]:size-4',
                                            i === shownIcon &&
                                                (shownColor
                                                    ? cn(TINT, 'border-current')
                                                    : 'border-primary bg-primary/10 text-primary'),
                                        )}
                                    >
                                        <Glyph aria-hidden />
                                    </RadioGroup.Item>
                                );
                            })}
                        </RadioGroup.Root>
                    </section>

                    <section>
                        <h3
                            id={`${id}-color`}
                            className="mb-2 text-xs text-muted-foreground"
                        >
                            {t('assistant.look.color')}
                        </h3>
                        <div className="flex flex-wrap items-center gap-3">
                            <RadioGroup.Root
                                aria-labelledby={`${id}-color`}
                                value={shownColor ?? ''}
                                onValueChange={(c) => {
                                    pickColor(c);
                                    setOwn(false);
                                }}
                                className="flex flex-wrap gap-3"
                            >
                                {READY_COLORS.map((c, i) => {
                                    const name = t(
                                        `assistant.look.colors.${COLOR_NAMES[i]!}`,
                                    );
                                    return (
                                        <RadioGroup.Item
                                            key={c}
                                            value={c}
                                            aria-label={name}
                                            title={name}
                                            style={{ backgroundColor: c }}
                                            className="flex size-8 items-center justify-center rounded-full text-white outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                                        >
                                            <RadioGroup.Indicator>
                                                <Check
                                                    aria-hidden
                                                    className="size-4"
                                                />
                                            </RadioGroup.Indicator>
                                        </RadioGroup.Item>
                                    );
                                })}
                            </RadioGroup.Root>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-expanded={own}
                                aria-controls={`${id}-own`}
                                onClick={() => setOwn(!own)}
                                className="rounded-full"
                                data-testid="assistant-edit-own"
                            >
                                <span
                                    aria-hidden
                                    className="size-4 rounded-full"
                                    style={{
                                        background:
                                            'conic-gradient(#e5484d, #f5a524, #46a758, #0e9db8, #7c3aed, #e5484d)',
                                    }}
                                />
                                {t('assistant.look.own')}
                            </Button>
                        </div>
                        {own && (
                            <OwnColor
                                id={`${id}-own`}
                                color={shownColor ?? READY_COLORS[0]}
                                last={last}
                                onChange={pickColor}
                            />
                        )}
                    </section>

                    <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-wrap items-center justify-end gap-2 border-t bg-popover p-4">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="mr-auto"
                            aria-pressed={auto}
                            disabled={auto}
                            onClick={() => {
                                setAuto(true);
                                setIcon(undefined);
                                setColor(undefined);
                                setOwn(false);
                            }}
                            data-testid="assistant-edit-auto"
                        >
                            <OraLogo className="size-4" />
                            {t('assistant.look.auto')}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={onClose}
                        >
                            {t('common.cancel')}
                            <KeyHint>Esc</KeyHint>
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            disabled={busy === 'save'}
                            aria-keyshortcuts="Meta+Enter Control+Enter"
                        >
                            <Check /> {t('common.save')}
                            <KeyHint>{mod('⏎')}</KeyHint>
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Any colour: an area, a bar of hues, its code, and the last ones used. */
function OwnColor({
    id,
    color,
    last,
    onChange,
}: {
    id: string;
    color: string;
    last: string[];
    onChange: (hex: string) => void;
}) {
    const t = useT();
    // Kept beside the code: black and grey have no hue of their own.
    const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color));
    const [code, setCode] = useState(color.toUpperCase());
    const bad = parseHex(code) === null;

    const apply = (next: Hsv) => {
        const hex = hsvToHex(next);
        setHsv(next);
        setCode(hex.toUpperCase());
        onChange(hex);
    };
    const take = (hex: string) => {
        setHsv(hexToHsv(hex));
        setCode(hex.toUpperCase());
        onChange(hex);
    };
    return (
        <div
            id={id}
            className="mt-3 grid gap-3 rounded-xl border bg-muted/40 p-3"
            data-testid="assistant-edit-color"
        >
            <ColorPicker
                value={hsv}
                onChange={apply}
                labels={{
                    area: t('assistant.look.area'),
                    hue: t('assistant.look.hue'),
                    value: (sat, v) =>
                        t('assistant.look.areaValue', { s: sat, v }),
                }}
            />
            <div className="flex flex-wrap items-center gap-2">
                <Input
                    value={code}
                    spellCheck={false}
                    autoComplete="off"
                    maxLength={7}
                    aria-label={t('assistant.look.hex')}
                    aria-invalid={bad || undefined}
                    aria-describedby={bad ? `${id}-bad` : undefined}
                    onChange={(e) => {
                        setCode(e.target.value);
                        const hex = parseHex(e.target.value);
                        if (hex && e.target.value.replace('#', '').length === 6)
                            take(hex);
                    }}
                    onBlur={() => {
                        const hex = parseHex(code);
                        if (hex) take(hex);
                    }}
                    className="w-28 font-mono text-sm"
                />
                {last.length > 0 && (
                    <>
                        <span className="text-xs text-muted-foreground">
                            {t('assistant.look.last')}
                        </span>
                        {last.map((c) => (
                            <button
                                key={c}
                                type="button"
                                aria-label={c.toUpperCase()}
                                title={c.toUpperCase()}
                                onClick={() => take(c)}
                                style={{ backgroundColor: c }}
                                className="size-6 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/60 pointer-coarse:size-9"
                            />
                        ))}
                    </>
                )}
            </div>
            {bad && (
                <p id={`${id}-bad`} className="text-xs text-destructive">
                    {t('assistant.look.hexBad')}
                </p>
            )}
        </div>
    );
}

/** Asks before a chat goes; "Delete" has no shortcut on purpose. */
export function DeleteDialog({
    thread,
    onClose,
    onDelete,
}: {
    thread: AssistantThread | null;
    onClose: () => void;
    onDelete: (thread: AssistantThread) => void;
}) {
    const t = useT();
    return (
        <AlertDialog open={!!thread} onOpenChange={(o) => !o && onClose()}>
            <AlertDialogContent data-testid="assistant-delete">
                <div className="flex items-start gap-4">
                    <span
                        aria-hidden
                        className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive"
                    >
                        <Trash2 className="size-5" />
                    </span>
                    <div className="grid min-w-0 gap-1 text-left">
                        <AlertDialogTitle>
                            {t('assistant.removeTitle')}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {t('assistant.removeBody')}
                        </AlertDialogDescription>
                    </div>
                </div>
                <AlertDialogFooter>
                    <AlertDialogCancel>
                        {t('common.cancel')}
                        <KeyHint>Esc</KeyHint>
                    </AlertDialogCancel>
                    <Button
                        variant="destructive"
                        onClick={() => thread && onDelete(thread)}
                    >
                        <Trash2 /> {t('assistant.remove')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
